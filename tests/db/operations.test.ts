import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, test, vi } from "vitest";
import { as, insert, seedWorkspace } from "./seed";

/*
 * P2K.8: background jobs, monitoring, expiry and snapshot summaries. Synthetic records in the disposable database. Backups and the removal of
 * stored objects are rehearsed by tests/ops/rehearsal.mjs.
 */
const session = vi.hoisted(() => ({ viewer: null as { sub: string } | null }));
vi.mock("@/server/session", () => ({ currentViewer: async () => session.viewer, requireUser: async () => session.viewer }));

const SECRET = "synthetic-scheduler-secret-0123456789";
const admin = new Client(inject("adminUrl"));
const app = new Client(inject("appUrl"));
let jobs: typeof import("@/server/ops/jobs");
let metrics: typeof import("@/server/ops/metrics");
let store: typeof import("@/server/db").opsStore;
let loadWorkspaceRecords: typeof import("@/server/dal/analytics").loadWorkspaceRecords;
let run: (request: never) => Promise<Response>;
let status: (request: never) => Promise<Response>;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("TRADEAXIS_OWNER_ID", randomUUID());
  vi.stubEnv("DATABASE_URL", inject("appUrl"));
  vi.stubEnv("NEXT_PUBLIC_APP_MODE", "personal");
  vi.stubEnv("CRON_SECRET", SECRET);
  jobs = await import("@/server/ops/jobs");
  metrics = await import("@/server/ops/metrics");
  store = (await import("@/server/db")).opsStore;
  ({ loadWorkspaceRecords } = await import("@/server/dal/analytics"));
  run = (await import("@/app/api/ops/run/route")).GET as never;
  status = (await import("@/app/api/ops/status/route")).GET as never;
  await Promise.all([admin.connect(), app.connect()]);
  await admin.query("SET timezone = 'UTC'");
});
afterAll(() => Promise.all([admin.end(), app.end()]));
beforeEach(async () => {
  await admin.query("UPDATE app.ops_jobs SET enabled = false, run_id = NULL, lease_until = NULL, attempts = 0, next_at = now(), last_success_at = NULL");
  await admin.query("DELETE FROM app.ops_alerts");
  await admin.query("UPDATE app.ops_settings SET snapshot_deletion = false, monthly_budget_usd = NULL, billed_usd = NULL, billed_month = NULL");
});
const job = async (name: string) => (await admin.query("SELECT *, extract(epoch FROM next_at - now())::float AS wait FROM app.ops_jobs WHERE job = $1", [name])).rows[0];
const request = (query: string, authorization?: string) => ({
  headers: new Headers({ ...(authorization && { authorization }) }), nextUrl: new URL(`http://localhost:3000/api/ops/run${query}`),
}) as never;

