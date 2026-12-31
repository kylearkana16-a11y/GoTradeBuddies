/**
 * P2L-PRIVATE-TESTING-R: scheduled synchronization. TradeAxis takes the records of one account once per interval; between two turns the
 * connector only says that it is there. Shared by the server, which enforces it, and the pages, which explain it. The connector learns the
 * interval from the server's answers and never decides it.
 */

/** Owner private testing: every account every 30 minutes. */
export const SYNC_INTERVAL_MS = 30 * 60_000;
/** The longest silence of a scheduled connector is 5 minutes, that of an older one that was told to wait about 10. */
export const SCHEDULED_OFFLINE_MS = 12 * 60_000;
/** A turn may be this late before the figures are called stale. */
export const STALE_GRACE_MS = 10 * 60_000;
/** Messages of one account within one interval: a long history arrives in pages of up to 1,000 deals. */
export const MAX_PAGES = 200;
/** Seconds a connector that asks too early is told to wait at most, so that it still counts as connected. */
export const EARLY_RETRY_S = 300;
/** Live figures are not taken at all while a schedule is on. */
export const LIVE_RETRY_S = 600;

/** Milliseconds until the account's next turn; 0 when it is due. The last turn is the last complete synchronization the server saved. */
export const untilDue = (lastSuccess: Date | null, intervalMs: number, now: number): number =>
  lastSuccess === null ? 0 : Math.min(intervalMs, Math.max(0, lastSuccess.getTime() + intervalMs - now));

export const intervalText = (ms: number): string => {
  const [value, unit] = ms >= 60_000 ? [Math.round(ms / 60_000), "minute"] : [Math.round(ms / 1000), "second"];
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
};

/** When an open page asks for saved records again (ms from now), without a stream: soon after a turn, else only to see who is connected. */
export function nextLook(syncs: readonly { state: string; nextSyncAt?: string | null }[], now: number): number {
  if (syncs.some((s) => s.state === "connecting" || s.state === "synchronizing")) return 15_000;
  const waits = syncs.filter((s) => s.state === "connected" && s.nextSyncAt).map((s) => {
    const wait = Date.parse(s.nextSyncAt!) - now;
    // Due and not here yet: once a minute while it may still come, then slowly.
    return wait > 0 ? wait + 20_000 : wait > -STALE_GRACE_MS ? 60_000 : 300_000;
  });
  return Math.min(300_000, ...waits);
}
