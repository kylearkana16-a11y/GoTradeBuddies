"""Installs, updates, breaks, repairs and removes a connector on this PC, with a stand-in TradeAxis and a synthetic MT5:

    python acceptance.py --old <1.4.0 work folder> --new <work folder> --next <newer work folder> --iscc <ISCC.exe>

The three folders come from isolated.py --fake: they use names of their own, so an installed TradeAxis Connector is never touched (the run
checks that too). Prints one line per check and ends with 1 if one failed. Everything it created is removed at the end."""

from __future__ import annotations

import argparse
import gzip
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import winreg
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(HERE))
from isolated import GUID, NAME, again  # noqa: E402

LOCAL = Path(os.environ["LOCALAPPDATA"])
APP, HOME = LOCAL / "Programs" / NAME, LOCAL / NAME
EXE = APP / "TradeAxisConnector.exe"
UNINSTALL = rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{GUID}_is1"
ONCE = r"Software\Microsoft\Windows\CurrentVersion\RunOnce"
TOKEN, OTHER = "tax1_" + "a" * 43, "tax1_" + "b" * 43
SILENT = ["/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART"]
failures: list[str] = []
started = time.time()


def check(name: str, ok, note: str = "") -> None:
    print(f"{'PASS' if ok else 'FAIL'}  {time.time() - started:6.1f}s  {name}{'  (' + note + ')' if note else ''}", flush=True)
    if not ok:
        failures.append(name)


def registry(path: str, name: str):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, path) as key:
            return winreg.QueryValueEx(key, name)[0]
    except OSError:
        return None


def processes() -> list[tuple[int, int, str]]:
    out = subprocess.run(["powershell", "-NoProfile", "-Command",
                          "Get-CimInstance Win32_Process -Filter \"Name='TradeAxisConnector.exe' or Name='terminal64.exe'\" | % { \"$($_.ProcessId)|$($_.ParentProcessId)|$($_.ExecutablePath)\" }"],
                         capture_output=True, text=True).stdout
    return [(int(a), int(b), c) for a, b, c in (line.split("|", 2) for line in out.splitlines() if line.count("|") >= 2)]


def mine() -> list[tuple[int, int, str]]:
    return [p for p in processes() if p[2].lower() == str(EXE).lower()]


def apps() -> int:
    found = mine()
    ids = {p[0] for p in found}
    return sum(p[1] not in ids for p in found)


def until(what, seconds: float = 40) -> bool:
    end = time.time() + seconds
    while time.time() < end:
        try:
            if what():
                return True
        except (OSError, ValueError):
            pass
        time.sleep(0.25)
    return False


class Site:
    """A stand-in TradeAxis: accepts synchronizations, and offers a signed release."""

    def __init__(self):
        self.seqs, self.deals, self.refusals, self.tokens, self.statement, self.setup, self.gets = [], set(), 0, set(), None, None, 0
        self.last = 0.0
        site = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_a):
                pass

            def answer(self, status, value):
                data = json.dumps(value).encode()
                self.send_response(status)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_POST(self):
                raw = self.rfile.read(int(self.headers["Content-Length"]))
                body = json.loads(gzip.decompress(raw) if self.headers.get("Content-Encoding") == "gzip" else raw)
                site.tokens.add(self.headers.get("Authorization", "")[7:])
                if self.path.endswith("/sync"):
                    if site.seqs and body["seq"] <= site.seqs[-1]:
                        site.refusals += 1
                        return self.answer(409, {"ok": False, "code": "replay", "error": "older message"})
                    site.seqs.append(body["seq"])
                    site.deals |= {int(d["ticket"]) for d in body.get("deals", [])}
                    site.last = time.time()
                    return self.answer(200, {"ok": True, "status": "active", "ack": body["seq"], "backfillDone": True, "poll": 5, "watched": True})
                self.answer(200, {"ok": True, "watched": True, "paused": True, "capture": {"entry": False, "exit": False}})

            def do_GET(self):
                site.gets += 1
                if self.path.endswith("/release"):
                    return self.answer(200, site.statement) if site.statement else self.answer(404, {"ok": False})
                data = site.setup.read_bytes()
                start = int(self.headers.get("Range", "bytes=0-")[6:-1])
                self.send_response(206 if start else 200)
                self.send_header("Content-Length", str(len(data) - start))
                if start:
                    self.send_header("Content-Range", f"bytes {start}-{len(data) - 1}/{len(data)}")
                self.end_headers()
                self.wfile.write(data[start:])
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()


def flows(site: Site, seconds: float = 45) -> bool:
    since = time.time()
    return until(lambda: site.last > since, seconds)


def complete(site: Site, start: int) -> bool:
    """Every deal of the synthetic terminal up to a few seconds ago has arrived."""
    wanted = {t for t in range(start + start % 2, int(time.time()) - 12, 2)}
    return wanted <= site.deals


