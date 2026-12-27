"""`TradeAxisConnector.exe --self-test <file>`: Setup runs the version it has just installed before it lets go of the previous one. The word "ok"
in <file> means that everything the app needs is there and works on this PC, "failed" that it does not. Reads the saved accounts, writes nothing but <file> and the log,
sends nothing, and leaves MT5 alone."""

from __future__ import annotations

import logging
import multiprocessing
import os
import threading
from pathlib import Path
from queue import Empty

SECONDS = 75


def child(queue) -> None:
    try:
        import MetaTrader5  # noqa: F401 - the worker processes need it
        import numpy  # noqa: F401
        queue.put("ok")
    except BaseException as error:  # said here: an unhandled one would wait in an error window
        queue.put(type(error).__name__)


def run(target: str) -> int:
    log = logging.getLogger("tradeaxis")
    process = None

    def end(word: str, code: int) -> None:
        if process is not None and process.is_alive():
            process.kill()  # this test's own worker
        Path(target).write_text(word, encoding="ascii")
        logging.shutdown()
        os._exit(code)
    threading.Timer(SECONDS, lambda: end("failed", 3)).start()  # a test that hangs has failed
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
            raise RuntimeError(f"worker: {answer or 'no answer'}")
        process.join(10)
        log.info("self-test of %s passed", __version__)
    except Exception as error:
        log.error("self-test failed: %s: %s", type(error).__name__, str(error)[:200])
        end("failed", 1)
    end("ok", 0)
    return 0  # never reached
