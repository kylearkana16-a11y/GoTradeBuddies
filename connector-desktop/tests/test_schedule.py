"""P2L-PRIVATE-TESTING-R: the schedule TradeAxis sets. A stand-in for its rules answers here; the clock is the test's own. Synthetic data only."""

from __future__ import annotations

from fake_mt5 import FakeMT5, HistoryOrder, Position, Recorder
from test_connector import T0, authorize, deal, worker
from tradeaxis_connector.api import Answer
from tradeaxis_connector.store import load_accounts
from tradeaxis_connector.view import view

EVERY = 1800


class Scheduled(Recorder):
    """Takes records once per interval, as src/server/dal/connector.ts."""

    def __init__(self, now):
        super().__init__()
        self.now, self.last, self.done = now, None, False
        self.taken: list[dict] = []
        self.beats: list[float] = []
        self.refused: list[float] = []
        self.down = False

    def sync(self, token, message):
        now = self.now[0]
        self.messages.append(message)
        if self.down:
            return Answer(0, {})
        carries = message["account"] is not None or "positions" in message or message["deals"] or "history" in message
        wait = max(0, int(self.last + EVERY - now)) if self.last is not None and self.done else 0
        if not carries:
            self.beats.append(now)
            return Answer(200, {"ok": True, "ack": message["seq"], "interval": EVERY, "nextIn": wait})
        if wait:
            self.refused.append(now)
            return Answer(429, {"ok": False, "code": "interval", "error": "later", "interval": EVERY, "nextIn": wait}, 300.0)
        self.taken.append({**message, "at": now})
        if message.get("history", {}).get("complete", True):
            self.last, self.done = now, True
        return Answer(200, {"ok": True, "ack": message["seq"], "interval": EVERY, "nextIn": EVERY if self.done else 0})


def setup(deals=(), positions=()):
    now = [float(T0)]
    fake, server = FakeMT5(), Scheduled(now)
    fake.deals, fake.positions, fake.tick_time = list(deals), list(positions), T0
    w = worker(fake, server, [authorize().key], clock=lambda: now[0])
    w.live_client = type("Live", (), {"live": lambda *_a: (_ for _ in ()).throw(AssertionError("no live message on a schedule"))})()
    w.step()
    return w, fake, server, now


