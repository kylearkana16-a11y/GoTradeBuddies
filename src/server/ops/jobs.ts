import "server-only";
import { evaluate } from "@/lib/ops/alerts";
import { sqlState } from "@/server/dal/core";
import { opsStore } from "@/server/db";
import { flushCounts } from "./metrics";

/**
 * P2K.8 background jobs that need only the database. The database holds the schedule, the lock, the attempts and the history (`app.ops_begin`,
 * `app.ops_end`), so any number of servers may be asked at the same time and one runs. Backups and the removal of stored objects need
 * administrative credentials the app must never have: they run from scripts/ops with the same lock and history.
 */
export const JOBS = ["monitor", "expire", "rollup", "retention"] as const;
export type JobName = (typeof JOBS)[number];
export const isJob = (name: unknown): name is JobName => JOBS.includes(name as JobName);

export interface JobAnswer { job: JobName; outcome: "succeeded" | "failed" | "lost" | "busy" | "disabled" | "waiting" | "unknown"; result?: object; code?: string }

type Batch = Record<string, unknown> & { more?: boolean };
/** Repeats a bounded batch until nothing is left or half of the job's time is over; the next run goes on. Sums the counts. */
async function batches(until: number, dry: boolean, step: () => Promise<Batch>): Promise<object> {
  const sum: Record<string, number> = {};
  for (;;) {
    const { more, ...counts } = await step();
    for (const [name, n] of Object.entries(counts)) if (typeof n === "number") sum[name] = (sum[name] ?? 0) + n;
    if (!more || dry) return { ...sum, more: Boolean(more) };
    if (Date.now() > until) return { ...sum, more: true };
  }
}

const WORK: Record<JobName, (until: number, dry: boolean, seconds: number) => Promise<object>> = {
  async monitor(_, dry, seconds) {
    await flushCounts();
    const checks = evaluate(await opsStore.sample(seconds));
    const open = checks.filter((c) => c.severity);
    const fresh = dry ? [] : await opsStore.check(checks);
    // The log line a hosting provider can forward. Names only.
    for (const c of fresh) console.error(`ops alert: ${c.severity} ${c.kind} ${c.subject}`);
    return { checks: checks.length, open: open.length, new: fresh.length };
  },
  expire: (until, dry, seconds) => batches(until, dry, () => opsStore.expire(200, dry, seconds)),
  rollup: (until, dry, seconds) => (dry ? Promise.resolve({ skipped: "a dry run writes no summaries" }) : batches(until, dry, () => opsStore.rollup(50, seconds))),
  async retention(until, dry, seconds) {
    const prune = (only: boolean) => batches(until, only, () => opsStore.prune(200, only, seconds));
    if (dry) return prune(true);
    try {
      return { approved: true, ...(await prune(false)) };
    } catch (error) {
      // The database refuses to delete until the owner approved the retention policy: then the rules are only counted.
      if (sqlState(error) !== "TX010") throw error;
      return { approved: false, ...(await prune(true)) };
    }
  },
};

const codeOf = (error: unknown) => {
  const e = error as { code?: unknown; name?: unknown } | null;
  return String(sqlState(error) ?? e?.code ?? e?.name ?? "unknown").replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 60) || "unknown";
};

export async function runJob(job: JobName, trigger: "schedule" | "manual", dry: boolean): Promise<JobAnswer> {
  const { outcome, run, seconds } = await opsStore.begin(job, trigger, dry);
  if (outcome !== "started") return { job, outcome };
  let result: object = {};
  let code: string | null = null;
  try {
    result = await WORK[job](Date.now() + seconds * 500, dry, seconds);
  } catch (error) {
    code = codeOf(error);
    console.error(`ops job: ${job} failed (${code})`);
  }
  const held = await opsStore.end(run, code === null, result, code);
  return { job, outcome: !held ? "lost" : code ? "failed" : "succeeded", result, ...(code && { code }) };
}
