import { expect, test } from "vitest";
import { monthTotals } from "@/lib/analytics/calendar";
import { analyze } from "@/lib/analytics/query";
import { portfolioBalance } from "@/lib/analytics/returns";
import { chartSeries } from "@/lib/analytics/series";
import type { Account, CashRecord, Trade } from "@/lib/domain/types";
import { retentionCurve, tradeStats } from "@/lib/finance/trading";

/** P2K.10: long histories. Every day once searched the whole history again, so 50,000 trades never finished in the browser. */
const DAYS = 1_200;
const day = (i: number) => new Date(Date.UTC(2023, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const cents = (i: number) => ((i * 7_919) % 40_001) - 18_000;
const account = (id: string, size: number | null) =>
  ({ id, label: id, name: "Synthetic", type: size ? "Prop Funded" : "Personal Live", status: "Active", size, balance: 9_000_000, observedAt: "2026-12-01T00:00:00Z", currency: "USD" }) as unknown as Account;
const accounts = [account("prop", 5_000_000), account("live", null)];

function history(count: number, reads = { n: 0 }): Trade[] {
  return Array.from({ length: count }, (_, i) => {
    const date = day(i % DAYS);
    return {
      id: `t${i}`, account: i % 2 ? "prop" : "live", symbol: "EURUSD", strategyId: null, direction: "Buy", net: cents(i) / 100, fees: null, initialRisk: 50,
      get date() {
        reads.n++;
        return date;
      },
    } as unknown as Trade;
  });
}
const total = (count: number, keep: (c: number) => boolean = () => true) => {
  let sum = 0;
  for (let i = 0; i < count; i++) if (keep(cents(i))) sum += cents(i);
  return sum / 100;
};

test("200,000 trades give exact statistics", () => {
  const stats = tradeStats(history(200_000));
  expect(stats.net).toBe(total(200_000));
  expect(stats.grossProfit).toBe(total(200_000, (c) => c > 0));
  expect(stats.grossLoss).toBe(total(200_000, (c) => c < 0));
  expect([stats.best, stats.worst]).toEqual([220, -180]);
});

test("the work grows with the number of trades, not with trades times days", () => {
  const reads = { n: 0 };
  const trades = history(24_000, reads);
  const cash: CashRecord[] = [];
  const analysis = analyze({ accounts, trades, cash }, { scope: "all" });
  for (const metric of ["profit", "pnl", "growth", "drawdown", "balance", "profitRetention"] as const) {
    const series = chartSeries(metric, { analysis, data: { trades, cash }, range: {}, cash: { records: cash, description: "", signed: true } });
    expect(series.values.length).toBeGreaterThanOrEqual(DAYS);
  }
  retentionCurve(trades);
  monthTotals(trades, null, { from: "2023-01-01", to: "2023-01-31" });
  expect(analysis.stats.net).toBe(total(24_000));
  expect(portfolioBalance(accounts, { trades, cash })!.points.at(-1)!.value).toBe(18_000_000);
  // One search of the history per day would be 1,200 reads of every trade; everything above together takes a few dozen.
  expect(reads.n / trades.length).toBeLessThan(150);
});