def run_for(w, fake, now, seconds, each=1):
    for _ in range(int(seconds // each)):
        now[0] += each
        fake.tick_time = int(now[0])
        w.step()
        w.live()


def tickets(messages):
    return [d["ticket"] for m in messages for d in m["deals"]]


def test_the_first_synchronization_is_immediate_and_a_day_has_48_of_them():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    assert len(server.taken) == 1 and tickets(server.taken) == ["1"] and server.taken[0]["history"]["complete"]
    fake.positions = [Position(11, 11, "EURUSD", 0, 1.0, 1.1, T0, 1.101, 0, 0, 10.0, 0.0)]
    for i in range(24 * 360):  # prices move all day
        fake.acct = fake.acct._replace(profit=float(i % 9), equity=50000.0 + i % 9)
        run_for(w, fake, now, 10, 10)
    assert 47 <= len(server.taken) - 1 <= 48 and not server.refused
    assert 230 <= len(server.beats) <= 290  # a sign of life every five minutes
    gaps = [b["at"] - a["at"] for a, b in zip(server.taken, server.taken[1:])]
    assert min(gaps) >= EVERY and max(gaps) <= EVERY + 20
    assert max(b - a for a, b in zip(sorted([*server.beats, *(m["at"] for m in server.taken)]), sorted([*server.beats, *(m["at"] for m in server.taken)])[1:])) <= 310


def test_new_deals_wait_for_the_turn_and_confirmed_ones_are_not_sent_again():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    run_for(w, fake, now, 60)
    fake.deals.append(deal(2, int(now[0]), position=901))
    run_for(w, fake, now, 600)
    assert tickets(server.taken) == ["1"]
    run_for(w, fake, now, 1200)
    assert tickets(server.taken) == ["1", "2"]
    run_for(w, fake, now, EVERY + 5)
    assert tickets(server.taken) == ["1", "2"] and server.taken[-1]["account"]["balance"] == "50000.00"  # figures every time, trades once


def test_a_deal_the_broker_changed_afterwards_is_sent_again():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    fake.deals[0] = fake.deals[0]._replace(swap=-1.25)
    run_for(w, fake, now, EVERY + 5)
    assert tickets(server.taken) == ["1", "1"]


def test_money_at_risk_in_another_currency_is_worked_out_at_once_and_kept_over_a_restart():
    w, fake, server, now = setup()
    fake.history_orders = [HistoryOrder(1003, 0.84, 0.88)]
    run_for(w, fake, now, 30)
    fake.deals = [deal(3, int(now[0]), symbol="EURGBP", price=0.85, order=1003)]
    run_for(w, fake, now, 10)
    assert load_accounts()[0].extra["planned"]["3"][0] == "1000.00"
    again = worker(fake, server, [load_accounts()[0].key], clock=lambda: now[0])
    run_for(again, fake, now, EVERY)
    sent = [d for m in server.taken for d in m["deals"] if d["ticket"] == "3"]
    assert len(sent) == 1 and sent[0]["riskMoney"] == "1000.00" and not load_accounts()[0].extra["planned"]


def test_a_restart_keeps_the_schedule():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    run_for(w, fake, now, 400)
    again = worker(fake, server, [load_accounts()[0].key], clock=lambda: now[0])
    run_for(again, fake, now, 60)
    assert len(server.taken) == 1 and not server.refused and server.beats[-1] >= now[0] - 60
    run_for(again, fake, now, EVERY - 460 + 5)
    assert len(server.taken) == 2


def test_an_unreachable_tradeaxis_misses_nothing_and_gets_no_repeats_afterwards():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    server.down = True
    run_for(w, fake, now, 600)
    fake.deals.append(deal(2, int(now[0]), position=901))
    run_for(w, fake, now, 4 * 3600, 5)
    assert w.statuses[-1]["status"] in ("failed", "retrying")
    fake.deals.append(deal(4, int(now[0]), position=902))
    server.down = False
    run_for(w, fake, now, 700)
    assert tickets(server.taken) == ["1", "2", "4"]
    run_for(w, fake, now, 2 * EVERY, 5)
    assert tickets(server.taken) == ["1", "2", "4"]


def test_without_its_broker_mt5_figures_are_not_sent_as_new_ones():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    fake.term = fake.term._replace(connected=False)
    run_for(w, fake, now, 2 * EVERY, 5)
    assert len(server.taken) == 1 and server.messages[-1]["terminal"]["connected"] is False
    closed = int(now[0]) - 1000
    fake.term = fake.term._replace(connected=True)
    run_for(w, fake, now, 30)
    fake.deals.append(deal(5, closed, position=901))  # MT5 loads it a little later
    run_for(w, fake, now, 60)
    assert tickets(server.taken) == ["1", "5"]


def test_sync_now_does_not_come_before_the_turn_and_then_sends_the_week_again():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    w.command("sync", next(iter(w.runs)))
    run_for(w, fake, now, 900)
    assert len(server.taken) == 1 and not server.refused
    run_for(w, fake, now, 905)
    assert tickets(server.taken) == ["1", "1"]


def test_an_interrupted_first_import_goes_on_after_its_last_confirmed_page():
    many = [deal(i, T0 - 5000 + i, position=i) for i in range(1, 2501)]
    now = [float(T0)]
    fake, server = FakeMT5(), Scheduled(now)
    fake.deals = many
    take, count = server.sync, [0]

    def once(token, message):
        count[0] += 1
        return Answer(0, {}) if count[0] == 3 else take(token, message)

    server.sync = once
    w = worker(fake, server, [authorize().key], clock=lambda: now[0])
    w.step()
    assert len(tickets(server.taken)) == 2000 and load_accounts()[0].extra["imported"] and not load_accounts()[0].backfill_done
    run_for(w, fake, now, 30)
    assert set(tickets(server.taken)) == {str(i) for i in range(1, 2501)} and len(tickets(server.taken)) == 2501
    assert load_accounts()[0].backfill_done and "imported" not in load_accounts()[0].extra


def test_a_tradeaxis_without_a_schedule_gets_the_adaptive_synchronization_back():
    w, fake, server, now = setup([deal(1, T0 - 50)])
    server.sync = lambda token, message: (server.messages.append(message), Answer(200, {"ok": True, "ack": message["seq"]}))[1]
    run_for(w, fake, now, 330)
    assert next(iter(w.runs.values())).interval == 0
    before = len(server.messages)
    run_for(w, fake, now, 180)
    assert len(server.messages) - before >= 2


def test_the_window_shows_the_next_turn_and_calls_only_an_overdue_one_stale():
    row = {"status": "connected", "lastSuccess": 10_000.0, "interval": EVERY, "nextSync": 11_800.0}
    fine = view(row, 11_700.0)
    assert fine.words == "Connected" and fine.detail.startswith("Synchronizes every 30 minutes. Next: ") and not fine.can_act
    assert view(row, 12_500.0).words == "Stale"
    assert view({**row, "interval": 0}, 11_700.0).words == "Stale"
    assert view({**row, "status": "failed"}, 11_700.0).can_act
