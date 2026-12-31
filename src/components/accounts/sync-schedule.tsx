import { Badge } from "@/components/common/primitives";
import { syncSecond } from "@/lib/connector/live-format";
import { intervalText } from "@/lib/connector/schedule";
import { syncTime, type AccountSync } from "@/lib/connector/state";

/** "Synchronizes every 30 minutes · Next: …" for an account on a schedule, else null. The connection has a badge of its own. */
export function scheduleText(sync: AccountSync, now = Date.now()): string | null {
  if (!sync.intervalMs) return null;
  const next = sync.nextSyncAt ? (Date.parse(sync.nextSyncAt) <= now ? "due now" : syncTime(sync.nextSyncAt)) : "when the connector reports again";
  return `Synchronizes every ${intervalText(sync.intervalMs)} · Next: ${next}`;
}

/** The line under the heading of the MT5 sections: last and next synchronization, and the interval. */
export const syncedText = (sync: AccountSync, at: string | null | undefined) =>
  [at ? `Last synchronized ${syncSecond(at)}` : "Nothing synchronized yet", scheduleText(sync)].filter(Boolean).join(" · ");

/** Beside the connection state: the data is overdue, whether or not the connector is there. */
export const StaleBadge = ({ sync }: { sync: AccountSync | undefined }) => (sync?.stale ? <Badge label="Stale data" tone="pending" /> : null);

/** What the MT5 sections are called: figures of a schedule are never called live. */
export const mt5Title = (sync: AccountSync | undefined) => (sync?.intervalMs ? "MT5 data" : "Live MT5 data");
