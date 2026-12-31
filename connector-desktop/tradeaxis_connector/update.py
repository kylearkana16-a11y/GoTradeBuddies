"""Signed updates of TradeAxis Connector (P2K.9; docs/backend/connector-distribution.md).

TradeAxis hands out a release statement: a small JSON text signed outside the server with the release key. This app believes the signature
and nothing else: not the server, not the address, not a checksum that merely lies next to a file. The statement names one version, its
size and SHA-256. Anything that does not fit is refused and the installed version keeps running. Nothing is installed without a click.

The signature is ECDSA P-256 with SHA-256, checked by Windows itself (CNG, bcrypt.dll), so the app carries no cryptography of its own.
Checks never carry an account, a token or anything about the user."""

from __future__ import annotations

import base64
import ctypes
import hashlib
import json
import logging
import os
import random
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

from . import __version__
from .api import Client
from .config import CHANNEL, HTTPS, LOOPBACK, release_keys
from .store import home, read_json, write_json

CONTEXT = b"TradeAxis Connector release v1\n"  # signed together with the statement: a signature made for anything else never fits
STATEMENT_PATH = "/api/connector/v1/release"
MAX_STATEMENT = 64_000
MAX_INSTALLER = 200_000_000
MAX_LIFETIME = 100 * 86_400  # a statement that claims to be valid longer is refused
CLOCK = 86_400
DAY = 86_400
CHECK_EVERY = (20 * 3600, 28 * 3600)
RETRY_EVERY = (4 * 3600, 8 * 3600)
FIRST_CHECK = (120, 900)  # seconds after the first start, so that many PCs never ask together
POSTPONE = 7 * DAY
CHUNK = 128 * 1024
ATTEMPTS = 4
SPARE = 50_000_000
RESULT_FILE = "update-result.txt"  # written by Setup (build/installer.iss)
VERSION = re.compile(r"\d{1,4}\.\d{1,4}\.\d{1,4}")
log = logging.getLogger("tradeaxis")


class UpdateError(Exception):
    """Shown to the user as it is."""


def number(version: str) -> tuple[int, ...]:
    return tuple(int(x) for x in version.split("."))


# ---------- the signature ----------

def verify_p256(public: bytes, message: bytes, signature: bytes) -> bool:
    """ECDSA P-256 / SHA-256 through Windows CNG. `public` is X and Y, `signature` is r and s, 64 bytes each. Any error is "no"."""
    if sys.platform != "win32" or len(public) != 64 or len(signature) != 64:
        return False
    cng = ctypes.WinDLL("bcrypt")
    pointer, ulong = ctypes.c_void_p, ctypes.c_ulong
    cng.BCryptOpenAlgorithmProvider.argtypes = [ctypes.POINTER(pointer), ctypes.c_wchar_p, ctypes.c_wchar_p, ulong]
    cng.BCryptImportKeyPair.argtypes = [pointer, pointer, ctypes.c_wchar_p, ctypes.POINTER(pointer), ctypes.c_char_p, ulong, ulong]
    cng.BCryptVerifySignature.argtypes = [pointer, pointer, ctypes.c_char_p, ulong, ctypes.c_char_p, ulong, ulong]
    cng.BCryptDestroyKey.argtypes = [pointer]
    cng.BCryptCloseAlgorithmProvider.argtypes = [pointer, ulong]
    algorithm, key = pointer(), pointer()
    if cng.BCryptOpenAlgorithmProvider(ctypes.byref(algorithm), "ECDSA_P256", None, 0) != 0:
        return False
    try:
        blob = b"ECS1" + (32).to_bytes(4, "little") + public  # BCRYPT_ECDSA_PUBLIC_P256_MAGIC
        if cng.BCryptImportKeyPair(algorithm, None, "ECCPUBLICBLOB", ctypes.byref(key), blob, len(blob), 0) != 0:
            return False
        try:
            digest = hashlib.sha256(message).digest()
            return cng.BCryptVerifySignature(key, None, digest, 32, signature, 64, 0) == 0
        finally:
            cng.BCryptDestroyKey(key)
    finally:
        cng.BCryptCloseAlgorithmProvider(algorithm, 0)


# ---------- the statement ----------

