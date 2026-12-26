import { BUDGET_LEVELS, budgetLevels, isRequest, monthlyCosts, type Sums } from "./costs";

/** P2K.8: what app.ops_sample measured. `hour` covers this hour and the one before. */
export interface Sample {
  at: string;
  now: Record<string, number>;
  hour: Sums;
  month: Sums;
  jobs: { job: string; enabled: boolean; every: number; attempts: number; lastSuccess: string | null; overdue: boolean; stuck: boolean }[];
  settings: { monthly_budget_usd: number | null; billed_usd: number | null; billed_month: string | null; snapshot_deletion: boolean };
}
export type Severity = "info" | "warning" | "critical";
/** One question the monitor asked. `severity` null: all is well, and an open alert of this kind and subject closes. */
export interface Check { kind: string; subject: string; severity: Severity | null; details: Record<string, number | string> }

const count = (sums: Sums, test: (metric: string) => boolean) => Object.entries(sums).reduce((n, [metric, sum]) => n + (test(metric) ? sum.n : 0), 0);
const over = (value: number, warning: number, critical = Infinity): Severity | null => (value >= critical ? "critical" : value >= warning ? "warning" : null);
/** Routes whose duration is the user's file, download or open page, not the server's speed. */
const LONG = /^api\.(live|imports|files|export)\./;

export function evaluate(sample: Sample): Check[] {
  const { now, hour } = sample;
  const checks: Check[] = [];
  const add = (kind: string, severity: Severity | null, details: Check["details"], subject = "all") => checks.push({ kind, subject, severity, details });

  const requests = count(hour, isRequest);
  const errors = count(hour, (m) => isRequest(m) && m.endsWith(".error"));
  add("api_errors", errors < 20 ? null : over(errors / requests, 0.05, 0.25), { errors, requests });
  let slowest = { name: "", ms: 0 };
  for (const [metric, sum] of Object.entries(hour)) {
    if (metric.endsWith(".ok") && isRequest(metric) && !LONG.test(metric) && sum.n >= 50 && sum.t / sum.n > slowest.ms) slowest = { name: metric, ms: sum.t / sum.n };
  }
  add("api_slow", over(slowest.ms, 3_000, 10_000), { route: slowest.name, averageMs: Math.round(slowest.ms) });

  // Security. Counts only: who it was stays unknown here on purpose (addresses are kept nowhere).
  const failedSignIns = count(hour, (m) => m.startsWith("auth."));
  add("auth_failures", over(failedSignIns, 50, 500), { attempts: failedSignIns });
  const pairing = count(hour, (m) => /^(api|limit)\.connector\.(pair|connect)(\.refused)?$/.test(m));
  add("pairing_attempts", over(pairing, 50, 500), { refused: pairing });
  const denied = count(hour, (m) => m === "denied.connector");
  add("revoked_connector", over(denied, 100, 5_000), { refused: denied });
  const limited = count(hour, (m) => m.startsWith("limit."));
  add("request_volume", over(limited, 500, 10_000), { refused: limited });
  const uploads = count(hour, (m) => m === "api.files.refused");
  add("storage_abuse", over(uploads, 200) ?? (now["storage.nearly_full"] > 0 ? "info" : null), { refusedUploads: uploads, workspacesNearlyFull: now["storage.nearly_full"] ?? 0 });

  const failedImports = count(hour, (m) => m === "api.imports.error");
  add("import_failures", over(failedImports, 5), { failed: failedImports });
  const failedUploads = count(hour, (m) => m === "api.files.error");
  add("upload_failures", over(failedUploads, 5), { failed: failedUploads });
  const failing = now["devices.failing"] ?? 0;
  add("sync_failures", over(failing, Math.max(3, (now["accounts.connected"] ?? 0) * 0.2)), { failing, connected: now["accounts.connected"] ?? 0 });
  add("cleanup_late", over(now["storage.cleanup_late"] ?? 0, 1), { files: now["storage.cleanup_late"] ?? 0 });
  // The database plan holds 8 GB.
  add("database_size", over((now["db.bytes"] ?? 0) / 8e9, 0.8, 0.95), { bytes: now["db.bytes"] ?? 0 });
  for (const j of sample.jobs) {
    add("job_late", j.stuck ? "warning" : j.overdue ? (j.job === "backup" ? "critical" : "warning") : null, { state: j.stuck ? "stuck" : "overdue" }, j.job);
  }

  const at = new Date(sample.at);
  const month = sample.at.slice(0, 7);
  const before = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const { monthly_budget_usd: budget, billed_usd: billed, billed_month: billedMonth } = sample.settings;
  const estimate = monthlyCosts(sample.month, usageNow(now), at).soFar;
  // An invoice amount of this month is better than any estimate.
  const real = billed !== null && billedMonth?.slice(0, 7) === month;
  const spent = real ? Math.max(billed, 0) : estimate;
  const reached = budgetLevels(spent, budget);
  for (const level of BUDGET_LEVELS) {
    const severity: Severity = level === 100 ? "critical" : level === 50 ? "info" : "warning";
    add("budget", reached.includes(level) ? severity : null, { percent: budget ? Math.round((spent / budget) * 100) : 0, basis: real ? "billed" : "estimated" }, `${month}:${level}`);
    add("budget", null, {}, `${before}:${level}`);
  }
  return checks;
}

export const usageNow = (now: Record<string, number>) => ({
  databaseBytes: now["db.bytes"] ?? 0, storageBytes: now["storage.bytes"] ?? 0, activeUsers: now["users.active_month"] ?? 0, connectedAccounts: now["accounts.connected"] ?? 0,
});
