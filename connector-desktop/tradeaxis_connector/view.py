"""What the window says about an account, separate from how it is drawn (app.py), so it is tested without a window. Colors are the TradeAxis
dashboard's own (src/app/v16.css)."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass

DARK = {
    "canvas": "#0b0b0c", "surface": "#171719", "subtle": "#242426", "hover": "#2f2f32", "text": "#fafafa", "muted": "#a1a1aa", "faint": "#63636b",
    "line": "#2c2c2e", "primary": "#fafafa", "primaryText": "#18181b", "primaryHover": "#d4d4d8", "positive": "#4ade80", "negative": "#f87171",
    "warn": "#fbbf24", "greenBg": "#14281d", "redBg": "#351c20", "yellowBg": "#30271a",
}
LIGHT = {
    "canvas": "#fafafa", "surface": "#ffffff", "subtle": "#f0f0f2", "hover": "#e4e4e7", "text": "#18181b", "muted": "#66666f", "faint": "#a1a1aa",
    "line": "#e4e4e7", "primary": "#18181b", "primaryText": "#fafafa", "primaryHover": "#3f3f46", "positive": "#15803d", "negative": "#b91c1c",
    "warn": "#a16207", "greenBg": "#e9f6ed", "redBg": "#fceeee", "yellowBg": "#fff4df",
}
STALE_AFTER = 180  # the connector reports at least once a minute; three missed reports are not "Connected" any more
LATE = 600  # P2L-PRIVATE-TESTING-R: a scheduled synchronization may be this late, as STALE_GRACE_MS in src/lib/connector/schedule.ts
CODE_LENGTH, CODE_GROUP = 12, 4  # as CONNECT_CODE in src/lib/connector/protocol.ts

# status -> (words, color, busy)
STATUS = {
    "ready": ("Ready to sync", "warn", False),
    "not_open": ("Waiting for MT5", "muted", False),
    "other_account": ("Waiting for MT5", "muted", False),
    "waiting": ("Starting", "muted", True),
    "synchronizing": ("Synchronizing", "text", True),
    "connected": ("Connected", "positive", False),
    "retrying": ("Retrying", "warn", True),
    "failed": ("Sync failed", "negative", False),
    "offline": ("Offline", "muted", False),
    "paused": ("Paused", "warn", False),
    "revoked": ("Not authorized", "negative", False),
}


@dataclass(frozen=True)
class View:
    words: str
    color: str
    busy: bool
    action: str  # the card's main button
    can_act: bool
    live: bool  # MT5 reports this account now: only then are open positions and floating P&L shown
    detail: str


def view(row: dict, now: float) -> View:
    status = "paused" if row.get("paused") and row.get("status") != "revoked" else str(row.get("status", "waiting"))
    words, color, busy = STATUS.get(status, STATUS["waiting"])
    last = float(row.get("lastSuccess") or 0)
    live = status == "connected"
    interval = float(row.get("interval") or 0)
    if live and now - last > (interval + LATE if interval else STALE_AFTER):
        words, color, live = "Stale", "warn", False
    if status == "revoked":
        action, can = "Enter a new code", True
    elif row.get("awaiting"):
        action, can = "Sync This Account", status == "ready"
    else:
        # On a schedule TradeAxis takes nothing before the next turn; the button is then only good for trying again at once after a failure.
        action, can = "Sync Now", status in ("retrying", "failed") or (status == "connected" and not interval)
    detail = str(row.get("detail", ""))
    if live:
        detail = next_sync(float(row.get("nextSync") or 0), interval, now) if interval else ""  # else the figures say it
    elif words == "Stale":
        detail = "The last synchronization is overdue. The connector keeps trying." if interval else "No confirmed synchronization for some minutes. The connector keeps trying."
    return View(words, color, busy, action, can, live, detail)


def clean_code(text: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", text).upper()[:CODE_LENGTH]


def grouped(code: str) -> str:
    return "-".join(code[i:i + CODE_GROUP] for i in range(0, len(code), CODE_GROUP))


def last_sync(seconds: float, now: float) -> str:
    if not seconds:
        return "Never synchronized"
    day = "%H:%M:%S" if time.localtime(seconds)[:3] == time.localtime(now)[:3] else "%b %d, %H:%M"
    return "Last sync " + time.strftime(day, time.localtime(seconds))


def next_sync(at: float, interval: float, now: float) -> str:
    minutes = round(interval / 60)
    every = f"Synchronizes every {minutes} minute{'' if minutes == 1 else 's'}" if minutes else f"Synchronizes every {int(interval)} seconds"
    return f"{every}. Next: {time.strftime('%H:%M', time.localtime(at)) if at > now else 'due now'}"


def summary(rows: list[dict], now: float) -> str:
    live = sum(view(r, now).live for r in rows)
    ready = sum(r.get("status") == "ready" and not r.get("paused") for r in rows)
    if not rows:
        return "Not connected yet"
    return f"{live} of {len(rows)} account{'' if len(rows) == 1 else 's'} connected" + (f" · {ready} ready to sync" if ready else "")


def update_view(state: str, detail: str, progress: float, offer) -> tuple[str, str, str, tuple[str, ...]]:
    """(words, mark, color, buttons) of the update line."""
    version = offer.version if offer else ""
    if state == "downloading":
        return f"Downloading version {version}: {int(progress * 100)} %", "ring", "text", ()
    if state == "verifying":
        return f"Verifying version {version}", "ring", "text", ()
    if state == "installing":
        return f"Installing version {version}. The connector closes and opens again by itself.", "ring", "text", ()
    if state == "updated":
        return detail, "check", "positive", ("Close",)
    if state == "failed":
        return detail, "dot", "negative", ("Retry", "Close")
    if state == "restart":
        return detail, "dot", "warn", ("Retry", "Close")
    if offer and offer.urgent:
        return f"Version {version} is a required security update. Synchronization continues; please update now.", "dot", "warn", ("Update now", "What's new")
    return f"Version {version} is available.", "dot", "positive", ("Update now", "What's new", "Later")
