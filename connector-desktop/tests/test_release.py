"""P2K.9: signed releases, safe downloads, recovery after a failed update, and tokens that stay with their own server. A release key is made
for each run with the repository's own signing tool; the release server is a local stand-in."""

from __future__ import annotations

import base64
import hashlib
import json
import re
import shutil
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

from tradeaxis_connector import __version__, config, store, update
from tradeaxis_connector.supervisor import Supervisor
from tradeaxis_connector.update import UpdateError, Updater, download, open_statement
from tradeaxis_connector.view import update_view

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(sys.platform != "win32" or not shutil.which("node"), reason="Windows cryptography and Node.js")
BODY = bytes(range(256)) * 4096  # 1 MB
NOW = time.time()

SIGNER = """
import { newKey, readKey, publicHex, envelope } from %s;
import { readFileSync } from "node:fs";
const keys = { a: readKey(newKey()), b: readKey(newKey()) };
const wanted = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify({ a: publicHex(keys.a), b: publicHex(keys.b),
  out: wanted.map(([key, id, text]) => envelope(Buffer.from(text), [{ id, key: keys[key] }])) }));
"""


def statement(**over):
    value = {"type": "tradeaxis-connector-release", "schema": 1, "channel": "local", "sequence": 5, "issuedAt": int(NOW) - 60, "expiresAt": int(NOW) + 86_400 * 30,
             "release": {"version": "9.0.0", "platform": "win-x64", "windowsBuild": 17763, "notes": ["Synthetic"], "critical": False, "commit": None,
                         "installer": {"url": "/api/connector/v1/installer", "bytes": len(BODY), "sha256": hashlib.sha256(BODY).hexdigest(), "installedBytes": 1000,
                                       "authenticode": False}},
             "minimumVersion": "1.0.0", "revoked": []}
    for path, new in over.items():
        target = value
        *parents, last = path.split("__")
        for p in parents:
            target = target[p]
        target[last] = new
    return value


CASES = {
    "good": statement(), "newer": statement(sequence=6), "older": statement(sequence=4), "same_number": statement(release__version="9.0.1"),
    "expired": statement(issuedAt=int(NOW) - 86_400 * 40, expiresAt=int(NOW) - 5), "future": statement(issuedAt=int(NOW) + 86_400 * 3, expiresAt=int(NOW) + 86_400 * 9),
    "endless": statement(expiresAt=int(NOW) + 86_400 * 4000), "production": statement(channel="production"), "platform": statement(release__platform="mac"),
    "type": statement(type="something-else"), "downgrade": statement(release__version="1.0.0"), "same": statement(release__version=__version__),
    "revoked": statement(revoked=["9.0.0"]), "below_minimum": statement(minimumVersion="9.0.1"), "urgent": statement(minimumVersion="8.0.0"),
    "installed_revoked": statement(revoked=[__version__]), "windows": statement(release__windowsBuild=999_999), "sha": statement(release__installer__sha256="0" * 64),
    "http": statement(release__installer__url="http://downloads.example.com/x.exe"), "path": statement(release__installer__url="//evil.example/x.exe"),
    "https": statement(release__installer__url="https://downloads.example.com/x.exe"), "broken": {"type": "tradeaxis-connector-release"},
}


@pytest.fixture(scope="module")
def signed():
    script = SIGNER % json.dumps((ROOT.parent / "scripts" / "release" / "statement.mjs").as_uri())
    wanted = [["a", "test", json.dumps(v)] for v in CASES.values()] + [["b", "test", json.dumps(CASES["good"])], ["b", "other", json.dumps(CASES["good"])]]
    out = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(wanted), capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stderr
    answer = json.loads(out.stdout)
    return {"key": bytes.fromhex(answer["a"]), **dict(zip([*CASES, "wrong_key", "unknown_key"], answer["out"]))}


@pytest.fixture(autouse=True)
def trusted(signed, monkeypatch):
    monkeypatch.setattr(update, "release_keys", lambda _c=None: {"test": signed["key"]})


def refused(envelope, words):
    with pytest.raises(UpdateError, match=words):
        open_statement(envelope, NOW)


