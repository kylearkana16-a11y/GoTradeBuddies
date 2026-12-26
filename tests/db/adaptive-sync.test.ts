import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { NextRequest } from "next/server";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, test, vi } from "vitest";
import { firmKey, parseAccountFields } from "@/lib/accounts/account-input";
import type { LiveEvent, LivePicture } from "@/lib/connector/live";
import { parseBatch, type SyncBatch } from "@/lib/connector/protocol";

/*
 * P2K.7-R: adaptive synchronization on the server. Whether a page is open reaches the connector from any process, unchanged data is not saved
 * again, the newest figures stay exact, and a start with many unknown devices neither queues without end nor loses an account.
 */

const admin = new Client(inject("adminUrl"));
const app = new Client(inject("appUrl"));
let connector: typeof import("@/server/dal/connector");
let liveRoute: typeof import("@/app/api/connector/v1/live/route").POST;
let accounts: typeof import("@/server/dal/accounts");
let hub: typeof import("@/server/live-hub");
let shared: typeof import("@/server/live-shared");
let db: typeof import("@/server/db");
let sha256: (s: string) => string;
let openWorkspace: typeof import("@/server/dal/workspace").openWorkspace;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_MODE", "personal");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("TRADEAXIS_OWNER_ID", randomUUID());
  vi.stubEnv("DATABASE_URL", inject("appUrl"));
  connector = await import("@/server/dal/connector");
  ({ POST: liveRoute } = await import("@/app/api/connector/v1/live/route"));
  accounts = await import("@/server/dal/accounts");
  hub = await import("@/server/live-hub");
  shared = await import("@/server/live-shared");
  db = await import("@/server/db");
  ({ sha256 } = await import("@/server/connector-auth"));
  ({ openWorkspace } = await import("@/server/dal/workspace"));
  await Promise.all([admin.connect(), app.connect()]);
});
afterAll(() => Promise.all([admin.end(), app.end()]));

type Viewer = { sub: string; sessionId?: string };
interface Memory { tradeAxisLive?: unknown; tradeAxisLiveShared?: ReturnType<typeof shared.newState> }
const memory = globalThis as Memory;
/** One server process: `run` swaps its memory in. Its own timer stays off, so every question is asked by the test. */
function server() {
  let own: Memory = { tradeAxisLive: undefined, tradeAxisLiveShared: shared.newState() };
  const run = async <T>(work: () => T | Promise<T>): Promise<T> => {
    const { tradeAxisLive, tradeAxisLiveShared } = memory;
    Object.assign(memory, own);
    try {
      return await work();
    } finally {
      clearTimeout(memory.tradeAxisLiveShared?.timer);
      own = { tradeAxisLive: memory.tradeAxisLive, tradeAxisLiveShared: memory.tradeAxisLiveShared };
      Object.assign(memory, { tradeAxisLive, tradeAxisLiveShared });
    }
  };
  return {
    run,
    poll: () => run(() => shared.poll()),
    /** An open page of this process, as /api/live opens it. */
    page: (workspace: string, viewer: Viewer) => run(async () => {
      const seen: LiveEvent[] = [];
      const state = { ended: false };
      const leave = await shared.openPage(workspace, viewer, () => (state.ended = true));
      const followed = hub.follow(workspace, (e) => seen.push(e))!;
      return {
        seen, state, leave: () => run(leave), start: followed.start as Extract<LiveEvent, { type: "start" }>,
        pictures: () => seen.filter((e) => e.type === "live").map((e) => (e as { account: LivePicture }).account),
        close: () => run(async () => { followed.stop(); leave(); await vi.waitFor(async () => expect(await watchers(workspace, memory.tradeAxisLiveShared!.server)).toBe(0)); }),
      };
    }),
  };
}
const watchers = async (workspace: string, instance: string) =>
  (await admin.query("SELECT count(*)::int n FROM app.live_watchers WHERE workspace_id = $1 AND instance = $2", [workspace, instance])).rows[0].n as number;

const terminal = { build: 5000, connected: true, offsetMinutes: 0 };
const figures = { balance: "50000.00", equity: "50010.00", profit: "10.00", margin: "120.00", freeMargin: "49890.00", marginLevel: "41675.00", credit: "0.00" };
const position = (over: Record<string, unknown> = {}) => ({
  ticket: "31", symbol: "EURUSD", type: "buy", volume: "1.00", priceOpen: "1.10000", time: "2026.12.01 09:00:00", priceCurrent: "1.10010", sl: "1.09000", tp: "1.12000",
  profit: "10.00", swap: "0.00", ...over,
});
const profit = (value: string) => ({ account: { ...figures, profit: value }, positions: [position({ profit: value })] });