describe("background jobs", () => {
  test("every schedule starts disabled, and a schedule that is off or not due does nothing", async () => {
    expect((await admin.query("SELECT DISTINCT enabled FROM app.ops_jobs")).rows).toEqual([{ enabled: false }]);
    expect((await store.begin("monitor", "schedule", false)).outcome).toBe("disabled");
    await admin.query("UPDATE app.ops_jobs SET enabled = true, next_at = now() + interval '1 hour' WHERE job = 'monitor'");
    expect((await store.begin("monitor", "schedule", false)).outcome).toBe("waiting");
    expect((await store.begin("nothing", "manual", false)).outcome).toBe("unknown");
  });

  test("F: of twenty servers asking at once one starts the job", async () => {
    const answers = await Promise.all(Array.from({ length: 20 }, () => store.begin("expire", "manual", false)));
    const started = answers.filter((a) => a.outcome === "started");
    expect(started).toHaveLength(1);
    expect(answers.filter((a) => a.outcome === "busy")).toHaveLength(19);
    expect(await store.end(started[0].run, true, { files: 0 }, null)).toBe(true);
    // A result reported twice counts once.
    expect(await store.end(started[0].run, true, {}, null)).toBe(false);
  });

  test("T: failures are tried again later and later, then give up with an alert; success closes it", async () => {
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) {
      const { run: id } = await store.begin("rollup", "manual", false);
      expect(await store.end(id, false, {}, "57014")).toBe(true);
      waits.push((await job("rollup")).wait);
    }
    for (const [i, base] of [60, 120, 240].entries()) {
      expect(waits[i]).toBeGreaterThan(base - 5);
      expect(waits[i]).toBeLessThanOrEqual(base * 1.5);
    }
    expect(waits[3]).toBeGreaterThan(3_500);
    const open = async () => (await admin.query("SELECT subject, severity, details FROM app.ops_alerts WHERE kind = 'job_failed' AND resolved_at IS NULL")).rows;
    expect(await open()).toEqual([{ subject: "rollup", severity: "critical", details: { attempts: 4, code: "57014" } }]);
    expect((await jobs.runJob("rollup", "manual", false)).outcome).toBe("succeeded");
    expect(await open()).toEqual([]);
    expect((await job("rollup")).attempts).toBe(0);
  });

  test("T: a server that stopped loses the job after its time, and its late answer changes nothing", async () => {
    const first = await store.begin("expire", "manual", false);
    await admin.query("UPDATE app.ops_jobs SET lease_until = now() - interval '1 second' WHERE job = 'expire'");
    const second = await store.begin("expire", "manual", false);
    expect(second.outcome).toBe("started");
    expect(await store.end(first.run, true, { files: 99 }, null)).toBe(false);
    expect((await admin.query("SELECT status, error_code, result FROM app.ops_runs WHERE id = $1", [first.run])).rows).toEqual([{ status: "abandoned", error_code: "timeout", result: {} }]);
    expect((await admin.query("SELECT attempt FROM app.ops_runs WHERE id = $1", [second.run])).rows[0].attempt).toBe(2);
    await store.end(second.run, true, {}, null);
  });

  test("a job that fails inside is recorded with a code only", async () => {
    await admin.query("ALTER FUNCTION app.ops_expire(integer, boolean) RENAME TO ops_expire_away");
    try {
      expect(await jobs.runJob("expire", "manual", false)).toMatchObject({ outcome: "failed", code: "42883" });
    } finally {
      await admin.query("ALTER FUNCTION app.ops_expire_away(integer, boolean) RENAME TO ops_expire");
    }
  });

  test("the scheduler needs its secret, and without a setting the address does not exist", async () => {
    expect((await run(request("?job=monitor&manual=1"))).status).toBe(401);
    expect((await run(request("?job=monitor&manual=1", `Bearer ${SECRET}x`))).status).toBe(401);
    expect((await run(request("?job=backup&manual=1", `Bearer ${SECRET}`))).status).toBe(404);
    expect((await run(request("?manual=1", `Bearer ${SECRET}`))).status).toBe(422);
    const all = await (await run(request("", `Bearer ${SECRET}`))).json();
    expect(all.jobs.map((j: { outcome: string }) => j.outcome)).toEqual(["disabled", "disabled", "disabled", "disabled"]);
    expect((await (await run(request("?job=expire&manual=1&dry=1", `Bearer ${SECRET}`))).json()).jobs[0]).toMatchObject({ outcome: "succeeded" });
    expect((await job("expire")).last_success_at).toBeNull();
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await run(request("", "Bearer wrong"))).status;
    expect(last).toBe(429);
    vi.stubEnv("CRON_SECRET", "short");
    expect((await run(request("", "Bearer short"))).status).toBe(404);
    vi.stubEnv("CRON_SECRET", SECRET);
  });
});

