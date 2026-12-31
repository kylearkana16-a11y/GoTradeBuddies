"""Makes a copy of a connector source tree whose app and Setup use names of their own (AppId, mutex, quit event, folders, shortcuts, protocol), and
builds it: `python isolated.py <connector-desktop> <work folder> [--fake] [--version x.y.z]`
or, from a finished copy, a further Setup: `python isolated.py --again <work folder> --version x.y.z [--without <file or folder>]`. For acceptance tests on a PC with a real connector.

--fake    the copy reads a synthetic MT5 terminal (tests/fake_mt5.py), so its workers really synchronize with the stand-in server
--without  leaves a part of the app out, so that the new version cannot start: Setup must put the earlier version back"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

NAME, GUID = "TradeAxis Isolated Test", "{7D1F5B52-1C0E-4B55-9D3A-2F6E0A9C4E11}"

FAKE = '''
import json, os, pathlib, sys, time
import fake_mt5
HOME = pathlib.Path(os.environ["LOCALAPPDATA"]) / "TradeAxis Isolated Test"


class Steady(fake_mt5.FakeMT5):
    """One closed deal every two seconds since the time in fake-start.txt, the same ones in every process."""

    def _window(self, a, b):
        try:
            start = int((HOME / "fake-start.txt").read_text())
        except (OSError, ValueError):
            return []
        first, last = max(start, int(a.timestamp())), min(int(b.timestamp()), int(time.time()))  # nothing from the future
        return [fake_mt5.Deal(t, t, t, t, 0, 0, 0, "EURUSD", 0.1, 1.1, 0.0, 0.0, 0.0, 0.0) for t in range(first + first % 2, last + 1, 2)]


sys.modules["MetaTrader5"] = Steady()
import tradeaxis_connector.detect as detect
path = "C:/Synthetic/MT5/terminal64.exe"
detect.running_paths = lambda *a, **k: [path]
detect.terminals = lambda *a, **k: []
try:  # what a click on "Update now" does, asked for by a file; the rest is the shipped code
    from tradeaxis_connector.update import Updater
    real = Updater.tick

    def tick(self):
        flag = HOME / "press-update"
        if flag.exists() and self.state not in ("downloading", "verifying", "installing", "checking"):
            flag.unlink()
            self.start(lambda: (self.check(), self.install(show=False)))
        (HOME / "updater.json").write_text(json.dumps({"state": self.state, "detail": self.detail}))
        real(self)
    Updater.tick = tick
except ImportError:
    pass
'''


def make(source: Path, work: Path, fake: bool, version: str | None = None) -> Path:
    shutil.copytree(source, work, ignore=shutil.ignore_patterns(".venv", ".runtime", "dist", "work", "__pycache__", ".pytest_cache"), dirs_exist_ok=False)
    for path in [*work.glob("tradeaxis_connector/*.py"), work / "build" / "installer.iss"]:
        enc = "utf-8-sig" if path.suffix == ".iss" else "utf-8"
        text = path.read_text(encoding=enc)
        text = re.sub(r"TradeAxis Connector(?! release v1)", NAME, text.replace("GoTradeBuddies Connector", "GoTradeBuddies Isolated Test")).replace("{0BF9DE1E-6CE9-4E3A-A7CE-119F65092772}", GUID)
        text = re.sub(r"Local\\(\\?)TradeAxisConnector", r"Local\\\1TradeAxisIsolated", text)
        text = re.sub(r"tradeaxis-connector(?!-release)", "tradeaxis-isolated", text)
        text = text.replace("SetupMutex=TradeAxisConnectorSetup", "SetupMutex=TradeAxisIsolatedSetup")
        text = re.sub("OutputBaseFilename=(TradeAxis|GoTradeBuddies)ConnectorSetup", "OutputBaseFilename=IsolatedSetup", text)
        text = text.replace("Compression=lzma2/max", "Compression=lzma2/fast")  # quicker to build; the script under test is the same
        path.write_text(text, encoding=enc)
    if version:
        for path in (work / "tradeaxis_connector" / "__init__.py", work / "build" / "version.txt"):
            text = path.read_text(encoding="utf-8")
            old = re.search(r"(?:__version__ = \"|'FileVersion', ')([\d.]+)", text).group(1)
            path.write_text(text.replace(old, version).replace(", ".join(old.split(".")) + ", 0", ", ".join(version.split(".")) + ", 0"), encoding="utf-8")
    launcher = work / "launcher.py"
    text = launcher.read_text(encoding="utf-8")
    if fake:
        shutil.copy(source / "tests" / "fake_mt5.py", work / "fake_mt5.py")
        text = text.replace("import multiprocessing\n", FAKE + "import multiprocessing\n", 1)
    launcher.write_text(text, encoding="utf-8")
    spec = work / "build" / "TradeAxisConnector.spec"
    if "build_config.json" in spec.read_text(encoding="utf-8"):
        (work / "tradeaxis_connector" / "build_config.json").write_text('{"channel": "local", "server": "http://localhost:3000"}')
    return work


def pack(work: Path, version: str, iscc: str, name: str = "IsolatedSetup") -> Path:
    subprocess.run([iscc, "/Q", f"/DAppVersion={version}", f"/F{name}", "build\\installer.iss"], cwd=work, check=True)
    return work / "dist" / f"{name}.exe"


def build(work: Path, python: str, iscc: str) -> Path:
    version = re.search(r'__version__ = "([\d.]+)"', (work / "tradeaxis_connector" / "__init__.py").read_text(encoding="utf-8")).group(1)
    subprocess.run([python, "-m", "PyInstaller", "--noconfirm", "--log-level", "ERROR", "--distpath", "dist", "--workpath", "build/work", "build/TradeAxisConnector.spec"], cwd=work, check=True)
    return pack(work, version, iscc)


def again(work: Path, version: str, without: str | None, iscc: str) -> Path:
    app = work / "dist" / "TradeAxisConnector"
    aside = work / "dist" / "left-out"
    if without:
        (app / without).rename(aside)
    try:
        return pack(work, version, iscc, f"IsolatedSetup-{version}")
    finally:
        if without:
            aside.rename(app / without)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("source", type=Path, nargs="?")
    p.add_argument("work", type=Path, nargs="?")
    p.add_argument("--fake", action="store_true")
    p.add_argument("--again", type=Path)
    p.add_argument("--version")
    p.add_argument("--without")
    p.add_argument("--iscc", required=True)
    a = p.parse_args()
    print(again(a.again, a.version, a.without, a.iscc) if a.again else build(make(a.source, a.work, a.fake, a.version), sys.executable, a.iscc))
