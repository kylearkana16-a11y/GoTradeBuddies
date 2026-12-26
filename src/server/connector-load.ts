import "server-only";
import { crowded, enterInTurn } from "@/server/concurrency";

/**
 * P2K.7-R: how much connector work this server process takes on at once. After a start no device is known, and hundreds of connectors ask
 * together: without a bound their checks queue for the few database connections, callers give up, their work stays in the queue and it
 * never empties (measured in P2K.7: 24 % of the messages arrived). So each kind of work has a few places and a short queue; whoever does
 * not fit is told when to come back, before the database is asked, and connectors spread their return over a wide window.
 *
 * The places together are about the size of the connection pool (`db.ts`), so pages always get their turn between connector messages.
 */
const WORK = {
  /** A device this process has not checked yet. */
  check: { places: 2, waiting: 16, waitMs: 3_000 },
  /** A synchronization: one transaction of about 20 statements. */
  sync: { places: 3, waiting: 40, waitMs: 8_000 },
  /** One short statement that hands a picture to the other processes. Given up quickly: the next message carries a newer picture. */
  share: { places: 2, waiting: 100, waitMs: 1_000 },
} as const;
export type ConnectorWork = keyof typeof WORK;

/** No place came free in time; nothing was read or written. */
export class Overloaded extends Error {
  constructor() {
    super("overloaded");
  }
}

/** Runs `work` in a place of its kind, which stays taken until the work really ended, also when its caller stopped waiting. */
export async function inPlace<T>(kind: ConnectorWork, work: () => Promise<T>): Promise<T> {
  const { places, waiting, waitMs } = WORK[kind];
  const leave = await enterInTurn(`work:${kind}`, places, waiting, waitMs);
  if (!leave) throw new Overloaded();
  try {
    return await work();
  } finally {
    leave();
  }
}
export const full = (kind: ConnectorWork) => crowded(`work:${kind}`, WORK[kind].waiting);

/** Seconds until a refused connector may ask again: different for each, so they do not come back together. */
export const comeBack = () => 3 + Math.floor(Math.random() * 12);