async function connected(viewer?: Viewer) {
  const owner = viewer ?? { sub: randomUUID() };
  const { workspace } = await openWorkspace(owner);
  const login = String(100_000 + Math.floor(Math.random() * 1e8));
  const parsed = parseAccountFields({
    type: "Personal Live", provider: "Synthetic Broker", label: `Shared ${login}`, login, server: "Synthetic-Demo", status: "Active", size: "", openedOn: "2026-11-01", openingBalance: "",
  }, "2026-12-23");
  if ("error" in parsed) throw new Error(parsed.error);
  const { account } = await accounts.createAccount(owner, parsed.value, firmKey(parsed.value.providerName));
  const identity = { login, server: "Synthetic-Demo", company: "Synthetic Broker Ltd", currency: "USD", tradeMode: "demo", marginMode: "hedging" } as const;
  const { code, deviceId } = await connector.createPairing(owner);
  const answer = await connector.pairConnector({ v: 1, code, identity, terminal });
  const hash = sha256((answer.body as { token: string }).token);
  await connector.approveDevice(owner, deviceId, "UTC");
  let seq = 0;
  let clock = Date.now();
  const batch = (over: Record<string, unknown> = {}) => {
    const value = parseBatch({ v: 1, batchId: randomUUID(), seq: ++seq, sentAt: new Date(++clock).toISOString(), identity, terminal, account: figures, positions: [position()], orders: [], deals: [], ...over });
    if ("error" in value) throw new Error(value.error);
    return value as SyncBatch;
  };
  return { viewer: owner, workspace: workspace.id, account: account.id, deviceId, hash, batch, live: (over = {}) => connector.receiveLive(hash, batch(over)) };
}

const page = (path: string, token: string, body: object, packed = false) => new NextRequest(`http://localhost/api/connector/v1/${path}`, {
  method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(packed && { "content-encoding": "gzip" }) },
  body: packed ? new Uint8Array(gzipSync(JSON.stringify(body))) : JSON.stringify(body),
});
const count = async (sql: string, id: string) => (await admin.query(sql, [id])).rows[0].n as number;
const snapshots = (id: string) => count("SELECT count(*)::int n FROM app.account_snapshots WHERE account_id = $1", id);

