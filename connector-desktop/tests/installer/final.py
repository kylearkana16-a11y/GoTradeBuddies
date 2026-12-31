"""The real installer with its real names, on a disposable Windows PC only (CI): install, start, synchronize nothing, update from 1.4.0, repair,
refuse an older Setup, uninstall. `python final.py <1.4.0 Setup> <new Setup> <new version>`. Refuses to run where a connector is installed."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import winreg
from pathlib import Path

LOCAL = Path(os.environ["LOCALAPPDATA"])
APP, HOME = LOCAL / "Programs" / "TradeAxis Connector", LOCAL / "TradeAxis Connector"
KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{0BF9DE1E-6CE9-4E3A-A7CE-119F65092772}_is1"
FLAGS = ["/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART"]


def version():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, KEY) as key:
            return winreg.QueryValueEx(key, "DisplayVersion")[0]
    except OSError:
        return None


def running() -> int:
    return subprocess.run(["tasklist", "/FI", "IMAGENAME eq TradeAxisConnector.exe", "/NH"], capture_output=True, text=True).stdout.count("TradeAxisConnector.exe")


def setup(file: str) -> int:
    began = time.time()
    code = subprocess.run([file, *FLAGS, f"/LOG={os.environ.get('RUNNER_TEMP', '.')}\\{Path(file).stem}.log"], timeout=300).returncode
    print(f"{Path(file).name}: exit code {code}, {time.time() - began:.1f} s, version {version()}, {running()} process(es)", flush=True)
    return code


def need(ok, words: str) -> None:
    print(("PASS  " if ok else "FAIL  ") + words, flush=True)
    if not ok:
        sys.exit(1)


old, new, number = sys.argv[1:4]
if os.environ.get("CI") != "true" or version() or APP.exists():
    sys.exit("Only for a disposable PC without a connector.")
need(setup(new) == 0 and version() == number and running() == 0, "fresh installation; it does not open by itself after a silent Setup")
subprocess.run([str(APP / "unins000.exe"), "/VERYSILENT", "/SUPPRESSMSGBOXES"], timeout=120)
time.sleep(5)
need(version() is None and not APP.exists(), "clean uninstallation")
need(setup(old) == 0 and version() == "1.4.0", "1.4.0 installed")
subprocess.Popen([str(APP / "TradeAxisConnector.exe")])
time.sleep(12)
(HOME / "accounts" / "kept.json").write_text("{}")
need(running() >= 1, "1.4.0 runs")
need(setup(new) == 0 and version() == number, "updated while running")
time.sleep(12)
need(running() >= 1 and (HOME / "accounts" / "kept.json").exists() and (HOME / "update.json").exists(), "the new version opened again; data kept")
MENU = Path(os.environ["APPDATA"]) / "Microsoft" / "Windows" / "Start Menu" / "Programs"
need((MENU / "GoTradeBuddies Connector" / "GoTradeBuddies Connector.lnk").exists() and not (MENU / "TradeAxis Connector").exists(), "one Start menu entry, with the new name")
need(setup(new) == 0 and version() == number, "repaired with the same version")
listening = subprocess.run(["powershell", "-NoProfile", "-Command",
                            "Get-NetTCPConnection -State Listen | ? { (Get-Process -Id $_.OwningProcess).Name -eq 'TradeAxisConnector' } | Measure-Object | % Count"],
                           capture_output=True, text=True).stdout.strip()
need(listening == "0", "the connector listens on no port")
subprocess.run([str(APP / "unins000.exe"), "/VERYSILENT", "/SUPPRESSMSGBOXES"], timeout=120)
time.sleep(5)
need(version() is None and not APP.exists() and running() == 0 and (HOME / "accounts" / "kept.json").exists(), "uninstalled while running; authorizations kept")
