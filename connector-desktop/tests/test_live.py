"""P2J-R1-R live figures: what is sent for open pages, how often, and that they never disturb synchronization. Synthetic MT5 data only."""

from __future__ import annotations

import threading
import time

from fake_mt5 import FakeMT5, Order, Position, Recorder, account
from test_connector import T0, authorize, deal, worker
from tradeaxis_connector.api import Answer, Client, PatientClient
from tradeaxis_connector.store import Settings, load_accounts
from tradeaxis_connector.worker import retry_wait


class LiveRecorder:
    def __init__(self):
        self.messages: list[dict] = []
        self.answers: list[Answer] = []

    def live(self, token, message):
        self.messages.append(message)
        return self.answers.pop(0) if self.answers else Answer(200, {"ok": True, "watched": True})


def position(ticket=11, price=1.101, profit=10.0, volume=1.0, sl=0.0):
    return Position(ticket, ticket, "EURUSD", 0, volume, 1.1, T0, price, sl, 0, profit, 0.0)


def setup(settings=None, positions=None):
    fake, rec, live, now = FakeMT5(), Recorder(), LiveRecorder(), [float(T0)]
    fake.positions = [position()] if positions is None else positions
    w = worker(fake, rec, [authorize().key], clock=lambda: now[0], settings=settings)
    w.live_client = live
    w.step()
    w.live()
    return w, fake, rec, live, now


def move(fake, profit):
    fake.positions = [fake.positions[0]._replace(price_current=1.1 + profit / 100_000, profit=profit)]
    fake.acct = fake.acct._replace(profit=profit, equity=50000.0 + profit)


def run_for(w, fake, now, seconds, moving=True):
    """The worker's own loop: a step and live looks every second."""
    for i in range(seconds):
        if moving:
            move(fake, float(i % 7) + now[0] % 5)
        now[0] += 1
        w.step()
        w.live()


def watch(rec, live, open_):
    """TradeAxis says whether a page is open, with every answer."""
    rec.sync = lambda token, message: (rec.messages.append(message), Answer(200, {"ok": True, "ack": message["seq"], "watched": open_}))[1]
    live.live = lambda token, message: (live.messages.append(message), Answer(200, {"ok": True, "watched": open_}))[1]


def test_a_moving_price_is_sent_every_two_seconds_with_figures_and_positions_of_one_message():
    w, fake, rec, live, now = setup()
    saved, first = len(rec.messages), len(live.messages)
    for i in range(10):
        move(fake, 5.0 - i)  # from profit to loss
        now[0] += 1
        w.live()
    assert len(live.messages) - first == 5 and len(rec.messages) == saved
    last = live.messages[-1]
    assert last["account"]["profit"] == last["positions"][0]["profit"] == "-4.00" and last["orders"] == [] and last["deals"] == []
    assert "history" not in last and last["symbols"] == [{"symbol": "EURUSD", "digits": 5}] and last["every"] == 10


def test_unchanged_figures_are_only_confirmed():
    for positions in (None, []):
        w, _fake, _rec, live, now = setup(positions=positions)
        first = len(live.messages)
        for _ in range(60):
            now[0] += 1
            w.live()
        assert 5 <= len(live.messages) - first <= 7  # every 10 s, below the 20 s after which a page calls them stale


def test_requests_per_minute_follow_who_looks_and_what_is_open():
    def per_minute(open_, positions, moving=True):
        w, fake, rec, live, now = setup(positions=positions)
        watch(rec, live, open_)
        run_for(w, fake, now, 70, moving and positions is None)  # settles
        before = len(rec.messages), len(live.messages)
        run_for(w, fake, now, 300, moving and positions is None)
        return (len(rec.messages) - before[0]) / 5, (len(live.messages) - before[1]) / 5

    saved, live = per_minute(True, None)
    assert saved <= 1.2 and 27 <= live <= 31  # page open, prices moving: every 2 s
    saved, live = per_minute(True, [])
    assert saved <= 1.2 and 4 <= live <= 6  # page open, nothing open: a confirmation every 10 s
    saved, live = per_minute(False, None)
    assert saved <= 1.2 and 3.5 <= saved + live <= 4.4  # nobody looks: every 15 s
    for case in ((False, []), (False, None, False)):
        saved, live = per_minute(*case)
        assert 0.8 <= saved <= 1.2 and live == 0  # nothing open, or a closed market: one message a minute


def test_a_page_that_opens_speeds_the_account_up_with_the_next_message():
    w, fake, rec, live, now = setup()
    watch(rec, live, False)
    run_for(w, fake, now, 70)
    watch(rec, live, True)
    before = len(live.messages)
    run_for(w, fake, now, 16)  # the next message is at most 15 s away
    assert len(live.messages) > before
    before = len(live.messages)
    run_for(w, fake, now, 10)
    assert 4 <= len(live.messages) - before <= 6


