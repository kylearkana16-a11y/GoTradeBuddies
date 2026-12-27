"""`TradeAxisConnector.exe --self-test <file>`: Setup runs the version it has just installed before it lets go of the previous one. The word "ok"
in <file> means that everything the app needs is there and works on this PC. Reads the saved accounts, writes nothing but <file> and the log,
sends nothing, and leaves MT5 alone."""

from __future__ import annotations

import logging
import multiprocessing
import os
import sys
import threading
from pathlib import Path
from queue import Empty

SECONDS = 75


def child(queue) -> None:
    import MetaTrader5  # noqa: F401 - the worker processes need it
    import numpy  # noqa: F401
    queue.put("ok")


def run(target: str) -> int:
    log = logging.getLogger("tradeaxis")
    threading.Timer(SECONDS, lambda: os._exit(3)).start()  # a test that hangs has failed
    try:
        import tkinter as tk

        from . import __version__
        from .app import tray_image
        from .config import release_keys
        from .store import load_accounts, load_settings
        release_keys()
        load_settings()
        load_accounts()
        tray_image()
        import pystray  # noqa: F401
        root = tk.Tk()
        root.withdraw()
        root.destroy()
        ctx = multiprocessing.get_context("spawn")
        queue = ctx.Queue()
        process = ctx.Process(target=child, args=(queue,), daemon=True)
        process.start()
        answer = ""
        for _ in range(120):  # a slow PC needs time; a worker that ended without a word has failed already
            alive = process.is_alive()
            try:
                answer = queue.get(timeout=0.5)
                break
            except Empty:
                if not alive:
                    break
        if answer != "ok":
            raise RuntimeError("the worker process did not start")
        process.join(10)
        Path(target).write_text("ok", encoding="ascii")
        log.info("self-test of %s passed", __version__)
        code = 0
    except Exception as error:
        log.error("self-test failed: %s", type(error).__name__)
        code = 1
    logging.shutdown()
    sys.stdout and sys.stdout.flush()
    os._exit(code)
