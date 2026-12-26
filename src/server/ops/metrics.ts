import "server-only";
import { after } from "next/server";
import { opsStore } from "@/server/db";

/**
 * P2K.8: counts requests in memory and adds them to the database at most once a minute per server process (`app.ops_count`, one statement).
 * A metric is a fixed route or event name: never an address, a user, a token or a value of a request. Counting never delays or fails an
 * answer; a process that stops loses its last minute.
 */
interface Entry { n: number; t: number; p: number }
const shared = globalThis as { tradeAxisCounts?: { counts: Map<string, Entry>; flushedAt: number; flushing: boolean } };
const state = () => (shared.tradeAxisCounts ??= { counts: new Map(), flushedAt: Date.now(), flushing: false });
const FLUSH_MS = 60_000;
const MAX_NAMES = 200;

function add(metric: string, n: number, t: number, p: number) {
  const { counts } = state();
  const entry = counts.get(metric);
  if (entry) {
    entry.n += n;
    entry.t += t;
    entry.p = Math.max(entry.p, p);
  } else if (counts.size < MAX_NAMES) counts.set(metric, { n, t, p });
}

export function count(metric: string, value = 0) {
  add(metric, 1, value, value);
  const s = state();
  if (s.flushing || Date.now() - s.flushedAt < FLUSH_MS) return;
  try {
    // After the answer, and before a hosted function is put to sleep.
    after(flushCounts);
  } catch {
    // Outside a request (tests, scripts).
    void flushCounts();
  }
}

export async function flushCounts(): Promise<void> {
  const s = state();
  if (s.flushing) return;
  s.flushedAt = Date.now();
  if (!s.counts.size) return;
  s.flushing = true;
  const sent = s.counts;
  s.counts = new Map();
  try {
    await opsStore.count([...sent].map(([m, e]) => ({ m, n: e.n, t: Math.round(e.t), p: Math.round(e.p) })));
  } catch (error) {
    for (const [metric, e] of sent) add(metric, e.n, e.t, e.p);
    console.error(`metrics: not saved (${(error as { code?: string })?.code ?? (error as Error)?.name ?? "unknown"}); trying again in a minute`);
  } finally {
    s.flushing = false;
  }
}

/** Counts every answer of a route under `api.<name>.ok`, `.refused` (4xx) or `.error` (5xx or thrown), with its duration in milliseconds. */
export function measured<A extends unknown[]>(name: string, handler: (...args: A) => Promise<Response>): (...args: A) => Promise<Response> {
  return async (...args) => {
    const started = performance.now();
    let status = 500;
    try {
      const response = await handler(...args);
      status = response.status;
      return response;
    } finally {
      count(`api.${name}.${status >= 500 ? "error" : status >= 400 ? "refused" : "ok"}`, performance.now() - started);
      if (status === 429) count(`limit.${name}`);
      // A revoked or unknown connector that keeps asking.
      if (status === 401 && name.startsWith("connector.")) count("denied.connector");
    }
  };
}
