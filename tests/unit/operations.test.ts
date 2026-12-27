import { describe, expect, test } from "vitest";
import { isMachinePath } from "@/lib/auth";
import { evaluate, type Sample } from "@/lib/ops/alerts";
import { budgetLevels, monthlyCosts, type Sums } from "@/lib/ops/costs";
import { schedulerSecret } from "@/server/env";
import { kept, placeOf } from "../../scripts/ops/retention.mjs";

const usage = { databaseBytes: 50e6, storageBytes: 1e6, activeUsers: 10, connectedAccounts: 5 };
const sample = (more: Partial<Sample>): Sample => ({
  at: "2026-12-16T00:00:00.000Z", now: {}, hour: {}, month: {}, jobs: [], settings: { monthly_budget_usd: null, billed_usd: null, billed_month: null, snapshot_deletion: false }, ...more,
});
const open = (s: Sample) => evaluate(s).filter((c) => c.severity).map((c) => `${c.kind} ${c.subject} ${c.severity}`);

describe("costs", () => {
  test("fixed fees without use, and the levels of a budget at their exact limits", () => {
    expect(monthlyCosts({}, usage, new Date("2026-12-16T00:00:00Z"))).toMatchObject({ soFar: 45, wholeMonth: 45 });
    expect(budgetLevels(49.99, 100)).toEqual([]);
    expect(budgetLevels(50, 100)).toEqual([50]);
    expect(budgetLevels(75, 100)).toEqual([50, 75]);
    expect(budgetLevels(89.99, 100)).toEqual([50, 75]);
    expect(budgetLevels(100, 100)).toEqual([50, 75, 90, 100]);
    expect(budgetLevels(50, null)).toEqual([]);
    expect(budgetLevels(Number.NaN, 100)).toEqual([]);
  });
  test("measured, estimated and billed figures are told apart", () => {
    const month: Sums = { "api.connector.live.ok": { n: 60e6, t: 0, p: 0 }, "api.connector.sync.ok": { n: 5e6, t: 0, p: 0 }, "limit.files": { n: 9e9, t: 0, p: 0 } };
    const { soFar, wholeMonth, figures } = monthlyCosts(month, usage, new Date("2026-12-16T12:00:00Z"));
    expect(figures.find((f) => f.name === "API requests this month")).toMatchObject({ value: 65e6, origin: "measured" });
    expect(figures.filter((f) => f.unit === "USD").every((f) => f.origin === "estimated")).toBe(true);
    expect(wholeMonth).toBeGreaterThan(soFar);
    expect(figures.find((f) => f.name === "Cost per active user")!.value).toBeCloseTo(wholeMonth / 10, 8);
    expect(monthlyCosts({}, { ...usage, activeUsers: 0 }, new Date()).figures.some((f) => f.name === "Cost per active user")).toBe(false);
  });
});

describe("alerts", () => {
  test("a quiet installation has none", () => expect(open(sample({}))).toEqual([]));
  test("errors need a number and a share; slow, refused and failing work is named", () => {
    const of = (ok: number, error: number) => sample({ hour: { "api.files.ok": { n: ok, t: 0, p: 0 }, "api.connector.sync.error": { n: error, t: 0, p: 0 } } });
    expect(open(of(10, 5))).toEqual([]);
    expect(open(of(1_000, 20))).toEqual([]);
    expect(open(of(300, 20))).toEqual(["api_errors all warning"]);
    expect(open(of(20, 20))).toEqual(["api_errors all critical"]);
    expect(open(sample({ hour: { "api.connector.sync.ok": { n: 60, t: 60 * 4_000, p: 0 }, "api.live.ok": { n: 60, t: 60 * 250_000, p: 0 } } }))).toEqual(["api_slow all warning"]);
    expect(open(sample({ hour: { "api.connector.pair.refused": { n: 30, t: 0, p: 0 }, "limit.connector.connect": { n: 20, t: 0, p: 0 } } }))).toEqual(["pairing_attempts all warning"]);
    expect(open(sample({ now: { "devices.failing": 3, "accounts.connected": 10, "storage.nearly_full": 1, "db.bytes": 7e9 } }))).toEqual(["storage_abuse all info", "sync_failures all warning", "database_size all warning"]);
  });
  test("last month's budget alerts close", () => {
    expect(evaluate(sample({ at: "2027-01-01T00:00:00Z" })).filter((c) => c.subject.startsWith("2026-12:")).map((c) => c.severity)).toEqual([null, null, null, null]);
  });
});

test("the scheduler's secret must be long; only its address and the health check pass without a session", () => {
  expect(schedulerSecret({})).toBeNull();
  expect(schedulerSecret({ CRON_SECRET: "x".repeat(31) })).toBeNull();
  expect(schedulerSecret({ CRON_SECRET: "x".repeat(32) })).toBe("x".repeat(32));
  expect(["/api/ops/run", "/api/health", "/api/connector/v1/sync"].every(isMachinePath)).toBe(true);
  expect(["/api/ops/status", "/api/ops/run/x", "/api/healthy", "/api/files/x", "/"].some(isMachinePath)).toBe(false);
});

test("backup retention keeps 7 days, 5 weeks and 12 months, and always the newest", () => {
  const names = Array.from({ length: 400 }, (_, i) => `tradeaxis-${new Date(Date.UTC(2026, 11, 27) - i * 86_400_000).toISOString().replace(/[-:]|\.\d+/g, "")}`);
  const keep = [...kept(names)].sort().reverse();
  expect(keep.slice(0, 7)).toEqual(names.slice(0, 7));
  expect(keep.length).toBeGreaterThanOrEqual(7 + 3 + 10);
  expect(keep.length).toBeLessThanOrEqual(7 + 5 + 12);
  expect([...kept([names[300]])]).toEqual([names[300]]);
  // Two on one day: the later one.
  expect([...kept(["tradeaxis-20261227T010000Z", "tradeaxis-20261227T230000Z"])]).toEqual(["tradeaxis-20261227T230000Z"]);
});

test("a second copy is stored once: the first of a month, else the first of a week, else a daily one", () => {
  const known = new Map<string, string>();
  const put = (day: string) => {
    const name = `tradeaxis-${day}T010000Z`;
    known.set(name, placeOf(name, known));
    return known.get(name);
  };
  // Sunday 27 December; the week changes on Monday, the month on Friday.
  expect(["20261227", "20261228", "20261229", "20261231", "20270101", "20270102", "20270104", "20270105"].map(put)).toEqual(
    ["monthly", "weekly", "daily", "daily", "monthly", "daily", "weekly", "daily"]);
});