def test_with_nobody_looking_every_trade_event_is_still_synchronized_within_a_second():
    w, fake, rec, live, now = setup(positions=[])
    watch(rec, live, False)
    run_for(w, fake, now, 70, moving=False)

    def next_second():
        before = len(rec.messages)
        now[0] += 1
        w.step()
        assert len(rec.messages) == before + 1
        return rec.messages[-1]

    fake.positions = [position()]
    fake.deals = [deal(4, int(now[0]), position=11)]
    assert [d["ticket"] for d in next_second()["deals"]] == ["4"]
    fake.positions = [position(sl=1.09)]
    assert next_second()["positions"][0]["sl"] == "1.09"
    fake.positions = []
    fake.deals.append(deal(5, int(now[0]), kind=1, entry=1, position=11, profit=-10.0, reason=4))
    sent = next_second()
    assert sent["positions"] == [] and sent["deals"][-1]["reason"] == "sl"


def test_a_busy_tradeaxis_is_not_asked_more_often_and_its_retry_after_is_kept():
    w, fake, rec, live, now = setup()
    watch(rec, live, True)
    run_for(w, fake, now, 5)
    live.live = lambda token, message: (live.messages.append(message), Answer(503, {"code": "busy"}, 40.0))[1]
    before, saved = len(live.messages), len(rec.messages)
    run_for(w, fake, now, 38)
    assert len(live.messages) - before == 1 and len(rec.messages) - saved <= 1  # prices are not saved more often instead
    rec.sync = lambda token, message: (rec.messages.append(message), Answer(429, {"code": "rate"}, 60.0))[1]
    fake.positions = []
    run_for(w, fake, now, 1, moving=False)
    run = next(iter(w.runs.values()))
    assert run.next_try - now[0] >= 60


def test_connectors_that_failed_together_come_back_spread_out():
    waits = [retry_wait(1, "busy") for _ in range(400)]
    assert min(waits) >= 5 and max(waits) <= 10 and max(waits) - min(waits) > 4
    assert max(retry_wait(9, "busy") for _ in range(200)) <= 600 and min(retry_wait(1, "refused") for _ in range(200)) >= 30
    again = [retry_wait(1, "busy", 30) for _ in range(400)]
    assert min(again) >= 30 and max(again) - min(again) > 10


def test_a_starting_pc_staggers_its_accounts():
    w, _fake, _rec, _live, now = setup()
    w.runs["other"] = w.runs[next(iter(w.runs))].__class__(authorize("50002"))
    w.stagger()
    first, second = (r.next_try - now[0] for r in w.runs.values())
    assert 0 <= first <= 3 and 1 <= second <= 4


def test_trades_closed_while_mt5_was_cut_off_are_found_after_it_reconnects_however_long_that_was():
    w, fake, rec, live, now = setup()
    watch(rec, live, False)
    run_for(w, fake, now, 5)
    fake.term = fake.term._replace(connected=False)
    closed = int(now[0]) + 60
    fake.tick_time = int(now[0])
    run_for(w, fake, now, 5 * 3600, moving=False)  # hours without the broker
    assert load_accounts()[0].cursor <= closed + 3600
    sent = len(rec.messages)
    fake.term = fake.term._replace(connected=True)
    fake.tick_time = int(now[0])
    run_for(w, fake, now, 3, moving=False)
    fake.positions = []  # MT5 loads the missed history a little later
    run_for(w, fake, now, 5, moving=False)
    fake.deals = [deal(9, closed, kind=1, entry=1, position=11, profit=25.0, reason=5)]
    run_for(w, fake, now, 70, moving=False)
    assert "9" in [d["ticket"] for m in rec.messages[sent:] for d in m["deals"]]


def test_a_position_that_went_without_its_deal_is_looked_for_once_more():
    w, fake, rec, live, now = setup()
    watch(rec, live, False)
    run_for(w, fake, now, 5)
    fake.positions = []
    run_for(w, fake, now, 5, moving=False)
    fake.deals = [deal(8, T0 - 2 * 86_400, kind=1, entry=1, position=11, profit=5.0)]  # an old time, outside the usual hour
    before = len(rec.messages)
    run_for(w, fake, now, 62, moving=False)
    assert "8" in [d["ticket"] for m in rec.messages[before:] for d in m["deals"]]
    full = [m for m in rec.messages if m["deals"]]
    run_for(w, fake, now, 200, moving=False)
    assert len([m for m in rec.messages if m["deals"]]) == len(full)  # once, not every minute


def test_sync_now_from_the_page_is_followed_once():
    w, fake, rec, live, now = setup()
    asked = {"ok": True, "watched": True, "syncRequested": "2026-12-26T10:00:00.000Z"}
    live.live = lambda token, message: (live.messages.append(message), Answer(200, dict(asked)))[1]
    before = len([m for m in rec.messages if m.get("history")])
    run_for(w, fake, now, 30)
    assert len([m for m in rec.messages if m.get("history")]) == before + 1