def test_only_a_genuine_statement_is_read(signed):
    good = open_statement(signed["good"], NOW)
    assert (good.version, good.bytes, good.sequence) == ("9.0.0", len(BODY), 5)
    for name in ("wrong_key", "unknown_key"):
        refused(signed[name], "not signed")
    text = base64.b64decode(signed["good"]["statement"])
    changed = {**signed["good"], "statement": base64.b64encode(text.replace(b"9.0.0", b"9.0.2")).decode()}
    refused(changed, "not signed")
    for bad in ({}, None, [], {"statement": "x"}, {**signed["good"], "signatures": []}, {**signed["good"], "signatures": [{"key": "test", "value": "AAAA"}]},
                {**signed["good"], "signatures": [{"key": "test", "value": base64.b64encode(bytes(64)).decode()}]}, {**signed["good"], "signatures": [None]}):
        refused(bad, "not signed")


def test_a_genuine_statement_that_does_not_fit_is_refused(signed):
    refused(signed["expired"], "expired")
    refused(signed["future"], "dated in the future")
    for name in ("endless", "production", "platform", "type", "revoked", "below_minimum", "broken"):
        refused(signed[name], "damaged or was not made for this app")


def test_the_address_comes_from_the_statement_and_is_https_or_this_pc(signed):
    local = "http://localhost:3000"
    at = lambda name, server=local: update.installer_address(open_statement(signed[name], NOW), server)  # noqa: E731
    assert at("good") == local + "/api/connector/v1/installer" and at("https") == "https://downloads.example.com/x.exe"
    for name in ("http", "path"):
        with pytest.raises(UpdateError, match="not allowed"):
            at(name)
    with pytest.raises(UpdateError, match="not allowed"):
        at("good", "http://192.168.1.5:3000")


# ---------- the release server ----------

class Site:
    def __init__(self):
        self.statement, self.body, self.cut, self.redirect, self.ranges, self.seen, self.checks = (404, {}), BODY, 0, "", [], [], 0
        site = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_a):
                pass

            def do_GET(self):
                site.seen.append(dict(self.headers))
                if self.path == update.STATEMENT_PATH:
                    site.checks += 1
                    status, value = site.statement
                    data = json.dumps(value).encode()
                    self.send_response(status)
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                    return
                if site.redirect:
                    self.send_response(302)
                    self.send_header("Location", site.redirect)
                    self.end_headers()
                    return
                asked = self.headers.get("Range")
                start = int(re.fullmatch(r"bytes=(\d+)-", asked).group(1)) if asked else 0
                site.ranges.append(start)
                data = site.body[start:]
                self.send_response(206 if asked else 200)
                self.send_header("Content-Length", str(len(data)))
                if asked:
                    self.send_header("Content-Range", f"bytes {start}-{len(site.body) - 1}/{len(site.body)}")
                self.end_headers()
                if site.cut:
                    site.cut -= 1
                    self.wfile.write(data[:300_000])
                    self.wfile.flush()
                    self.connection.close()
                    return
                try:
                    self.wfile.write(data)
                except OSError:
                    pass
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()


@pytest.fixture
def site():
    s = Site()
    yield s
    s.server.shutdown()
    s.server.server_close()


def fetch(site, release):
    return download(release, site.url, lambda _p: None, pause=lambda _s: None)


def test_an_interrupted_download_goes_on_and_is_checked_whole(site, signed):
    release = open_statement(signed["good"], NOW)
    site.cut = 2
    file = fetch(site, release)
    assert file.read_bytes() == BODY and site.ranges[0] == 0 and site.ranges[1] > 0 and site.ranges[2] > site.ranges[1]
    assert not list(update.folder().glob("*.part"))
    asked = len(site.ranges)
    assert fetch(site, release) == file and len(site.ranges) == asked  # already here and genuine: no second download
    assert all("Authorization" not in h for h in site.seen)


def test_a_connection_that_never_holds_keeps_what_arrived_for_the_next_try(site, signed):
    release = open_statement(signed["good"], NOW)
    site.cut = 99
    site.body = BODY + BODY  # so that every try ends early
    with pytest.raises(UpdateError):
        fetch(site, release)
    site.cut, site.body = 0, BODY
    assert fetch(site, release).read_bytes() == BODY


@pytest.mark.parametrize("body", [b"MZ" + BODY[2:], BODY[:-1], BODY + b"x", b""])
def test_a_file_that_is_not_the_signed_one_is_deleted(site, signed, body):
    site.body = body
    with pytest.raises(UpdateError):
        fetch(site, open_statement(signed["good"], NOW))
    assert not list(update.folder().glob("*.exe"))