def run_setup(file: Path, *more: str) -> tuple[int, float]:
    before = time.time()
    return subprocess.run([str(file), *SILENT, *more], timeout=240).returncode, time.time() - before


def version() -> str | None:
    return registry(UNINSTALL, "DisplayVersion")


def updater() -> dict:
    return json.loads((HOME / "updater.json").read_text())


SIGN = """
import { buildStatement, envelope, readKey, newKey, publicHex } from %s;
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const [file, version, sequence, keyFile, installed] = process.argv.slice(1);
if (!existsSync(keyFile)) writeFileSync(keyFile, newKey());
const key = readKey(readFileSync(keyFile, "utf8"));
if (file === "-") console.log(publicHex(key));
else console.log(JSON.stringify(envelope(buildStatement({ channel: "local", sequence: Number(sequence), version, installer: readFileSync(file), installedBytes: Number(installed),
  url: "/api/connector/v1/installer", notes: ["Synthetic"], now: Math.floor(Date.now() / 1000) }), [{ id: "test", key }])));
"""


def sign(key: Path, file: str = "-", number: str = "0.0.1", sequence: int = 1) -> str:
    script = SIGN % json.dumps((REPO / "scripts" / "release" / "statement.mjs").as_uri())
    return subprocess.run(["node", "--input-type=module", "-e", script, "--", file, number, str(sequence), str(key), "70000000"], capture_output=True, text=True, check=True).stdout.strip()