def test_low_resource_mode_sends_every_five_seconds():
    w, fake, _rec, live, now = setup(settings=Settings(low_resource=True))
    first = len(live.messages)
    for i in range(20):
        move(fake, float(i))
        now[0] += 1
        w.live()
    assert 3 <= len(live.messages) - first <= 4


def test_only_a_tradeaxis_without_live_figures_gets_prices_saved_more_often():
    w, fake, rec, live, now = setup()

    def saved_in(seconds):
        before = len(rec.messages)
        run_for(w, fake, now, seconds)
        return len(rec.messages) - before

    run_for(w, fake, now, 3)
    assert saved_in(120) <= 3
    live.answers = [Answer(404, {})]
    run_for(w, fake, now, 2)
    count = len(live.messages)
    assert saved_in(60) >= 14 and len(live.messages) == count  # an older TradeAxis: the former 3-second cadence, and no live retries


def test_a_closed_or_changed_position_synchronizes_at_once_with_its_deal():
    w, fake, rec, _live, now = setup()
    fake.deals = [deal(5, T0 + 1, kind=1, entry=1, position=11, profit=10.0, reason=5)]
    fake.positions = []
    now[0] += 1
    w.live()
    assert w.nudged
    w.step()
    sent = rec.messages[-1]
    assert sent["positions"] == [] and [d["ticket"] for d in sent["deals"]] == ["5"] and sent["deals"][0]["reason"] == "tp"


def test_a_deal_that_mt5_lists_after_the_position_went_is_found_at_the_next_check():
    w, fake, rec, _live, now = setup()
    fake.positions = []
    now[0] += 1
    w.live()
    w.step()
    assert rec.messages[-1]["positions"] == [] and not rec.messages[-1]["deals"]
    fake.deals = [deal(6, T0 + 1, kind=1, entry=1, position=11, profit=10.0)]
    for _ in range(3):
        now[0] += 1
        w.live()
        w.step()
    assert [d["ticket"] for d in rec.messages[-1]["deals"]] == ["6"]


def test_partial_close_stop_change_and_pending_order_are_each_noticed():
    w, fake, rec, live, now = setup()
    for change in (lambda: setattr(fake, "positions", [position(volume=0.4)]), lambda: setattr(fake, "positions", [position(volume=0.4, sl=1.09)]),
                   lambda: setattr(fake, "orders", [Order(2, "EURUSD", 2, 1, 0.5, 1.05, 0, 1.04, 1.2, T0, 0)])):
        change()
        now[0] += 1
        w.nudged = False
        before = len(rec.messages)
        w.live()
        w.step()
        assert w.nudged and len(rec.messages) == before + 1
    assert live.messages[-1]["positions"][0]["sl"] == "1.09" and live.messages[-1]["orders"][0]["type"] == "buy_limit"


def test_live_failures_back_off_and_never_change_the_connection():
    w, fake, _rec, live, now = setup()
    status = w.statuses[-1]["status"]
    live.answers = [Answer(0, {})] * 50
    first = len(live.messages)
    for i in range(60):
        move(fake, float(i))
        now[0] += 1
        w.live()
    run = next(iter(w.runs.values()))
    assert len(live.messages) - first <= 6 and run.failures == 0 and run.status == status and run.state.device_token()
    live.answers = [Answer(401, {"code": "revoked"})]
    now[0] += 60
    w.live()
    assert run.state.device_token()  # only a synchronization answer ends the authorization


def test_paused_switched_and_closed_terminals_send_nothing_live():
    w, fake, _rec, live, now = setup()
    count = len(live.messages)
    key = next(iter(w.runs))
    w.command("pause", key)
    move(fake, 3.0)
    now[0] += 5
    w.live()
    w.command("resume", key)
    fake.acct = account(login=60002)
    now[0] += 5
    w.live()
    fake.fail_account = True
    now[0] += 5
    w.live()
    assert len(live.messages) == count


def test_live_figures_continue_while_a_slow_synchronization_waits(monkeypatch):
    main = threading.current_thread()
    looks: list[bool] = []

    def slow(self, method, path, data, content_type, token=None, extra=None):
        assert threading.current_thread() is not main
        time.sleep(0.55)
        return Answer(200, {"ok": True, "path": path})

    monkeypatch.setattr(Client, "send", slow)
    client = PatientClient("http://localhost:1", lambda: looks.append(threading.current_thread() is main))
    assert client.sync("tax1_x", {}).body["path"].endswith("/sync")
    assert len(looks) >= 3 and all(looks)  # MT5 is only ever read from the worker's own thread


def test_a_failing_request_thread_is_an_unreachable_answer(monkeypatch):
    monkeypatch.setattr(Client, "send", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("x")))
    monkeypatch.setattr(threading, "excepthook", lambda _args: None)
    assert PatientClient("http://localhost:1", lambda: None).sync("t", {}).status == 0