@dataclass(frozen=True)
class Release:
    version: str
    url: str
    bytes: int
    sha256: str
    installed_bytes: int
    notes: tuple[str, ...]
    critical: bool
    windows_build: int
    sequence: int
    digest: str  # of the whole statement
    expires: int
    minimum: str
    revoked: tuple[str, ...]

    @property
    def urgent(self) -> bool:
        """The installed version is below the minimum supported one, or was withdrawn: the user cannot postpone this one."""
        return self.critical or number(__version__) < number(self.minimum) or __version__ in self.revoked


def _need(ok: Any) -> None:
    if not ok:
        raise UpdateError("The update information is damaged or was not made for this app. Nothing was changed.")


def open_statement(envelope: Any, now: float, keys: dict[str, bytes] | None = None, channel: str = CHANNEL) -> Release:
    """The release an envelope describes, or an UpdateError. Nothing in it is read before its signature was checked."""
    keys = release_keys(channel) if keys is None else keys
    try:
        text = base64.b64decode(envelope["statement"], validate=True)
        signatures = envelope["signatures"]
        _need(isinstance(signatures, list) and len(signatures) <= 4 and len(text) <= MAX_STATEMENT)
        genuine = any(verify_p256(keys[s["key"]], CONTEXT + text, base64.b64decode(s["value"], validate=True)) for s in signatures if s["key"] in keys)
    except (KeyError, TypeError, ValueError):
        genuine = False
    if not genuine:
        raise UpdateError("The update is not signed by GoTradeBuddies. It was refused and nothing was changed.")
    try:
        value = json.loads(text)
        release, installer = value["release"], value["release"]["installer"]
        _need(value["type"] == "tradeaxis-connector-release" and value["schema"] == 1 and value["channel"] == channel and release["platform"] == "win-x64")
        whole = lambda n, lo, hi: isinstance(n, int) and not isinstance(n, bool) and lo <= n <= hi  # noqa: E731
        issued, expires = value["issuedAt"], value["expiresAt"]
        _need(whole(value["sequence"], 1, 10**9) and whole(issued, 1, 10**11) and whole(expires, issued + 1, issued + MAX_LIFETIME))
        _need(whole(installer["bytes"], 1, MAX_INSTALLER) and whole(installer["installedBytes"], 1, 10**10) and whole(release["windowsBuild"], 0, 10**6))
        _need(re.fullmatch(r"[0-9a-f]{64}", installer["sha256"]) and all(VERSION.fullmatch(v) for v in [release["version"], value["minimumVersion"], *value["revoked"]]))
        _need(isinstance(release["critical"], bool) and all(isinstance(n, str) and len(n) <= 300 for n in release["notes"]) and len(release["notes"]) <= 20)
        _need(isinstance(installer["url"], str))
        out = Release(release["version"], installer["url"], installer["bytes"], installer["sha256"], installer["installedBytes"], tuple(release["notes"]),
                      release["critical"], release["windowsBuild"], value["sequence"], hashlib.sha256(text).hexdigest(), expires, value["minimumVersion"],
                      tuple(value["revoked"]))
    except (KeyError, TypeError, ValueError, AttributeError):
        _need(False)
        raise  # never reached
    if issued > now + CLOCK:
        raise UpdateError("The update information is dated in the future. Check the date and time of this PC.")
    if now > expires:
        raise UpdateError("The update information has expired. GoTradeBuddies has to publish it again; your version keeps working.")
    _need(out.version not in out.revoked and number(out.version) >= number(out.minimum))
    return out


def installer_address(release: Release, server: str) -> str:
    """Where Setup is downloaded: a path on this TradeAxis, or an https address named in the signed statement. Plain http only on this PC."""
    url = server.rstrip("/") + release.url if re.fullmatch(r"/[A-Za-z0-9._/-]+", release.url) and not release.url.startswith("//") else release.url
    origin = "/".join(url.split("/")[:3])
    if not (HTTPS.fullmatch(origin) or (LOOPBACK.fullmatch(origin) and LOOPBACK.fullmatch(server.rstrip("/")))) or "\\" in url or len(url) > 500:
        raise UpdateError("The update names an address that is not allowed. Nothing was downloaded.")
    return url


# ---------- the download ----------