def test_a_wrong_checksum_a_redirect_and_a_full_disk_stop_the_download(site, signed, monkeypatch):
    with pytest.raises(UpdateError, match="not the signed one"):
        fetch(site, open_statement(signed["sha"], NOW))
    site.redirect = "https://evil.example/setup.exe"
    with pytest.raises(UpdateError, match="redirected"):
        fetch(site, open_statement(signed["good"], NOW))
    site.redirect, before = "", len(site.seen)
    monkeypatch.setattr(update.shutil, "disk_usage", lambda _p: type("U", (), {"free": 1000}))
    with pytest.raises(UpdateError, match="Not enough free disk space"):
        fetch(site, open_statement(signed["good"], NOW))
    assert len(site.seen) == before


# ---------- the updater ----------

class Process:
    def __init__(self):
        self.code = None

    def poll(self):
        return self.code


def updater(site, **over):
    return Updater(site.url, clock=lambda: NOW, **over)


def test_an_update_is_offered_downloaded_checked_and_started(site, signed):
    site.statement = (200, signed["good"])
    started = []

    def launch(file, show):
        with pytest.raises(PermissionError):  # what was checked cannot be exchanged before it runs
            file.write_bytes(b"other")
        started.append((file, show))
        return Process()
    u = updater(site, launch=launch)
    u.check()
    assert u.state == "available" and u.visible and u.announce() and not u.announce()
    u.install(show=True)
    assert u.state == "installing" and started[0][1] is True and u.memory["pending"]["to"] == "9.0.0"
    args = update.setup_arguments(*started[0])
    assert "/SILENT" in args and "/SHOWAPP=1" in args and not any("tax1_" in a for a in args)
    # Setup ends without having replaced this app: the version stays and the user can retry.
    u.process.code = 7
    (store.home() / update.RESULT_FILE).write_text("locked")
    u.tick()
    assert u.state == "restart" and "Restart Windows" in u.detail and u.offer is not None


@pytest.mark.parametrize(("name", "words"), [("wrong_key", "not signed"), ("expired", "expired"), ("older", "older update information"), ("same_number", "older update information")])
def test_refused_statements_change_nothing(site, signed, name, words):
    u = updater(site)
    site.statement = (200, signed["good"])
    u.check()
    site.statement = (200, signed[name])
    u.check()
    assert u.state == "failed" and words in u.detail and u.memory["sequence"] == 5
    again = updater(site)  # the refused one was not kept either
    assert again.offer.version == "9.0.0" and again.memory["sequence"] == 5


def test_replay_is_refused_after_a_restart_too(site, signed):
    site.statement = (200, signed["newer"])
    updater(site).check()
    site.statement = (200, signed["good"])
    u = updater(site)
    u.check()
    assert u.state == "failed" and "older" in u.detail


@pytest.mark.parametrize("name", ["downgrade", "same"])
def test_never_a_downgrade(site, signed, name):
    site.statement = (200, signed[name])
    u = updater(site)
    u.check()
    assert u.state == "current" and u.offer is None and not u.visible
    u.install(show=False)
    assert u.process is None


def test_a_newer_windows_is_asked_for(site, signed):
    site.statement = (200, signed["windows"])
    u = updater(site)
    u.check()
    assert u.state == "failed" and "newer Windows" in u.detail


def test_later_hides_an_ordinary_update_and_not_a_required_one(site, signed):
    site.statement = (200, signed["good"])
    u = updater(site)
    u.check()
    u.postpone()
    assert not u.visible and not updater(site).visible
    for name in ("urgent", "installed_revoked"):
        site.statement = (200, {**signed[name]})
        u = updater(site)
        u.memory["sequence"] = 0
        u.check()
        u.postpone()
        assert u.visible and "Later" not in update_view(u.state, u.detail, 0, u.offer)[3]


def test_the_server_is_asked_about_once_a_day(site, signed):
    now = [NOW]
    site.statement = (200, signed["good"])
    u = Updater(site.url, clock=lambda: now[0])
    u.tick()
    assert site.checks == 0 and 120 <= u.memory["nextCheck"] - NOW <= 900
    for _ in range(48):  # two days, looked at every hour
        now[0] += 3600
        u.tick()
        with u.lock:
            pass
        for _ in range(200):
            if u.state != "checking":
                break
            time.sleep(0.01)
    assert 2 <= site.checks <= 3


@pytest.mark.parametrize(("to", "result", "state", "words"), [
    (__version__, "ok", "updated", "is installed"), ("9.0.0", "selftest", "failed", "could not start"), ("9.0.0", "locked", "restart", "Restart Windows"),
    ("9.0.0", "", "failed", "did not finish")])