// Each monitor run asks for the size of the database files, which takes a second on a busy Windows PC.
describe("monitoring", { timeout: 20_000 }, () => {
  test("O: only an operator reads the report; the app role reaches no table behind it", async () => {
    const [a, b] = [await seedWorkspace(admin, "OPS-A"), await seedWorkspace(admin, "OPS-B")];
    session.viewer = null;
    const ask = (query = "") => status({ nextUrl: new URL(`http://localhost:3000/api/ops/status${query}`) } as never);
    expect((await ask()).status).toBe(404);
    session.viewer = { sub: a.user };
    expect((await ask()).status).toBe(404);
    await admin.query("INSERT INTO app.ops_operators (user_id) VALUES ($1)", [a.user]);
    await jobs.runJob("monitor", "manual", false);
    const answer = await ask("?hours=1");
    expect(answer.status).toBe(200);
    const report = await answer.json();
    expect(report.jobs).toHaveLength(6);
    expect(report.costs.find((f: { name: string }) => f.name === "Database size").origin).toBe("measured");
    // Q: no id of anybody, no address, no figure of an account.
    // Without the times: their microseconds may contain the digits of a login.
    const text = JSON.stringify(report).replace(/\d{4}-\d\d-\d\dT[\d:.]+/g, "time");
    for (const word of [a.user, a.workspace, b.workspace, a.account, "Test-Server", "1001", "100000.10"]) expect(text).not.toContain(word);
    session.viewer = { sub: b.user };
    expect((await ask()).status).toBe(404);
    expect((await ask("?hours=9999")).status).toBe(422);
    for (const table of ["ops_jobs", "ops_runs", "ops_metrics", "ops_alerts", "ops_settings", "ops_operators"]) {
      await expect(as(app, a.user, () => app.query(`SELECT 1 FROM app.${table}`)), table).rejects.toMatchObject({ code: "42501" });
    }
    await expect(as(app, null, () => app.query("SELECT app.ops_report(24)"))).rejects.toMatchObject({ code: "42501" });
    await expect(as(app, a.user, () => app.query("SELECT app.ops_rollup_account($1, $2, 'day', 'UTC', now(), now())", [a.workspace, a.account]))).rejects.toMatchObject({ code: "42501" });
  });

  test("Q: counts of several servers add up, and nothing but a plain name can be one", async () => {
    await admin.query("DELETE FROM app.ops_metrics");
    await Promise.all(Array.from({ length: 10 }, () => store.count([{ m: "api.files.ok", n: 3, t: 30, p: 12 }, { m: "limit.files", n: 1, t: 0, p: 0 }])));
    expect((await admin.query("SELECT metric, sum(n)::int AS n, sum(total)::int AS total, max(peak)::int AS peak FROM app.ops_metrics GROUP BY 1 ORDER BY 1")).rows)
      .toEqual([{ metric: "api.files.ok", n: 30, total: 300, peak: 12 }, { metric: "limit.files", n: 10, total: 0, peak: 0 }]);
    for (const m of ["someone@example.com", "api.files.https://x", "x", "api.203.0.113.1/24"]) await expect(store.count([{ m, n: 1, t: 0, p: 0 }])).rejects.toThrow();
    const answer = metrics.measured("connector.sync", async () => new Response(null, { status: 401 }));
    await answer();
    const boom = metrics.measured("connector.sync", async () => Promise.reject(new Error("secret text")));
    await expect(boom()).rejects.toThrow("secret text");
    await metrics.flushCounts();
    const names = (await admin.query("SELECT metric FROM app.ops_metrics ORDER BY 1")).rows.map((r) => r.metric);
    expect(names).toEqual(expect.arrayContaining(["api.connector.sync.error", "api.connector.sync.refused", "denied.connector"]));
  });

  test("P: a budget opens one alert per level reached, repeats none, and prefers what was billed", async () => {
    const levels = async () => (await admin.query("SELECT subject, severity, details ->> 'basis' AS basis FROM app.ops_alerts WHERE kind = 'budget' AND resolved_at IS NULL ORDER BY length(subject), subject")).rows;
    const month = new Date().toISOString().slice(0, 7);
    await jobs.runJob("monitor", "manual", false);
    expect(await levels()).toEqual([]);
    // Without use the estimate is the two fixed fees, 45 USD.
    await admin.query("UPDATE app.ops_settings SET monthly_budget_usd = 60");
    expect((await jobs.runJob("monitor", "manual", false)).result).toMatchObject({ new: 2 });
    expect((await jobs.runJob("monitor", "manual", false)).result).toMatchObject({ new: 0 });
    expect(await levels()).toEqual([{ subject: `${month}:50`, severity: "info", basis: "estimated" }, { subject: `${month}:75`, severity: "warning", basis: "estimated" }]);
    await admin.query("UPDATE app.ops_settings SET billed_usd = 61, billed_month = date_trunc('month', now())");
    await jobs.runJob("monitor", "manual", false);
    expect((await levels()).map((l) => [l.subject.slice(8), l.basis])).toEqual([["50", "billed"], ["75", "billed"], ["90", "billed"], ["100", "billed"]]);
    await admin.query("UPDATE app.ops_settings SET monthly_budget_usd = 1000");
    await jobs.runJob("monitor", "manual", false);
    expect(await levels()).toEqual([]);
  });

  test("an overdue backup and refused connectors open alerts", async () => {
    await admin.query("UPDATE app.ops_jobs SET enabled = true, last_success_at = now() - interval '3 days', next_at = now() - interval '2 days' WHERE job = 'backup'");
    await store.count([{ m: "denied.connector", n: 150, t: 0, p: 0 }, { m: "auth.sign_in", n: 600, t: 0, p: 0 }]);
    await jobs.runJob("monitor", "manual", false);
    const { rows } = await admin.query("SELECT kind, subject, severity FROM app.ops_alerts WHERE resolved_at IS NULL ORDER BY kind");
    expect(rows).toEqual(expect.arrayContaining([
      { kind: "auth_failures", subject: "all", severity: "critical" }, { kind: "job_late", subject: "backup", severity: "critical" }, { kind: "revoked_connector", subject: "all", severity: "warning" },
    ]));
  });
});