describe("P2K.7-R adaptive synchronization", () => {
  test("a synchronization says whether a page is open, on this process or another one, and only for its own workspace", async () => {
    const s = await connected();
    const other = await connected();
    const [a, b] = [server(), server()];
    const sync = () => a.run(() => connector.ingestBatch(s.hash, s.batch()));
    expect((await sync()).body).toMatchObject({ ok: true, watched: false, gzip: true });
    const elsewhere = await b.page(s.workspace, s.viewer);
    expect((await sync()).body).toMatchObject({ watched: true });
    expect((await a.run(() => connector.ingestBatch(other.hash, other.batch()))).body).toMatchObject({ watched: false });
    await elsewhere.close();
    expect((await sync()).body).toMatchObject({ watched: false });
    // A process that died without closing its pages: its announcement expires by itself.
    await admin.query("INSERT INTO app.live_watchers VALUES ($1, $2, now() + interval '1 second')", [s.workspace, randomUUID()]);
    expect((await sync()).body).toMatchObject({ watched: true });
    await admin.query("UPDATE app.live_watchers SET expires_at = now() - interval '1 second' WHERE workspace_id = $1", [s.workspace]);
    expect((await sync()).body).toMatchObject({ watched: false });
  });

  test("moving prices become a snapshot every 5 minutes, a balance change at once, and the page always has the newest figures", async () => {
    const s = await connected();
    const send = (over: Record<string, unknown>) => connector.ingestBatch(s.hash, s.batch(over));
    await send(profit("1.00"));
    for (let i = 2; i <= 8; i++) await send({ account: { ...figures, profit: `${i}.00`, equity: `5000${i}.00` }, positions: [position({ profit: `${i}.00` })] });
    expect(await snapshots(s.account)).toBe(1);
    const read = async () => (await accounts.listAccountData(s.viewer)).accounts.find((x) => x.id === s.account)!.snapshot!;
    expect(await read()).toMatchObject({ balance: "50000.00", equity: "50008.00", floatingPl: "8.00", source: "sync" });
    await send({ account: { ...figures, balance: "50100.00" } });
    expect(await snapshots(s.account)).toBe(2);
    expect((await read()).balance).toBe("50100.00");
    await admin.query("UPDATE app.account_snapshots SET observed_at = observed_at - interval '301 seconds' WHERE account_id = $1", [s.account]);
    await send({ account: { ...figures, balance: "50100.00", profit: "3.00" } });
    expect(await snapshots(s.account)).toBe(3);
    // Unchanged: no new row, also after the 5 minutes.
    await admin.query("UPDATE app.account_snapshots SET observed_at = observed_at - interval '301 seconds' WHERE account_id = $1", [s.account]);
    await send({ account: { ...figures, balance: "50100.00", profit: "3.00" } });
    expect(await snapshots(s.account)).toBe(3);
  });

  test("the owner's Sync now travels with the next live message of any process and ends with the synchronization", async () => {
    const s = await connected();
    const [a, b] = [server(), server()];
    for (const x of [a, b]) expect((await x.run(() => s.live())).body).not.toHaveProperty("syncRequested");
    await a.run(() => connector.requestSync(s.viewer, s.account));
    const [one, two] = [await a.run(() => s.live(profit("2.00"))), await b.run(async () => { hub.trustedDevices().get(s.hash)!.put = undefined; return s.live(profit("3.00")); })];
    expect(one.body).toHaveProperty("syncRequested");
    expect((two.body as { syncRequested: string }).syncRequested).toBe((one.body as { syncRequested: string }).syncRequested);
    await a.run(() => connector.ingestBatch(s.hash, s.batch({ history: { from: "2026.12.01 00:00:00", to: "2026.12.02 00:00:00", complete: true } })));
    expect((await a.run(() => s.live(profit("4.00")))).body).not.toHaveProperty("syncRequested");
  });

  test("a device confirmed by its shared writes is not looked up again; without the store it is, and a revoked one stops at once", async () => {
    const s = await connected();
    const a = server();
    await a.run(() => s.live());
    const check = vi.spyOn(db.liveStore, "put");
    const age = (ms: number, proved = ms) => a.run(() => { const e = hub.trustedDevices().get(s.hash)!; Object.assign(e, { at: e.at - ms, proved: e.proved - proved, put: undefined }); return e.at; });
    const at = await age(4 * 60_000);
    expect((await a.run(() => s.live(profit("2.00")))).status).toBe(200);
    expect(await a.run(() => hub.trustedDevices().get(s.hash)!.at)).toBe(at);
    // The store does not answer and nothing confirmed the device for over a minute: asked properly, and refused once revoked.
    await admin.query("ALTER TABLE app.connector_devices DISABLE TRIGGER connector_devices_live_ended");
    try {
      await admin.query("UPDATE app.connector_devices SET status = 'revoked', token_hash = NULL, revoked_at = now() WHERE id = $1", [s.deviceId]);
      await age(61_000);
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      check.mockRejectedValueOnce(new Error("down"));
      expect((await a.run(() => s.live(profit("3.00")))).status).toBe(401);
      log.mockRestore();
    } finally {
      check.mockRestore();
      await admin.query("ALTER TABLE app.connector_devices ENABLE TRIGGER connector_devices_live_ended");
    }
  });

  test("60 unknown devices at once after a start: some are asked to come back, at different times, and every one gets through", async () => {
    const all: { s: Awaited<ReturnType<typeof connected>>; token: string; waits: number[] }[] = [];
    for (let i = 0; i < 60; i++) {
      const s = await connected();
      const token = `tax1_${randomUUID().replaceAll("-", "").padEnd(43, "x")}`;
      await admin.query("UPDATE app.connector_devices SET token_hash = $2 WHERE id = $1", [s.deviceId, sha256(token)]);
      all.push({ s, token, waits: [] as number[] });
    }
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const a = server();
    await a.run(async () => {
      let left = all;
      for (let round = 0; left.length && round < 20; round++) {
        const answers = await Promise.all(left.map(async (x, i) => {
          const { v, batchId, seq, sentAt, identity, terminal, account, positions, orders } = x.s.batch();
          const r = await liveRoute(page("live", x.token, { v, batchId, seq, sentAt, identity, terminal, account, positions, orders }, i % 2 === 0));
          if (r.status !== 200) {
            expect(r.status).toBe(503);
            x.waits.push(Number(r.headers.get("retry-after")));
          }
          return r.status;
        }));
        if (round === 0) expect(answers.filter((n) => n === 200).length).toBeGreaterThan(5);
        left = left.filter((_, i) => answers[i] !== 200);
      }
      expect(left).toHaveLength(0);
      expect(memory.tradeAxisLiveShared!.downUntil).toBe(0);
    });
    const waits = all.flatMap((x) => x.waits);
    expect(waits.length).toBeGreaterThan(0);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...waits)).toBeLessThanOrEqual(15);
    expect(new Set(waits).size).toBeGreaterThan(3);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    const { rows } = await admin.query("SELECT count(*)::int n FROM app.live_pictures WHERE account_id = ANY($1)", [all.map((x) => x.s.account)]);
    expect(rows[0].n).toBe(60);
  }, 60_000);

  test("one account whose messages keep failing leaves the places free for the others", async () => {
    const bad = await connected();
    const good = await connected();
    const refused = await Promise.all(Array.from({ length: 12 }, () => connector.ingestBatch(bad.hash, { error: "Synthetic refusal." })));
    expect(new Set(refused.map((r) => r.status))).toEqual(new Set([422]));
    expect((await connector.ingestBatch(good.hash, good.batch())).status).toBe(200);
  });
});