def held(path: Path):
    """Opens a file so that nobody can change or replace it while it is open."""
    if sys.platform != "win32":
        return open(path, "rb")
    import msvcrt
    create = ctypes.WinDLL("kernel32", use_last_error=True).CreateFileW
    create.restype = ctypes.c_void_p
    create.argtypes = [ctypes.c_wchar_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p]
    handle = create(str(path), 0x80000000, 1, None, 3, 0, None)  # GENERIC_READ, FILE_SHARE_READ, OPEN_EXISTING
    if handle in (None, ctypes.c_void_p(-1).value):
        raise OSError(ctypes.get_last_error(), "The downloaded file is in use.")
    return os.fdopen(msvcrt.open_osfhandle(handle, os.O_RDONLY | os.O_BINARY), "rb")


def genuine_file(file, release: Release) -> bool:
    digest, size = hashlib.sha256(), 0
    file.seek(0)
    while block := file.read(CHUNK * 8):
        digest.update(block)
        size += len(block)
    return size == release.bytes and digest.hexdigest() == release.sha256


def folder() -> Path:
    path = home() / "updates"
    path.mkdir(exist_ok=True)
    return path


def setup_file(release: Release) -> Path:
    return folder() / f"TradeAxisConnectorSetup-{release.version}-{release.sha256[:12]}.exe"


def download(release: Release, server: str, progress: Callable[[float], None], pause: Callable[[float], None] = time.sleep) -> Path:
    """Downloads Setup, going on where an interrupted download stopped, and returns it only when size and SHA-256 are the signed ones."""
    url, target = installer_address(release, server), setup_file(release)
    part = target.with_suffix(".part")
    for old in folder().iterdir():
        if old not in (target, part):
            old.unlink(missing_ok=True)
    if target.exists():
        with open(target, "rb") as file:
            if genuine_file(file, release):
                return target
        target.unlink()
    if shutil.disk_usage(folder()).free < release.bytes + 2 * release.installed_bytes + SPARE:
        need = (release.bytes + 2 * release.installed_bytes + SPARE) // 1_000_000
        raise UpdateError(f"Not enough free disk space: the update needs about {need} MB for a moment. Free some space, then retry.")
    opener = Client(server).opener  # verified certificates, no redirect is ever followed
    for attempt in range(ATTEMPTS):
        have = part.stat().st_size if part.exists() else 0
        if have >= release.bytes:
            part.unlink()  # a complete one was renamed below, so this one is wrong
            have = 0
        request = urllib.request.Request(url, headers={"User-Agent": f"TradeAxisConnector/{__version__}", **({"Range": f"bytes={have}-"} if have else {})})
        try:
            with opener.open(request, timeout=30) as response:
                resumed = have > 0 and response.status == 206 and str(response.headers.get("Content-Range", "")).startswith(f"bytes {have}-")
                size = have if resumed else 0
                with open(part, "ab" if resumed else "wb") as out:
                    while block := response.read(CHUNK):
                        size += len(block)
                        if size > release.bytes:
                            raise UpdateError("The downloaded file is not the signed one. It was deleted and nothing was changed.")
                        out.write(block)
                        progress(size / release.bytes)
            if size < release.bytes:
                raise ConnectionError("ended early")
            break
        except UpdateError:
            part.unlink(missing_ok=True)
            raise
        except urllib.error.HTTPError as error:
            if 300 <= error.code < 400:
                raise UpdateError("The download was redirected to another address, which is not allowed. Nothing was changed.") from None
            if error.code == 416:
                part.unlink(missing_ok=True)
            if attempt == ATTEMPTS - 1 or error.code in (401, 403, 404):
                raise UpdateError(f"The update could not be downloaded (HTTP {error.code}). Try again later.") from None
        except (OSError, urllib.error.URLError) as error:
            if isinstance(error, OSError) and error.errno == 28:
                raise UpdateError("The disk is full. Free some space, then retry.") from None
            if attempt == ATTEMPTS - 1:
                raise UpdateError("The download was interrupted. Check the internet connection, then retry: it goes on where it stopped.") from None
        pause(2 ** attempt)
    with open(part, "rb") as file:
        good = genuine_file(file, release)
    if not good:
        part.unlink(missing_ok=True)
        raise UpdateError("The downloaded file is not the signed one. It was deleted and nothing was changed.")
    os.replace(part, target)
    return target


