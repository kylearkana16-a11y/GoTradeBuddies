import "server-only";
import { usageNow } from "@/lib/ops/alerts";
import { monthlyCosts, type Sums } from "@/lib/ops/costs";
import { type VerifiedClaims, withUser } from "@/server/db";
import { sqlState } from "./core";

interface MetricRow { metric: string; hour: string; n: number; total: number; peak: number }
interface Report { jobs: object[]; runs: object[]; alerts: object[]; metrics: MetricRow[]; settings: Record<string, unknown> }

/** Everything an operator may see, or null for anyone else: the database decides (`app.ops_operators`), not this server. */
export async function operatorReport(viewer: VerifiedClaims, hours: number, at = new Date()) {
  const monthStart = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1);
  const sinceMonth = Math.min(744, Math.ceil((at.getTime() - monthStart) / 3.6e6) + 1);
  let report: Report;
  try {
    const [row] = await withUser(viewer, (db) => db.$queryRaw<{ report: Report }[]>`SELECT app.ops_report(${Math.max(hours, sinceMonth)}::int) AS report`);
    report = row.report;
  } catch (error) {
    if (sqlState(error) === "42501") return null;
    throw error;
  }
  const month: Sums = {};
  const now: Record<string, number> = {};
  for (const m of report.metrics) {
    // Ordered by hour: the last measurement of a gauge stays.
    now[m.metric] = m.total;
    if (Date.parse(m.hour) < monthStart) continue;
    const sum = (month[m.metric] ??= { n: 0, t: 0, p: 0 });
    sum.n += m.n;
    sum.t += m.total;
    sum.p = Math.max(sum.p, m.peak);
  }
  const from = at.getTime() - hours * 3.6e6;
  return { ...report, metrics: report.metrics.filter((m) => Date.parse(m.hour) > from), costs: monthlyCosts(month, usageNow(now), at).figures };
}
