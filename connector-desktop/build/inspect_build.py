"""Looks into the finished app folder before it is packed: `python inspect_build.py <folder> <sbom.json>`. Ends with 1 when it holds a secret, a
program or component that does not belong there, or another version than requirements.txt names. Writes a CycloneDX 1.6 inventory."""

from __future__ import annotations

import hashlib
import importlib.metadata as metadata
import json
import platform
import re
import ssl
import sys
import uuid
import zipfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SECRETS = re.compile(rb"sb_secret_[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}|sbp_[a-f0-9]{20,}|(?:tax1|tav1)_[A-Za-z0-9_-]{43}"
                     rb"|-----BEGIN (?:EC |RSA |ENCRYPTED )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{20}|postgres(?:ql)?://[^\s:/]+:[^\s@]+@|SUPABASE_SERVICE_ROLE|srrkstlurqsajqsikcwm")
PROGRAMS = {"TradeAxisConnector.exe"}
UNWANTED = re.compile(r"imagingmath|_avif|_webp|_imagingft|_imagingcms|_imagingtk|sqlite|(^|[./])_?pytest($|[./])|(^|/)\.env|\.pem$|\.key$|\.pfx$|terminal64|metaeditor", re.I)
LICENSES = {"MetaTrader5": "MIT", "numpy": "BSD-3-Clause", "pystray": "LGPL-3.0-only", "pillow": "MIT-CMU", "six": "MIT"}


def modules(app: Path) -> dict[str, bytes]:
    """The compiled Python modules inside the program (PyInstaller archives), unpacked, so that the search sees their text."""
    from PyInstaller.archive.readers import CArchiveReader
    out, archive = {}, CArchiveReader(str(app / "TradeAxisConnector.exe"))
    for name, entry in archive.toc.items():
        if entry[4] == "z":  # the module archive
            pyz = archive.open_embedded_archive(name)
            for module in pyz.toc:
                out[module] = pyz.extract(module, raw=True) or b""
        else:
            out[name] = archive.extract(name) or b""
    return out


def main(folder: str, target: str) -> int:
    app, problems = Path(folder), []
    names = {}
    for path in sorted(p for p in app.rglob("*") if p.is_file()):
        name, data = path.relative_to(app).as_posix(), path.read_bytes()
        names[name] = hashlib.sha256(data).hexdigest()
        if path.suffix.lower() in (".exe", ".bat", ".cmd", ".ps1", ".vbs", ".sys") and name not in PROGRAMS:
            problems.append(f"unexpected program: {name}")
        if UNWANTED.search(name):
            problems.append(f"unwanted component: {name}")
        if SECRETS.search(data):
            problems.append(f"looks like a secret: {name}")
        if path.suffix == ".zip":
            with zipfile.ZipFile(path) as z:
                problems += [f"looks like a secret: {name}/{n}" for n in z.namelist() if SECRETS.search(z.read(n))]
    code = modules(app)
    for name, data in code.items():
        if UNWANTED.search(name) or name in ("PIL.ImageMath", "PIL.ImageTk", "http.server", "socketserver"):
            problems.append(f"unwanted module: {name}")
        if SECRETS.search(data):
            problems.append(f"looks like a secret: module {name}")
    components = []
    for line in (ROOT / "requirements.txt").read_text().splitlines():
        if match := re.match(r"([A-Za-z0-9_.-]+)==([\w.]+)$", line.strip()):
            name, version = match.groups()
            if metadata.version(name) != version:
                problems.append(f"{name} {metadata.version(name)} is installed, {version} is required")
            components.append({"type": "library", "name": name, "version": version, "purl": f"pkg:pypi/{name.lower()}@{version}", "licenses": [{"license": {"id": LICENSES[name]}}]})
    import tkinter
    components += [
        {"type": "platform", "name": "CPython", "version": platform.python_version(), "licenses": [{"license": {"id": "Python-2.0"}}]},
        {"type": "library", "name": "OpenSSL", "version": ssl.OPENSSL_VERSION.split()[1], "licenses": [{"license": {"id": "Apache-2.0"}}]},
        {"type": "library", "name": "Tcl/Tk", "version": tkinter.Tcl().call("info", "patchlevel"), "licenses": [{"license": {"id": "TCL"}}]},
        {"type": "library", "name": "zlib", "version": zlib.ZLIB_RUNTIME_VERSION, "licenses": [{"license": {"id": "Zlib"}}]},
        {"type": "application", "name": "PyInstaller bootloader", "version": metadata.version("pyinstaller")},
    ]
    version = re.search(r'__version__ = "([\d.]+)"', (ROOT / "tradeaxis_connector" / "__init__.py").read_text()).group(1)
    whole = hashlib.sha256(json.dumps(names, sort_keys=True).encode()).hexdigest()
    sbom = {"bomFormat": "CycloneDX", "specVersion": "1.6", "serialNumber": f"urn:uuid:{uuid.UUID(whole[:32])}", "version": 1,
            "metadata": {"component": {"type": "application", "name": "GoTradeBuddies Connector", "version": version,
                                       "properties": [{"name": "tradeaxis:files", "value": str(len(names))}, {"name": "tradeaxis:tree-sha256", "value": whole}]}},
            "components": components}
    Path(target).write_text(json.dumps(sbom, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(names)} files, {len(code)} modules, {len(components)} components, {len(problems)} problems")
    for problem in problems:
        print("  " + problem)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:3]))