# ---------- the updater ----------

BUSY = ("checking", "downloading", "verifying", "installing")


class Updater:
    """One update at a time. `state` is one of: idle, checking, current, available, downloading, verifying, installing, updated, failed, restart.
    The window reads it every second; the work runs on its own thread."""

    def __init__(self, server: str, clock: Callable[[], float] = time.time, client: Client | None = None, launch: Callable | None = None):
        self.server, self.clock = server, clock
        self.client = client or Client(server)
        self.launch = launch or start_setup
        self.state, self.detail, self.progress = "idle", "", 0.0
        self.offer: Release | None = None
        self.memory = read_json(home() / "update.json") or {}
        self.lock = threading.Lock()
        self.process = None
        self.hold = None
        if not isinstance(self.memory.get("nextCheck"), (int, float)):
            self.remember(nextCheck=self.clock() + random.uniform(*FIRST_CHECK))
        self.settle()
        self.recall()

    def remember(self, **values) -> None:
        self.memory.update(values)
        try:
            write_json(home() / "update.json", self.memory)
        except OSError as error:
            log.warning("update state not saved: %s", type(error).__name__)

    def settle(self) -> None:
        """After an installation this app started: say how it ended. Setup restores the earlier version whenever the new one does not work."""
        note = home() / RESULT_FILE
        try:
            result = note.read_text(encoding="utf-8-sig").strip()
        except OSError:
            result = ""
        note.unlink(missing_ok=True)
        pending = self.memory.get("pending")
        if not isinstance(pending, dict):
            return
        self.remember(pending=None)
        if pending.get("to") == __version__:
            log.info("updated from %s", pending.get("from"))
            shutil.rmtree(home() / "updates", ignore_errors=True)
            self.state, self.detail = "updated", f"GoTradeBuddies Connector {__version__} is installed. Your accounts and settings were kept."
            return
        log.warning("update to %s did not finish: %s", pending.get("to"), result or "no result")
        if result == "locked":
            self.state, self.detail = "restart", f"A file was in use, so version {__version__} was kept. Restart Windows, then retry."
        else:
            why = "The new version could not start on this PC" if result == "selftest" else "The installation did not finish"
            self.state, self.detail = "failed", f"{why}. Version {__version__} was kept and keeps working."

    def recall(self) -> None:
        """The last statement, checked again like a new one, so a restart needs no request."""
        if self.memory.get("envelope"):
            try:
                self.offer = self.accept(self.memory["envelope"], fresh=False)
            except UpdateError:
                self.offer = None
            if self.offer and self.state == "idle":
                self.state = "available"

    def accept(self, envelope: Any, fresh: bool = True) -> Release | None:
        """The offered release, or None when this version is the newest. An older statement than one already seen is refused."""
        release = open_statement(envelope, self.clock())
        seen, digest = int(self.memory.get("sequence") or 0), self.memory.get("digest")
        if release.sequence < seen or (release.sequence == seen and digest != release.digest):
            raise UpdateError("GoTradeBuddies sent older update information than before. It was refused and nothing was changed.")
        if fresh:
            self.remember(sequence=release.sequence, digest=release.digest, envelope=envelope)
        if number(release.version) <= number(__version__):
            return None  # never a downgrade
        if sys.platform == "win32" and sys.getwindowsversion().build < release.windows_build:
            raise UpdateError(f"Version {release.version} needs a newer Windows. Version {__version__} keeps working.")
        return release

    # What the window shows.

    @property
    def visible(self) -> bool:
        if self.state in ("downloading", "verifying", "installing", "updated", "failed", "restart"):
            return True
        return self.state == "available" and self.offer is not None and not self.postponed

    @property
    def postponed(self) -> bool:
        later = self.memory.get("postponed")
        return bool(self.offer and not self.offer.urgent and isinstance(later, dict) and later.get("version") == self.offer.version
                    and self.clock() < float(later.get("until") or 0))

    def announce(self) -> bool:
        """True once per version: the tray says a word about it."""
        if not self.visible or self.state != "available" or self.memory.get("announced") == self.offer.version:
            return False
        self.remember(announced=self.offer.version)
        return True

    def postpone(self) -> None:
        if self.offer and not self.offer.urgent and self.state == "available":
            self.remember(postponed={"version": self.offer.version, "until": self.clock() + POSTPONE})

    def dismiss(self) -> None:
        if self.state in ("updated", "failed", "restart"):
            self.state, self.detail = ("available" if self.offer else "idle"), ""
            self.postpone()

    # The work.

    def tick(self) -> None:
        """Called every second: looks for an update about once a day, and notices a Setup that ended without closing this app."""
        if self.process is not None and self.process.poll() is not None:
            self.process = None
            self.release_file()
            self.settle()
            if self.state == "installing":
                self.state, self.detail = "failed", f"The installation did not finish. Version {__version__} was kept."
        if self.clock() >= float(self.memory.get("nextCheck") or 0) and self.state in ("idle", "current", "available"):
            self.start(lambda: self.check(quiet=True))

    def start(self, work: Callable[[], None]) -> bool:
        if not self.lock.acquire(blocking=False):
            return False

        def run():
            try:
                work()
            except Exception as error:  # an update never takes the synchronization with it
                log.warning("update: %s", type(error).__name__)
                self.state, self.detail = "failed", "The update did not work. Your version keeps working; try again later."
            finally:
                self.lock.release()
        threading.Thread(target=run, daemon=True, name="update").start()
        return True

    def check(self, quiet: bool = False) -> None:
        before = self.state
        self.state, self.detail = "checking", ""
        self.remember(nextCheck=self.clock() + random.uniform(*RETRY_EVERY))
        try:
            answer = self.client.get(STATEMENT_PATH)
            if answer.status == 404:
                self.offer, self.state, self.detail = None, "current", "GoTradeBuddies offers no update."
            elif answer.status != 200:
                raise UpdateError(f"Updates could not be checked ({answer.error})")
            else:
                self.offer = self.accept(answer.body)
                self.state = "available" if self.offer else "current"
                self.detail = "" if self.offer else f"Version {__version__} is the newest."
            self.remember(nextCheck=self.clock() + random.uniform(*CHECK_EVERY))
        except UpdateError as error:
            log.warning("update check: %s", error)
            if quiet:
                self.state, self.detail = (before if before == "available" and self.offer else "idle"), str(error)
            else:
                self.state, self.detail = "failed", str(error)

    def install(self, show: bool) -> None:
        """Download, check, start Setup. Setup asks this app to close, replaces it, tries the new version and opens it (or the old one) again."""
        release = self.offer
        if release is None:
            return
        try:
            self.state, self.detail, self.progress = "downloading", "", 0.0
            file = download(release, self.server, lambda part: setattr(self, "progress", part))
            self.state = "verifying"
            open_statement(self.memory.get("envelope"), self.clock())  # it may have expired since
            self.hold = held(file)
            if not genuine_file(self.hold, release):  # what was checked is what runs: nobody can change it while it is held open
                raise UpdateError("The downloaded file was changed. Nothing was installed; retry to download it again.")
            self.state = "installing"
            (home() / RESULT_FILE).unlink(missing_ok=True)
            self.remember(pending={"from": __version__, "to": release.version, "at": int(self.clock())}, postponed=None)
            self.process = self.launch(file, show)
        except (UpdateError, OSError) as error:
            self.release_file()
            self.remember(pending=None)
            log.warning("update to %s: %s", release.version, type(error).__name__ if isinstance(error, OSError) else error)
            self.state = "failed"
            self.detail = str(error) if isinstance(error, UpdateError) else "Windows did not allow the update to start. Nothing was changed."

    def release_file(self) -> None:
        if self.hold is not None:
            self.hold.close()
            self.hold = None


def setup_arguments(file: Path, show: bool) -> list[str]:
    return [str(file), "/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/NOCANCEL", f"/SHOWAPP={int(show)}", f"/LOG={home() / 'logs' / 'setup.log'}"]


def start_setup(file: Path, show: bool):
    """Setup runs on its own: it outlives this app and inherits nothing of it."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("_PYI") and k != "_MEIPASS2"}
    env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    if sys.platform == "win32":
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    return subprocess.Popen(setup_arguments(file, show), cwd=str(folder()), env=env, close_fds=True, creationflags=getattr(subprocess, "DETACHED_PROCESS", 0))
