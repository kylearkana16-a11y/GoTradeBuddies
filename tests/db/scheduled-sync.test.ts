import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, inject, test, vi } from "vitest";
import { firmKey, parseAccountFields } from "@/lib/accounts/account-input";
import { parseBatch, type SyncBatch } from "@/lib/connector/protocol";

/*
 * P2L-PRIVATE-TESTING-R: the 30-minute schedule of a real account, enforced by the server for every connector. Only the clock (Date) is the
 * test's own; the database, its policies and the routes are real. Synthetic values.
 */
const MINUTE = 60_000;
const admin = new Client(inject("adminUrl"));
let connector: typeof import("@/server/dal/connector");
let accounts: typeof import("@/server/dal/accounts");
let trading: typeof import("@/server/dal/trading");
let routes: Record<"sync" | "live", (request: NextRequest) => Promise<Response>>;
let sha256: (s: string) => string;
let openWorkspace: typeof import("@/server/dal/workspace").openWorkspace;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_MODE", "personal");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("TRADEAXIS_OWNER_ID", randomUUID());
  vi.stubEnv("DATABASE_URL", inject("appUrl"));
  vi.stubEnv("TRADEAXIS_SYNC_SECONDS", ""); // what every real account gets
  connector = await import("@/server/dal/connector");
  accounts = await import("@/server/dal/accounts");
  trading = await import("@/server/dal/trading");
  routes = { sync: (await import("@/app/api/connector/v1/sync/route")).POST, live: (await import("@/app/api/connector/v1/live/route")).POST };
  ({ sha256 } = await import("@/server/connector-auth"));
  ({ openWorkspace } = await import("@/server/dal/workspace"));
  await admin.connect();
});
afterAll(() => admin.end());
afterEach(() => { vi.useRealTimers(); });

const terminal = { build: 5000, connected: true, offsetMinutes: 0 };
const figures = (equity = "50010.00") => ({ balance: "50000.00", equity, profit: "10.00", margin: "120.00", freeMargin: "49890.00", marginLevel: "41675.00", credit: "0.00" });
const position = (profit = "10.00") => ({ ticket: "31", symbol: "EURUSD", type: "buy", volume: "1.00", priceOpen: "1.10000", time: "2026.12.01 09:00:00", priceCurrent: "1.10010", sl: null, tp: null, profit, swap: "0.00" });
const pair = (n: number, profit = "50.00") => {
  const base = { order: null, position: String(n), symbol: "EURUSD", volume: "1.00", commission: "-3.00", swap: "0.00", fee: "0.00", sl: null, tp: null, reason: "client", riskMoney: null, rewardMoney: null };
  return [
    { ...base, ticket: `${n}1`, time: "2026.12.10 09:00:00", type: "buy", entry: "in", price: "1.10000", profit: "0.00" },
    { ...base, ticket: `${n}2`, time: "2026.12.10 11:00:00", type: "sell", entry: "out", price: "1.10050", profit },
  ];
};
const history = (complete = true) => ({ from: "1970.01.01 00:00:00", to: "2026.12.20 09:00:00", complete });