describe("expiry", () => {
  test("G, I: reservations nobody finished expire in every workspace and free their places; everything in use stays", async () => {
    const people = [await seedWorkspace(admin, "EXP-A"), await seedWorkspace(admin, "EXP-B")];
    const old: string[] = [];
    for (const s of people) {
      // The seed's files are reservations made just now. One of them is two hours old, with its place in the journal.
      const { rows } = await admin.query("SELECT f.id FROM app.files f JOIN app.journal_images i ON i.file_id = f.id WHERE f.workspace_id = $1", [s.workspace]);
      await admin.query("UPDATE app.files SET created_at = now() - interval '2 hours' WHERE id = $1", [rows[0].id]);
      old.push(rows[0].id);
      await insert(admin, "connector_devices", { workspace_id: s.workspace, status: "pairing", pairing_code_hash: randomUUID().replaceAll("-", "").repeat(2), pairing_expires_at: "2026-12-01T00:00:00Z" });
    }
    const files = async () => (await admin.query("SELECT id, status FROM app.files WHERE workspace_id = ANY ($1) ORDER BY id", [people.map((s) => s.workspace)])).rows;
    const before = await files();
    expect(await store.expire(200, true, 60)).toMatchObject({ files: 2, pairings: 2 });
    expect(await files()).toEqual(before);
    const [one, two] = await Promise.all([store.expire(200, false, 60), store.expire(200, false, 60)]);
    expect(Number(one.files) + Number(two.files)).toBe(2);
    expect(await files()).toEqual(before.map((f) => (old.includes(f.id) ? { ...f, status: "expired" } : f)));
    expect((await admin.query("SELECT count(*)::int AS n FROM app.journal_images WHERE file_id = ANY ($1)", [old])).rows[0].n).toBe(0);
    expect((await admin.query("SELECT workspace_id, entity_id, changes FROM app.audit_events WHERE action = 'file.expired' ORDER BY array_position($1::uuid[], entity_id)", [old])).rows)
      .toEqual(people.map((s, i) => ({ workspace_id: s.workspace, entity_id: old[i], changes: { reason: "abandoned" } })));
    expect(await store.expire(200, false, 60)).toMatchObject({ files: 0, pairings: 0 });
  });
});

// ---- Snapshots

