"""What this build is for (P2K.9). `build/build.ps1` writes build_config.json into the package; without one (source checkout) it is a local build.

- local: TradeAxis on this PC or an address the user enters; follows releases signed for the "local" channel.
- production: exactly one https address, fixed when the app is built; follows "production" releases only.

release_keys.json holds the public keys of the release signer, per channel. They are part of the app: no server can change them. The private
keys are never in the repository, on the TradeAxis server or in the app (docs/backend/connector-distribution.md)."""

from __future__ import annotations

import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
HTTPS = re.compile(r"https://[A-Za-z0-9.-]+(:\d{1,5})?")
LOOPBACK = re.compile(r"http://(localhost|127\.0\.0\.1)(:\d{1,5})?")


def read_build(path: Path) -> tuple[str, str]:
    """(channel, server address). A damaged or impossible description stops the app: it must never fall back to another environment."""
    if not path.exists():
        return "local", "http://localhost:3000"
    value = json.loads(path.read_text(encoding="utf-8"))
    channel, server = value.get("channel"), str(value.get("server", ""))
    if channel == "local" and (HTTPS.fullmatch(server) or LOOPBACK.fullmatch(server)):
        return channel, server
    if channel == "production" and HTTPS.fullmatch(server):
        return channel, server
    raise RuntimeError("build_config.json does not name a valid channel and server")


CHANNEL, DEFAULT_SERVER = read_build(HERE / "build_config.json")


def release_keys(channel: str = CHANNEL) -> dict[str, bytes]:
    """Key id -> X and Y of the ECDSA P-256 public key (64 bytes), for the keys trusted for this channel."""
    listed = json.loads((HERE / "release_keys.json").read_text(encoding="utf-8"))["keys"]
    return {k["id"]: bytes.fromhex(k["public"]) for k in listed if k["channel"] == channel}


def allowed_server(url: str, channel: str = CHANNEL, fixed: str = DEFAULT_SERVER) -> bool:
    """https anywhere, or plain http only to this PC. A production build talks to its own address and nothing else."""
    if channel == "production":
        return url == fixed
    return bool(HTTPS.fullmatch(url) or LOOPBACK.fullmatch(url))


def same_server(a: str, b: str) -> bool:
    """The same TradeAxis: scheme, host and port. localhost and 127.0.0.1 are both this PC."""
    clean = lambda u: re.sub(r"^http://127\.0\.0\.1(?=[:/]|$)", "http://localhost", u.lower().rstrip("/"))  # noqa: E731
    return clean(a) == clean(b)