async function connected(owner = { sub: randomUUID() }, login = String(100_000 + Math.floor(Math.random() * 1e8)), saved?: string) {
  const { workspace } = await openWorkspace(owner);
  const identity = { login, server: "Synthetic-Demo", company: "Synthetic Broker Ltd", currency: "USD", tradeMode: "demo", marginMode: "hedging" } as const;
  let account = saved;
  if (!account) {
    const parsed = parseAccountFields({ type: "Personal Live", provider: "Synthetic Broker", label: `Scheduled ${login}`, login, server: identity.server, status: "Active", size: "", openedOn: "2026-11-01", openingBalance: "" }, "2026-12-23");
    if ("error" in parsed) throw new Error(parsed.error);
    account = (await accounts.createAccount(owner, parsed.value, firmKey(parsed.value.providerName))).account.id;
  }
  const { code, deviceId } = await connector.createPairing(owner);
  const token = ((await connector.pairConnector({ v: 1, code, identity, terminal })).body as { token: string }).token;
  await connector.approveDevice(owner, deviceId, "UTC");
  let seq = 0;
  const raw = (over: Record<string, unknown> = {}) => ({ v: 1, batchId: randomUUID(), seq: ++seq, sentAt: new Date().toISOString(), identity, terminal, account: figures(), positions: [position()], orders: [], deals: [], ...over });
  const send = async (over: Record<string, unknown> = {}) => {
    const value = parseBatch(raw(over));
    if ("error" in value) throw new Error(value.error);
    return connector.ingestBatch(sha256(token), value as SyncBatch);
  };
  return {
    owner, login, workspace: workspace.id, account, deviceId, send, beat: () => send({ account: null, positions: null, orders: null }),
    post: (route: "sync" | "live", over: Record<string, unknown> = {}) => routes[route](new NextRequest(`http://localhost/api/connector/v1/${route}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(raw(over)) })),
    record: async () => (await accounts.listAccountData(owner)).accounts.find((a) => a.id === account)!,
  };
}
const n = async (sql: string, id: string) => (await admin.query(sql, [id])).rows[0].n as number;
const deals = (id: string) => n("SELECT count(*)::int n FROM app.trade_deals WHERE account_id = $1", id);
const trades = (id: string) => n("SELECT count(*)::int n FROM app.trades WHERE account_id = $1", id);
/** Only `Date` stands still; the database driver keeps its real timers. */
const clock = (start = Date.now()) => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  return { to: (minutes: number) => vi.setSystemTime(start + minutes * MINUTE) };
};

describe("30-minute schedule", () => {
  test("the first synchronization is taken at once, the next one after 30 minutes and not a second earlier", async () => {
    const s = await connected();
    const time = clock();
    expect(await s.send({ deals: pair(1), history: history() })).toMatchObject({ status: 200, body: { ok: true, interval: 1800, nextIn: 1800, backfillDone: true } });
    expect([await deals(s.account), await trades(s.account)]).toEqual([2, 1]);

    time.to(1);
    const early = await s.send({ account: figures("49000.00"), positions: [], deals: pair(2), history: history() });
    expect(early).toMatchObject({ status: 429, retryAfter: 300, body: { ok: false, code: "interval", interval: 1800, nextIn: 1740 } });
    time.to(30 - 1 / 60);
    expect((await s.send({ deals: pair(2), history: history() })).status).toBe(429);
    expect([await deals(s.account), await trades(s.account)]).toEqual([2, 1]);
    expect((await s.record()).snapshot).toMatchObject({ equity: "50010.00" });

    time.to(30);
    expect((await s.send({ account: figures("50200.00"), deals: pair(2), history: history() })).status).toBe(200);
    expect([await deals(s.account), await trades(s.account)]).toEqual([4, 2]);
    expect((await s.record()).snapshot).toMatchObject({ equity: "50200.00" });
    time.to(59);
    expect((await s.send()).status).toBe(429);
  });

  test("a sign of life keeps the account connected without making its figures newer", async () => {
    const s = await connected();
    const time = clock();
    const start = new Date().toISOString();
    await s.send({ history: history() });
    for (const at of [5, 10, 15, 20, 25]) {
      time.to(at);
      expect(await s.beat()).toMatchObject({ status: 200, body: { ok: true, interval: 1800, nextIn: (30 - at) * 60 } });
    }
    expect((await s.record()).connection!.sync).toMatchObject({ state: "connected", stale: false, lastSuccessAt: start, intervalMs: 30 * MINUTE, nextSyncAt: new Date(Date.parse(start) + 30 * MINUTE).toISOString() });
    time.to(36);
    expect((await s.record()).connection!.sync).toMatchObject({ state: "connected", stale: false });
    // Connected, and yet no new records: the two are told apart.
    for (const at of [37, 41]) {
      time.to(at);
      await s.beat();
    }
    expect((await s.record()).connection!.sync).toMatchObject({ state: "connected", stale: true, current: false });
    time.to(54);
    expect((await s.record()).connection!.sync).toMatchObject({ state: "offline", stale: true });
    expect(await n("SELECT count(*)::int n FROM app.account_snapshots WHERE account_id = $1", s.account)).toBe(1);
    expect(await n("SELECT count(*)::int n FROM app.sync_runs r JOIN app.account_connections c ON c.id = r.connection_id WHERE c.account_id = $1", s.account)).toBe(1);
  });

  test("an older or changed connector that keeps sending gets nothing in, on either address, and still counts as connected", async () => {
    const s = await connected();
    const time = clock();
    expect((await s.post("sync", { history: history() })).status).toBe(200);
    for (const over of [{}, { positions: null, orders: null }, { account: null, orders: null }, { account: null, positions: null }, { account: null, positions: null, orders: null, deals: pair(9) }]) {
      time.to(2);
      expect((await s.send(over)).status).toBe(429);
    }
    const live = await s.post("live");
    expect(live.status).toBe(429);
    expect(live.headers.get("retry-after")).toBe("600");
    const sync = await s.post("sync");
    expect([sync.status, sync.headers.get("retry-after")]).toEqual([429, "300"]);
    time.to(11);
    await s.send();
    expect((await s.record()).connection!.sync).toMatchObject({ state: "connected" });
    expect([await deals(s.account), await n("SELECT count(*)::int n FROM app.live_pictures WHERE account_id = $1", s.account)]).toEqual([0, 0]);
  });

  test("asking for a synchronization, or connecting the account again, does not shorten the interval", async () => {
    const s = await connected();
    const time = clock();
    await s.send({ deals: pair(1), history: history() });
    time.to(5);
    await connector.requestSync(s.owner, s.account);
    expect((await s.beat()).body).toMatchObject({ syncRequested: true, nextIn: 1500 });
    expect((await s.send({ history: history() })).status).toBe(429);
    // A new authorization imports the history once; from then on the account's own turn counts again.
    const again = await connected(s.owner, s.login, s.account);
    expect((await again.send({ deals: pair(1), history: history() })).status).toBe(200);
    time.to(6);
    expect((await again.send({ history: history() })).status).toBe(429);
    expect([await deals(s.account), await trades(s.account)]).toEqual([2, 1]);
    expect((await s.send()).status).toBe(401);
  });

  test("a long history comes in pages, in one turn; an unfinished one brings no newer figures and is limited", async () => {
    const s = await connected();
    const time = clock();
    expect((await s.send()).status).toBe(429); // before the history nothing else is taken
    time.to(1);
    for (const i of [1, 2, 3]) {
      expect(await s.send({ account: figures("1.00"), deals: pair(i), history: history(false) })).toMatchObject({ status: 200, body: { nextIn: 0, backfillDone: false } });
    }
    expect((await s.record()).snapshot).toBeUndefined();
    expect((await s.record()).connection!.sync).toMatchObject({ state: "synchronizing", lastSuccessAt: null });
    expect((await s.send({ history: history(false) })).status).toBe(429); // a page without deals is no page
    time.to(2);
    expect((await s.send({ deals: pair(4), history: history() })).body).toMatchObject({ backfillDone: true, nextIn: 1800 });
    expect([await deals(s.account), await trades(s.account)]).toEqual([8, 4]);

    // After an outage: the same, and a connector that never finishes is stopped.
    time.to(40);
    expect((await s.send({ deals: pair(5), history: history(false) })).status).toBe(200);
    expect((await s.record()).connection!.sync).toMatchObject({ lastSuccessAt: expect.stringMatching(/./), stale: false });
    await admin.query(`INSERT INTO app.sync_runs (workspace_id, connection_id, started_at, status) SELECT workspace_id, id, $2::timestamptz, 'succeeded' FROM app.account_connections, generate_series(1, 200) WHERE account_id = $1`, [s.account, new Date().toISOString()]);
    expect((await s.send({ deals: pair(6), history: history(false) })).status).toBe(429);
  });

  test("two messages at the same moment are one turn, and accounts and users have turns of their own", async () => {
    const s = await connected();
    const other = await connected(s.owner);
    const stranger = await connected();
    const time = clock();
    for (const x of [s, other, stranger]) await x.send({ history: history() });
    time.to(30);
    const answers = await Promise.all([s.send({ deals: pair(1), history: history() }), s.send({ deals: pair(1), history: history() })]);
    expect(answers.map((a) => a.status).filter((x) => x === 200)).toHaveLength(1);
    expect([await deals(s.account), await trades(s.account)]).toEqual([2, 1]);
    expect((await other.send({ deals: pair(2), history: history() })).status).toBe(200);
    expect((await stranger.send({ history: history() })).status).toBe(200);
    expect((await trading.listTrading(stranger.owner)).trades).toHaveLength(0);
    expect((await trading.listTrading(s.owner)).trades).toHaveLength(2);
  });

  test("the same trades arrive once and exactly as with the adaptive synchronization", async () => {
    const run = async (seconds: string) => {
      vi.stubEnv("TRADEAXIS_SYNC_SECONDS", seconds);
      const s = await connected();
      const time = clock();
      await s.send({ deals: [...pair(1, "123.45"), pair(2)[0]], history: history() });
      time.to(30);
      await s.send({ deals: [...pair(1, "123.45"), ...pair(2, "-77.10"), ...pair(3, "0.05")], history: history() });
      const all = (await trading.listTrading(s.owner)).trades;
      vi.useRealTimers();
      return all.map((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !/id$|account/i.test(k)))).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    };
    const adaptive = await run("0");
    const scheduled = await run("");
    expect(scheduled).toHaveLength(3);
    expect(scheduled).toEqual(adaptive);
  });
});
