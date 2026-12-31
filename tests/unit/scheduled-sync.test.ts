import { describe, expect, test } from "vitest";
import { isPublicPath } from "@/lib/auth";
import { liveSync } from "@/lib/connector/live";
import { intervalText, nextLook, SYNC_INTERVAL_MS, untilDue } from "@/lib/connector/schedule";
import { accountSync, type DeviceState } from "@/lib/connector/state";
import { readServerEnv } from "@/server/env";

/* P2L-PRIVATE-TESTING-R: the rules of the schedule that need no database. */
const NOW = Date.parse("2026-12-31T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const device = (over: Partial<DeviceState> = {}): DeviceState => ({
  status: "active", pairingExpiresAt: null, lastSeenAt: ago(1), lastSuccessAt: ago(20), lastError: null, terminalConnected: true, backfillDone: true, ...over,
});
const at = (over: Partial<DeviceState>, interval = SYNC_INTERVAL_MS) => accountSync([device(over)], NOW, interval);

describe("schedule", () => {
  test("the interval is 30 minutes and only a local stack may use another", () => {
    const local = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1", DATABASE_URL: "postgresql://tradeaxis_app:pw@127.0.0.1:1/postgres", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", TRADEAXIS_OWNER_ID: "6d1f3c1e-7f0a-4a55-9b57-0d6b3f0c1a11" };
    const real = { ...local, NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", DATABASE_URL: "postgresql://tradeaxis_app.abc:pw@pooler.supabase.com:6543/postgres?sslmode=verify-full" };
    expect(readServerEnv(real).syncInterval).toBe(30 * 60_000);
    expect(readServerEnv(local).syncInterval).toBe(30 * 60_000);
    expect(readServerEnv({ ...local, TRADEAXIS_SYNC_SECONDS: "0" }).syncInterval).toBe(0);
    expect(() => readServerEnv({ ...local, TRADEAXIS_SYNC_SECONDS: "soon" })).toThrow("seconds");
    for (const value of ["0", "1", "1800"]) expect(() => readServerEnv({ ...real, TRADEAXIS_SYNC_SECONDS: value })).toThrow("local");
  });

  test("the wait never exceeds the interval, also when the clock was set back", () => {
    expect([untilDue(null, 1000, 5000), untilDue(new Date(4500), 1000, 5000), untilDue(new Date(4000), 1000, 5000), untilDue(new Date(9000), 1000, 5000)]).toEqual([0, 500, 0, 1000]);
    expect([intervalText(SYNC_INTERVAL_MS), intervalText(60_000), intervalText(5_000)]).toEqual(["30 minutes", "1 minute", "5 seconds"]);
  });

  test("connection and freshness are told apart", () => {
    expect(at({})).toMatchObject({ state: "connected", stale: false, current: true, nextSyncAt: ago(-10) });
    expect(at({ lastSuccessAt: ago(39) })).toMatchObject({ state: "connected", stale: false });
    expect(at({ lastSuccessAt: ago(41) })).toMatchObject({ state: "connected", stale: true, current: false });
    expect(at({ lastSeenAt: ago(10) })).toMatchObject({ state: "connected" });
    expect(at({ lastSeenAt: ago(13), lastSuccessAt: ago(20) })).toMatchObject({ state: "offline", stale: false, nextSyncAt: null });
    expect(at({ terminalConnected: false })).toMatchObject({ state: "stale", detail: "MT5 reports no connection to the broker." });
    expect(at({ lastError: "Wrong account." })).toMatchObject({ state: "failed", detail: "Wrong account." });
    expect(at({ backfillDone: false, lastSuccessAt: null })).toMatchObject({ state: "synchronizing", nextSyncAt: null, stale: false });
    expect(at({ status: "revoked" }).intervalMs).toBeUndefined();
    // Without a schedule nothing changed.
    expect(at({ lastSeenAt: ago(4) }, 0)).toMatchObject({ state: "offline" });
    expect(at({}, 0).intervalMs).toBeUndefined();
  });

  test("scheduled figures are never called live", () => {
    const sync = at({});
    expect(liveSync(sync, undefined, undefined).label).toBe("Connected");
  });

  test("an open page asks soon after a turn, otherwise every five minutes", () => {
    const of = (state: string, minutes: number | null) => [{ state, nextSyncAt: minutes === null ? null : ago(-minutes) }];
    expect(nextLook(of("connected", 20), NOW)).toBe(300_000);
    expect(nextLook(of("connected", 2), NOW)).toBe(140_000);
    expect(nextLook(of("connected", -1), NOW)).toBe(60_000);
    expect(nextLook(of("connected", -11), NOW)).toBe(300_000);
    expect(nextLook(of("synchronizing", null), NOW)).toBe(15_000);
    expect(nextLook(of("offline", null), NOW)).toBe(300_000);
    expect(nextLook([], NOW)).toBe(300_000);
  });

  test("the Coming Soon page is public; the workspace is not", () => {
    expect([isPublicPath("/coming-soon"), isPublicPath("/"), isPublicPath("/coming-soon/x")]).toEqual([true, false, false]);
  });
});