interface Raw { at: number; balance: number; equity: number | null; floating: number }
const cents = (v: string | null) => (v === null ? null : Math.round(Number(v) * 100));
/** The figures a summary must hold, worked out from the details in the test's own way. */
function summary(raw: Raw[]) {
  const eq = raw.filter((r) => r.equity !== null) as (Raw & { equity: number })[];
  let high = -Infinity;
  let fall = 0;
  let drop = 0;
  for (const r of eq) {
    high = Math.max(high, r.equity);
    fall = Math.max(fall, high - r.equity);
    drop = Math.max(drop, (high - r.equity) / high);
  }
  return {
    n: raw.length, first: raw[0].at, last: raw.at(-1)!.at, balances: [raw[0].balance, raw.at(-1)!.balance, Math.min(...raw.map((r) => r.balance)), Math.max(...raw.map((r) => r.balance))],
    equities: [eq[0].equity, eq.at(-1)!.equity, Math.min(...eq.map((r) => r.equity)), Math.max(...eq.map((r) => r.equity))],
    minAt: eq.find((r) => r.equity === Math.min(...eq.map((x) => x.equity)))!.at, maxAt: eq.find((r) => r.equity === Math.max(...eq.map((x) => x.equity)))!.at,
    floating: [Math.min(...raw.map((r) => r.floating)), Math.max(...raw.map((r) => r.floating))], fall, drop: drop.toFixed(12),
  };
}
const details = async (account: string): Promise<Raw[]> =>
  (await admin.query("SELECT observed_at, balance, equity, floating_pl FROM app.account_snapshots WHERE account_id = $1 AND source = 'sync' ORDER BY observed_at", [account])).rows
    .map((r) => ({ at: r.observed_at.getTime(), balance: cents(r.balance)!, equity: cents(r.equity), floating: cents(r.floating_pl)! }));
const rollups = async (account: string, grain: string) => (await admin.query("SELECT * FROM app.snapshot_rollups WHERE account_id = $1 AND grain = $2 AND starts_at > '2001-01-01' ORDER BY starts_at", [account, grain])).rows;
type Rollup = Awaited<ReturnType<typeof rollups>>[number];
const held = (r: Rollup) => ({
  n: r.snapshots, first: r.first_at.getTime(), last: r.last_at.getTime(), balances: [r.balance_first, r.balance_last, r.balance_min, r.balance_max].map(cents),
  equities: [r.equity_first, r.equity_last, r.equity_min, r.equity_max].map(cents), minAt: r.equity_min_at.getTime(), maxAt: r.equity_max_at.getTime(),
  floating: [r.floating_min, r.floating_max].map(cents), fall: cents(r.fall_from)! - cents(r.fall_to)!, drop: ((cents(r.drop_from)! - cents(r.drop_to)!) / cents(r.drop_from)!).toFixed(12),
});
/** The largest fall of a whole history from its summaries alone: inside one of them, or from the high of an earlier one to the low of a later one. */
function fallOf(parts: Rollup[]) {
  let high = -Infinity;
  let fall = 0;
  let drop = 0;
  for (const p of parts) {
    const low = cents(p.equity_min)!;
    fall = Math.max(fall, cents(p.fall_from)! - cents(p.fall_to)!, high - low);
    drop = Math.max(drop, (cents(p.drop_from)! - cents(p.drop_to)!) / cents(p.drop_from)!, high > 0 ? (high - low) / high : 0);
    high = Math.max(high, cents(p.equity_max)!);
  }
  return { fall, drop: drop.toFixed(12) };
}

