/**
 * P2K.8: what the installation uses and may cost this month. Three kinds of figures, never mixed: `measured` (counted or read by TradeAxis),
 * `estimated` (measured use times assumptions and list prices) and `billed` (typed in by the owner from an invoice). No provider is asked.
 * Prices and assumptions: docs/backend/infrastructure-costs.md, read 2026-12-26. Requests are those of the API routes; pages and form actions
 * are not counted, so they are part of no figure here.
 */
export type Origin = "measured" | "estimated" | "billed";
export interface Figure { name: string; value: number; unit: string; origin: Origin }
/** Sums of one metric over a period: how often, the total and the highest single value. */
export interface Sum { n: number; t: number; p: number }
export type Sums = Record<string, Sum>;

/** Processor time and database traffic of one request, from the P2K.7-R measurements. */
const USE = { live: { cpuMs: 8, dbKb: 1.4 }, sync: { cpuMs: 44, dbKb: 9.5 }, other: { cpuMs: 30, dbKb: 8 } } as const;
const PRICE = {
  hosting: 20, hostingCredit: 20, requestsMillion: 0.6, cpuHour: 0.128, memoryGbHour: 0.0106, memoryGb: 2,
  database: 25, databaseGb: 0.125, databaseGbIncluded: 8, filesGb: 0.021, filesGbIncluded: 100, egressGb: 0.09, egressGbIncluded: 250,
} as const;
const GB = 1e9;

export const isRequest = (metric: string) => /^api\..+\.(ok|refused|error)$/.test(metric);
const kindOf = (metric: string) => (metric.startsWith("api.connector.live.") ? "live" : metric.startsWith("api.connector.sync.") ? "sync" : "other");

export interface UsageNow { databaseBytes: number; storageBytes: number; activeUsers: number; connectedAccounts: number }

/** `month`: sums since the first of the month (UTC), `at`: now. Fixed fees count in full from the first day. */
export function monthlyCosts(month: Sums, now: UsageNow, at: Date) {
  const start = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1);
  const end = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1);
  // The first hours of a month say little about the rest of it.
  const elapsed = Math.min(1, Math.max((at.getTime() - start) / (end - start), 1 / 31));
  let requests = 0;
  let syncs = 0;
  let cpuMs = 0;
  let egressKb = 0;
  for (const [metric, sum] of Object.entries(month)) {
    if (!isRequest(metric)) continue;
    const kind = kindOf(metric);
    requests += sum.n;
    if (kind !== "other") syncs += sum.n;
    cpuMs += sum.n * USE[kind].cpuMs;
    egressKb += sum.n * USE[kind].dbKb;
  }
  const variable = (share: number) => {
    const cpuHours = (cpuMs * share) / 3.6e6;
    const hours = share === 1 ? elapsed * ((end - start) / 3.6e6) : (end - start) / 3.6e6;
    // One instance held in memory while anybody uses the app, at most all the time.
    const memory = requests ? hours * PRICE.memoryGb * PRICE.memoryGbHour : 0;
    const hosting = PRICE.hosting + Math.max(0, (requests * share * PRICE.requestsMillion) / 1e6 + cpuHours * PRICE.cpuHour + memory - PRICE.hostingCredit);
    const database = PRICE.database + Math.max(0, now.databaseBytes / GB - PRICE.databaseGbIncluded) * PRICE.databaseGb
      + Math.max(0, now.storageBytes / GB - PRICE.filesGbIncluded) * PRICE.filesGb + Math.max(0, (egressKb * share) / 1e6 - PRICE.egressGbIncluded) * PRICE.egressGb;
    return hosting + database;
  };
  const soFar = variable(1);
  const wholeMonth = variable(1 / elapsed);
  const each = (count: number) => (count > 0 ? wholeMonth / count : null);
  const figures: Figure[] = [
    { name: "API requests this month", value: requests, unit: "requests", origin: "measured" },
    { name: "Database size", value: now.databaseBytes, unit: "bytes", origin: "measured" },
    { name: "Stored private files", value: now.storageBytes, unit: "bytes", origin: "measured" },
    { name: "Active users, 30 days", value: now.activeUsers, unit: "users", origin: "measured" },
    { name: "Connected MT5 accounts", value: now.connectedAccounts, unit: "accounts", origin: "measured" },
    { name: "Messages per connected account and day", value: now.connectedAccounts ? syncs / now.connectedAccounts / (elapsed * ((end - start) / 8.64e7)) : 0, unit: "requests", origin: "measured" },
    { name: "Processor time this month", value: cpuMs / 3.6e6, unit: "hours", origin: "estimated" },
    { name: "Database traffic this month", value: egressKb * 1000, unit: "bytes", origin: "estimated" },
    { name: "Cost so far this month", value: soFar, unit: "USD", origin: "estimated" },
    { name: "Cost of the whole month", value: wholeMonth, unit: "USD", origin: "estimated" },
    ...[["Cost per active user", each(now.activeUsers)] as const, ["Cost per connected account", each(now.connectedAccounts)] as const]
      .flatMap(([name, value]) => (value === null ? [] : [{ name, value, unit: "USD", origin: "estimated" as const }])),
  ];
  return { soFar, wholeMonth, figures };
}

export const BUDGET_LEVELS = [50, 75, 90, 100] as const;
/** The levels a spend has reached, in whole percent of the budget. Without a budget there are none. */
export function budgetLevels(spent: number, budget: number | null): number[] {
  if (budget === null || !(budget > 0) || !Number.isFinite(spent)) return [];
  return BUDGET_LEVELS.filter((level) => spent * 100 >= budget * level);
}