def main() -> int:
    p = argparse.ArgumentParser()
    for name in ("old", "new", "next"):
        p.add_argument(f"--{name}", type=Path, required=True)
    p.add_argument("--iscc", required=True)
    a = p.parse_args()
    if APP.exists() or HOME.exists():
        raise SystemExit(f"Remove what an earlier run left: {APP} and {HOME}")
    old, new = (w / "dist" / "IsolatedSetup.exe" for w in (a.old, a.new))
    stage = Path(os.environ["TEMP"]) / "tradeaxis-acceptance"
    shutil.rmtree(stage, ignore_errors=True)
    stage.mkdir()
    # The copies trust a key made for this run.
    key = stage / "test-key.pem"
    keys = json.dumps({"keys": [{"id": "test", "channel": "local", "public": sign(key)}]})
    for work in (a.new, a.next):
        (work / "dist" / "TradeAxisConnector" / "_internal" / "tradeaxis_connector" / "release_keys.json").write_text(keys)
    new = again(a.new, "1.6.1", None, a.iscc)
    good = again(a.next, "1.7.0", None, a.iscc)
    bad = again(a.next, "1.8.0", "_internal/numpy", a.iscc)

    others = {p[0] for p in processes()}
    decoys = []
    for name in ("terminal64-decoy.exe", "TradeAxisConnector.exe"):  # a real terminal64.exe would be noticed by an installed connector
        copy = stage / "elsewhere" / name
        copy.parent.mkdir(exist_ok=True)
        shutil.copy(Path(os.environ["SystemRoot"]) / "System32" / "ping.exe", copy)
        decoys.append(subprocess.Popen([str(copy), "-n", "3000", "127.0.0.1"], stdout=subprocess.DEVNULL))
    site = Site()
    holder = None
    try:
        code, took = run_setup(old, "/VERYSILENT")
        check("fresh installation of 1.4.0", code == 0 and version() == "1.4.0", f"{took:.1f} s")

        sys.path.insert(0, str(a.old))
        from tradeaxis_connector import store
        begin = int(time.time())
        HOME.mkdir(exist_ok=True)
        (HOME / "fake-start.txt").write_text(str(begin))
        store.save_settings(store.Settings(server_url=site.url, positions_seconds=4, theme="light"))
        base = dict(server="Synthetic-Demo", currency="USD", server_url=site.url, authorized_at=1.0, label="First")
        store.AccountState(login="50001", terminal_path="C:/Synthetic/MT5/terminal64.exe", token=store.protect(TOKEN), **base).save()
        store.AccountState(login="50002", terminal_path="", token=store.protect(OTHER), paused=True, seq=41, cursor=1234, backfill_done=True, **{**base, "label": "Second"}).save()

        def kept(when: str) -> None:
            first, second = store.load_account("50001@syntheticdemo"), store.load_account("50002@syntheticdemo")
            settings = store.load_settings()
            check(f"authorizations, pause, checkpoints and settings kept: {when}", first and second and first.device_token() == TOKEN and second.device_token() == OTHER
                  and second.paused and (second.seq, second.cursor, second.backfill_done) == (41, 1234, True) and first.seq >= (site.seqs or [0])[-1]
                  and (settings.server_url, settings.positions_seconds, settings.theme) == (site.url, 4, "light"))
        subprocess.Popen([str(EXE), "--background"])
        check("1.4.0 synchronizes", flows(site, 60))

        code, took = run_setup(new)
        check("update to 1.6.1 while synchronizing", code == 0 and version() == "1.6.1", f"{took:.1f} s")
        check("1.6.1 opened again and synchronizes", flows(site) and apps() == 1)
        kept("after 1.4.0 to 1.6.1")
        subprocess.run([str(EXE)], timeout=30)
        check("a second start opens no second connector", apps() == 1)

        code, _ = run_setup(new)
        check("the same version again repairs", code == 0 and flows(site) and version() == "1.6.1")

        def press(file: Path, number: str, sequence: int, state: str) -> float:
            site.setup, site.statement = file, json.loads(sign(key, str(file), number, sequence))
            before = time.time()
            (HOME / "press-update").write_text("")
            ended = until(lambda: not (HOME / "press-update").exists() and updater()["state"] == state, 150)
            check(f"update {number} from the connector itself ends as: {state}", ended, updater()["detail"])
            return time.time() - before
        took = press(good, "1.7.0", 1, "updated")
        check("1.7.0 is installed and synchronizes", version() == "1.7.0" and flows(site) and apps() == 1, f"{took:.1f} s from click to confirmation")
        kept("after the update from the connector")

        took = press(bad, "1.8.0", 2, "failed")
        check("the working version is back quickly", took < 90, f"{took:.1f} s from click to message")
        check("a version that cannot start is replaced by the working one", version() == "1.7.0" and "Version 1.7.0 was kept" in updater()["detail"] and flows(site) and apps() == 1)
        check("nothing is left of the failed update", not (APP / ".previous").exists() and registry(ONCE, f"{NAME} Setup") is None)
        kept("after a failed update")

        code, _ = run_setup(new)
        check("an older Setup is refused", code != 0 and version() == "1.7.0" and apps() == 1)

        holder = open(next((APP / "_internal").glob("python31*.dll")), "rb")
        code, took = run_setup(good)
        check("a file in use: nothing changed and the connector is open again", code != 0 and version() == "1.7.0" and until(lambda: apps() == 1), f"exit code {code}, {took:.1f} s")
        holder.close()
        check("synchronization goes on after the locked file", flows(site))

        setup = subprocess.Popen([str(good), *SILENT])
        cut = until(lambda: (APP / ".previous" / "_internal").exists(), 60)
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(setup.pid)], capture_output=True)
        time.sleep(1)
        command = registry(ONCE, f"{NAME} Setup")
        check("Setup ended half way: Windows finishes it at the next sign-in", cut and command and "/REOPEN=1" in command)
        if command:
            subprocess.run(command, timeout=240)
        check("the interrupted update is completed", version() == "1.7.0" and not (APP / ".previous").exists() and registry(ONCE, f"{NAME} Setup") is None and flows(site) and apps() == 1)
        kept("after an interrupted update")

        ahead = sum(t > time.time() for t in site.deals)
        check("no trade is missing after every update", until(lambda: complete(site, begin), 30) and not ahead, f"{len(site.deals)} deals, one every 2 s, made while 5 updates ran")
        check("no message was repeated or out of order", site.refusals == 0 and site.seqs == sorted(set(site.seqs)), f"{len(site.seqs)} messages")
        check("each token went to its own server only and the paused account stayed silent", site.tokens <= {TOKEN, OTHER} and TOKEN in site.tokens)
        logs = b"".join(f.read_bytes() for f in (HOME / "logs").glob("*"))
        check("no token in any log", TOKEN.encode() not in logs and OTHER.encode() not in logs and len(logs) > 0)

        subprocess.run([str(APP / "unins000.exe"), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=120)
        until(lambda: not APP.exists(), 30)
        check("uninstalled: program, entries and processes are gone", not APP.exists() and version() is None and not mine() and registry(r"Software\Classes\tradeaxis-isolated", "") is None)
        check("a silent uninstall keeps the authorizations", (HOME / "accounts").exists() and not (HOME / "updates").exists())
        check("other programs were never closed", all(d.poll() is None for d in decoys) and others <= {p[0] for p in processes()}, f"{len(others)} real, {len(decoys)} decoys")
    finally:
        if holder and not holder.closed:
            holder.close()
        for d in decoys:
            d.kill()
        if (APP / "unins000.exe").exists():
            subprocess.run([str(APP / "unins000.exe"), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=120)
            time.sleep(3)
        site.server.shutdown()
        if failures:
            shutil.copytree(HOME / "logs", stage / "logs", dirs_exist_ok=True)
        # Both folders carry the test's own name (isolated.py) and were made by this run.
        shutil.rmtree(HOME, ignore_errors=True)
        shutil.rmtree(stage / "elsewhere", ignore_errors=True)
    print(f"{len(failures)} failed" if failures else "all passed", f"in {time.time() - started:.0f} s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