describe("snapshot summaries and retention", () => {
  const seeded = async (tag: string, days: number, minutes: number) => {
    const s = await seedWorkspace(admin, tag);
    // Not a test workspace: read through the app like a user's.
    await admin.query("UPDATE app.workspaces SET is_test = false WHERE id = $1", [s.workspace]);
    await admin.query("SELECT setseed(0.42)");
    await admin.query(`INSERT INTO app.account_snapshots (workspace_id, account_id, observed_at, balance, equity, floating_pl, margin, margin_level, credit, source)
      SELECT $1, $2, at, b, CASE WHEN n % 97 = 5 THEN NULL ELSE b + f END, f, 100, 900 - n % 50, 0, 'sync' FROM (
        SELECT n, now() - make_interval(mins => n * $4) AS at, 100000 + round((sum(random() - 0.5) OVER (ORDER BY n DESC / 40) * 30)::numeric, 2) AS b, round(((random() - 0.5) * 900)::numeric, 2) AS f
        FROM generate_series(0, $3::int * 1440 / $4) n) x`.replace("ORDER BY n DESC / 40", "ORDER BY n DESC"), [s.workspace, s.account, days, minutes]);
    return s;
  };

  test("M: summaries hold the exact extremes, times and largest falls, also across a change of the clock and half-hour zones", async () => {
    for (const [tag, zone, days, minutes] of [["ROLL-MNL", "Asia/Manila", 12, 5], ["ROLL-KOL", "Asia/Kolkata", 12, 5], ["ROLL-BER", "Europe/Berlin", 100, 47]] as const) {
      const s = await seeded(tag, days, minutes);
      const raw = await details(s.account);
      // Every workspace reports in Manila today; the summaries are ready for other zones.
      const make = async () => {
        if (zone === "Asia/Manila") return void (await store.rollup(1000, 60));
        await admin.query("SELECT app.ops_rollup_account($1, $2, 'hour', 'UTC', '-infinity', date_trunc('hour', now(), 'UTC'))", [s.workspace, s.account]);
        await admin.query("SELECT app.ops_rollup_account($1, $2, 'day', $3, '-infinity', date_trunc('day', now(), $3))", [s.workspace, s.account, zone]);
      };
      await make();
      for (const grain of ["hour", "day"]) {
        const parts = await rollups(s.account, grain);
        expect(parts.length).toBeGreaterThan(days - 2);
        const covered: Raw[] = [];
        for (const p of parts) {
          const inside = raw.filter((r) => r.at >= p.starts_at.getTime() && r.at < p.ends_at.getTime());
          covered.push(...inside);
          if (inside.some((r) => r.equity !== null)) expect(held(p)).toEqual(summary(inside));
          else expect(p).toMatchObject({ snapshots: inside.length, equity_first: null, fall_from: null });
        }
        // Every finished period is there, none twice.
        expect(covered).toEqual(raw.filter((r) => r.at < parts.at(-1)!.ends_at.getTime()));
        const whole = summary(covered);
        expect(fallOf(parts.filter((p) => p.equity_first !== null))).toEqual({ fall: whole.fall, drop: whole.drop });
      }
      if (zone === "Europe/Berlin") {
        const hours = new Set((await rollups(s.account, "day")).map((d) => (d.ends_at.getTime() - d.starts_at.getTime()) / 3.6e6));
        expect([...hours].every((h) => [23, 24, 25].includes(h))).toBe(true);
      }
      const before = await rollups(s.account, "day");
      await make();
      expect(await rollups(s.account, "day")).toEqual(before);
    }
  }, 60_000);

  test("L, N, S: with deletion approved, every record the analytics read stays identical and the summaries keep the whole history", async () => {
    const s = await seeded("KEEP-A", 100, 60);
    const viewer = { sub: s.user };
    // Everything the pages, reports and calculations are made from, in one read.
    const before = JSON.stringify(await loadWorkspaceRecords(viewer));
    const raw = await details(s.account);
    const count = async (table: string) => (await admin.query(`SELECT count(*)::int AS n, md5(string_agg(t::text, '' ORDER BY t::text)) AS h FROM app.${table} t WHERE workspace_id = $1`, [s.workspace])).rows[0];
    const kept = ["trades", "trade_deals", "journal_entries", "journal_images", "ledger_entries", "payout_settlements", "files", "strategies", "strategy_images", "certificates", "accounts"];
    const records = await Promise.all(kept.map(count));

    // Not approved: refused by the database, only counted by the job.
    await store.rollup(1000, 60);
    await expect(store.prune(100, false, 60)).rejects.toThrow();
    const counted = await jobs.runJob("retention", "manual", false);
    expect(counted.result).toMatchObject({ approved: false });
    expect(await details(s.account)).toEqual(raw);

    await admin.query("UPDATE app.ops_settings SET snapshot_deletion = true");
    const done = await jobs.runJob("retention", "manual", false);
    expect(done).toMatchObject({ outcome: "succeeded", result: { approved: true, blocked: 0 } });
    const left = await details(s.account);
    expect(left.length).toBeLessThan(8 * 24 + 26);
    expect(left).toEqual(raw.slice(-left.length));
    expect(JSON.stringify(await loadWorkspaceRecords(viewer))).toBe(before);
    expect(await Promise.all(kept.map(count))).toEqual(records);
    expect((await admin.query("SELECT count(*)::int AS n FROM app.account_snapshots WHERE account_id = $1 AND source = 'manual'", [s.account])).rows[0].n).toBe(1);

    const days = await rollups(s.account, "day");
    const inside = raw.filter((r) => r.at < days.at(-1)!.ends_at.getTime());
    expect(days.reduce((n, d) => n + d.snapshots, 0)).toBe(inside.length);
    const whole = summary(inside);
    expect(fallOf(days)).toEqual({ fall: whole.fall, drop: whole.drop });
    const hours = await rollups(s.account, "hour");
    expect(Date.now() - hours[0].starts_at.getTime()).toBeLessThan(91 * 86_400_000);
    // Again, and after the details are gone: a summary is never replaced by a poorer one.
    await jobs.runJob("rollup", "manual", false);
    expect((await jobs.runJob("retention", "manual", false)).result).toMatchObject({ days: 0, snapshots: 0 });
    expect(await rollups(s.account, "day")).toEqual(days);
  }, 60_000);

  test("details without a complete summary, and the newest day of a silent account, are never deleted", async () => {
    const s = await seeded("KEEP-B", 20, 120);
    await admin.query("DELETE FROM app.account_snapshots WHERE account_id = $1 AND source = 'sync' AND observed_at > now() - interval '9 days'", [s.account]);
    await admin.query("UPDATE app.ops_settings SET snapshot_deletion = true");
    const raw = await details(s.account);
    await store.prune(5000, false, 60);
    const left = await details(s.account);
    expect(left.length).toBeGreaterThan(0);
    const day = (at: number) => new Date(at + 8 * 3.6e6).toISOString().slice(0, 10);
    expect(new Set(left.map((r) => day(r.at)))).toEqual(new Set([day(raw.at(-1)!.at)]));
  });

  test("I: a user reads only the summaries of their own workspace, changes none, and they leave with the account", async () => {
    const [a, b] = [await seeded("SEE-A", 2, 60), await seeded("SEE-B", 2, 60)];
    await store.rollup(1000, 60);
    const seen = (user: string | null) => as(app, user, async () => (await app.query("SELECT DISTINCT workspace_id FROM app.snapshot_rollups")).rows);
    expect(await seen(a.user)).toEqual([{ workspace_id: a.workspace }]);
    expect(await seen(b.user)).toEqual([{ workspace_id: b.workspace }]);
    expect(await seen(null)).toEqual([]);
    for (const sql of ["DELETE FROM app.snapshot_rollups", "UPDATE app.snapshot_rollups SET snapshots = 1"]) await expect(as(app, a.user, () => app.query(sql))).rejects.toMatchObject({ code: "42501" });
    const c = await seeded("SEE-C", 2, 60);
    await store.rollup(1000, 60);
    expect((await rollups(c.account, "hour")).length).toBeGreaterThan(0);
    for (const table of ["connector_devices", "trade_captures", "goals", "payout_settlements", "import_rows", "ledger_entries", "certificates"]) await admin.query(`DELETE FROM app.${table} WHERE workspace_id = $1`, [c.workspace]);
    await as(app, c.user, () => app.query("DELETE FROM app.accounts WHERE id = $1", [c.account]));
    expect(await rollups(c.account, "hour")).toEqual([]);
  });
});