def test_the_next_start_says_how_the_update_ended(site, to, result, state, words):
    store.write_json(store.home() / "update.json", {"pending": {"from": "1.4.0", "to": to, "at": 1}, "nextCheck": NOW + 999})
    if result:
        (store.home() / update.RESULT_FILE).write_text(result)
    u = updater(site)
    assert u.state == state and words in u.detail and u.visible and updater(site).state == "idle"
    u.dismiss()
    assert not u.visible


def test_every_state_has_words(signed):
    offer = open_statement(signed["good"], NOW)
    for state in ("available", "downloading", "verifying", "installing", "updated", "failed", "restart"):
        words, shape, color, _ = update_view(state, "Detail.", 0.5, offer)
        assert words and shape in ("dot", "ring", "check") and color


# ---------- environments ----------

def test_a_production_build_has_one_https_address(tmp_path):
    path = tmp_path / "build_config.json"
    assert config.read_build(path) == ("local", "http://localhost:3000")
    path.write_text('{"channel": "production", "server": "https://app.example.com"}')
    channel, server = config.read_build(path)
    for url in ("http://localhost:3000", "https://evil.example", "https://app.example.com.evil.example", "https://app.example.com:444"):
        assert not config.allowed_server(url, channel, server)
    assert config.allowed_server(server, channel, server)
    for bad in ('{"channel": "production", "server": "http://localhost:3000"}', '{"channel": "production"}', '{"channel": "x", "server": "https://a.example"}',
                '{"channel": "local", "server": "http://192.168.1.5"}'):
        path.write_text(bad)
        with pytest.raises(RuntimeError):
            config.read_build(path)


def test_a_token_goes_only_to_the_server_that_issued_it():
    state = store.AccountState(login="50001", server="Synthetic-Demo", currency="USD", terminal_path="", token=store.protect("tax1_" + "a" * 43), server_url="http://localhost:3000")
    state.save()
    assert state.belongs_to("http://127.0.0.1:3000") and not state.belongs_to("https://app.example.com") and not state.belongs_to("http://localhost:3001")
    assert not store.AccountState(login="1", server="S", currency="USD", terminal_path="").belongs_to("https://app.example.com")
    other = Supervisor(store.Settings(server_url="https://app.example.com"))
    other.start()
    assert other.status[state.key]["status"] == "revoked" and not other.workers
    assert other.release(state.key) is None  # disconnecting does not send it either


def test_the_release_keys_of_the_repository_are_public_keys_per_channel():
    listed = json.loads((ROOT / "tradeaxis_connector" / "release_keys.json").read_text())["keys"]
    assert listed and all(set(k) == {"id", "channel", "public"} and len(k["public"]) == 128 and k["channel"] in ("local", "production") for k in listed)
    assert len({k["id"] for k in listed}) == len(listed) and config.release_keys("local") != config.release_keys("production")
    notes = json.loads((ROOT / "release-notes.json").read_text(encoding="utf-8"))
    assert notes[__version__]


def test_setup_and_app_agree(monkeypatch):
    script = (ROOT / "build" / "installer.iss").read_text(encoding="utf-8-sig")
    assert update.RESULT_FILE in script and "--self-test" in script and "SHOWAPP" in script
    assert all(f"Tell('{word}')" in script for word in ("ok", "locked", "selftest"))
    assert "ComparePackedVersion(Now, Mine) > 0" in script and "taskkill" not in script.lower()


@pytest.mark.parametrize("works", [True, False])
def test_the_self_test_answers_quickly_either_way(tmp_path, works):
    """As Setup starts it, in a process of its own. Without numpy its worker cannot start."""
    script = tmp_path / "start.py"
    broken = "" if works else "import sys; sys.modules['numpy'] = None\n"
    script.write_text(f"{broken}import multiprocessing, sys\nsys.path.insert(0, {str(ROOT)!r})\nif __name__ == '__main__':\n    multiprocessing.freeze_support()\n"
                      "    from tradeaxis_connector.app import main\n    main(['--self-test', sys.argv[1]])\n")
    target, began = tmp_path / "answer.txt", time.time()
    code = subprocess.run([sys.executable, str(script), str(target)], timeout=60).returncode
    assert (code == 0) is works and target.read_text() == ("ok" if works else "failed") and time.time() - began < 40
