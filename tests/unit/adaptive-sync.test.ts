import { gzipSync } from "node:zlib";
import { NextRequest } from "next/server";
import { describe, expect, test } from "vitest";
import { healthOf, liveSync, type LivePicture } from "@/lib/connector/live";
import { compactor, expand } from "@/lib/connector/live-wire";
import type { AccountSync } from "@/lib/connector/state";
import { full, inPlace, Overloaded } from "@/server/connector-load";
import { readJson } from "@/server/connector-route";

/* P2K.7-R: announced silences, bounded connector work and packed messages. Synthetic values only. */

const T0 = Date.parse("2026-12-26T10:00:00.000Z");
const picture = (over: Partial<LivePicture> = {}): LivePicture => ({
  accountId: "a", receivedAt: new Date(T0).toISOString(), changedAt: new Date(T0).toISOString(), streaming: true, terminalConnected: true, paused: false,
  figures: { balance: "1.00", equity: "1.00", floatingPl: "0.00", margin: "0.00", freeMargin: "1.00", marginLevel: null, credit: "0.00" }, positions: [], orders: [], digits: {}, ...over,
});
const saved: AccountSync = { state: "connected", label: "Connected", lastSuccessAt: new Date(T0).toISOString(), current: true, detail: null };

describe("figures of an account nobody watched", () => {
  test("are never called live after 20 seconds, are connected within the announced silence, and stale after it", () => {
    expect([19_000, 21_000, 74_000, 76_000, 181_000].map((age) => healthOf(age, 60_000))).toEqual(["live", "resting", "resting", "stale", "offline"]);
    expect(healthOf(21_000, 10_000)).toBe("stale"); // a page was open: 10 s were announced
    expect([healthOf(21_000), healthOf(21_000, null)]).toEqual(["stale", "stale"]); // an older connector announces nothing
    const show = (health: ReturnType<typeof healthOf>, over = {}) => liveSync(saved, picture({ everyMs: 60_000, ...over }), health);
    expect(show("resting")).toMatchObject({ state: "connected", label: "Connected", lastSuccessAt: picture().receivedAt });
    expect(show("live").label).toBe("Live");
    expect(show("resting", { terminalConnected: false }).state).toBe("stale");
    expect(show("resting", { paused: true }).state).toBe("paused");
  });

  test("a changed announcement reaches the page with the whole picture", () => {
    const send = compactor();
    send({ type: "live", account: picture({ everyMs: 60_000 }), ageMs: 0 });
    const wire = send({ type: "live", account: picture({ everyMs: 10_000, receivedAt: new Date(T0 + 1000).toISOString() }), ageMs: 0 });
    expect(expand(wire, () => picture({ everyMs: 60_000 }))).toMatchObject({ account: { everyMs: 10_000 } });
  });
});

describe("bounded connector work", () => {
  test("a few run, a short queue waits, the rest is refused at once; a place stays taken until its work ended and is free after a failure", async () => {
    let running = 0, most = 0;
    const ends: (() => void)[] = [];
    const work = () => inPlace("check", async () => {
      most = Math.max(most, ++running);
      await new Promise<void>((end) => ends.push(end));
      running--;
    });
    const all = Array.from({ length: 30 }, () => work().then(() => "done", (e: unknown) => (e instanceof Overloaded ? "refused" : "failed")));
    await new Promise((r) => setTimeout(r, 20));
    expect(full("check")).toBe(true);
    const drain = setInterval(() => ends.splice(0).forEach((end) => end()), 5);
    const results = await Promise.all(all);
    clearInterval(drain);
    expect(most).toBe(2);
    expect(results.filter((x) => x === "done")).toHaveLength(18);
    expect(results.filter((x) => x === "refused")).toHaveLength(12);
    expect(full("check")).toBe(false);
    for (let i = 0; i < 5; i++) await expect(inPlace("check", () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(await inPlace("check", async () => 7)).toBe(7);
  });
});

describe("packed messages", () => {
  const post = (body: BodyInit, encoding?: string) =>
    readJson(new NextRequest("http://localhost/x", { method: "POST", body, headers: { "content-type": "application/json", ...(encoding && { "content-encoding": encoding }) } }), 10_000);
  test("gzip and plain JSON are read; unpacking stops at the limit; anything else is refused", async () => {
    const value = { text: "abc".repeat(500) };
    expect(await post(JSON.stringify(value))).toEqual({ value });
    expect(await post(new Uint8Array(gzipSync(JSON.stringify(value))), "gzip")).toEqual({ value });
    expect(await post(new Uint8Array(gzipSync("0".repeat(5_000_000))), "gzip")).toMatchObject({ status: 413 });
    expect(await post("not packed", "gzip")).toMatchObject({ status: 400 });
    expect(await post(JSON.stringify(value), "br")).toMatchObject({ status: 415 });
  });
});
