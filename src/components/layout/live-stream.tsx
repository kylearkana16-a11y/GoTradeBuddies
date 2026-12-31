"use client";

import { useEffect, useRef } from "react";
import type { WireEvent } from "@/lib/connector/live-wire";
import { nextLook } from "@/lib/connector/schedule";
import { loadSyncedRecordsAction } from "@/server/actions/live";
import { callServer } from "@/state/saved-records";
import { checkSession } from "@/state/session-guard";
import { age, allStreaming, receive } from "@/state/live-store";
import { putSaved, putSavedTrades, useWorkspace } from "@/state/workspace-store";

/**
 * Without a stream, saved records are asked for this often; with one, which announces every change of them, only as a safety net (P2K.7),
 * unless an account is still loading its history. Never while the tab is hidden.
 */
const REFRESH_MS = 15_000;
const SAFETY_MS = 60_000;
/** Exponential, and spread out: after a server restart the open pages do not all come back in the same moment. */
const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const spread = (ms: number) => ms * (0.75 + Math.random() / 2);

/**
 * P2J-R1-R: one live connection per visible tab, for every synchronized account and every page. Live pictures go to the live store. When
 * the server announces new broker deals, accounts and trades are loaded once, so a closed trade appears in Journal, calendars and
 * analytics by itself. Nothing is open while the tab is hidden or no account has a connector. Renders nothing.
 *
 * P2L-PRIVATE-TESTING-R: while the server synchronizes on a schedule there is nothing to stream (`ScheduledRefresh`).
 */
export function LiveStream() {
  const { accounts } = useWorkspace();
  return accounts.some((a) => a.connection?.sync?.intervalMs) ? <ScheduledRefresh /> : <Stream />;
}

/** Asks for the saved accounts shortly after a turn, and every 5 minutes for the state of the connectors; for trades only after a new synchronization. */
function ScheduledRefresh() {
  const { accounts } = useWorkspace();
  const syncs = accounts.flatMap((a) => (a.connection?.sync?.intervalMs ? [a.connection.sync] : []));
  const latest = useRef(syncs);
  useEffect(() => {
    latest.current = syncs;
  });
  useEffect(() => {
    let timer: number | undefined;
    let ended = false;
    let busy = false;
    /** A synchronization was seen whose trades are not here yet: a failed answer is asked for again. */
    let owed = false;
    let askedAt = Date.now();
    const seen = (list: readonly { lastSuccessAt: string | null }[]) => list.map((s) => s.lastSuccessAt).join();
    const plan = () => {
      window.clearTimeout(timer);
      if (!ended && document.visibilityState === "visible") timer = window.setTimeout(ask, spread(nextLook(latest.current, Date.now())));
    };
    async function ask() {
      if (busy) return;
      busy = true;
      askedAt = Date.now();
      const before = seen(latest.current);
      const load = async (trades: boolean) => {
        const result = await callServer(() => loadSyncedRecordsAction(trades));
        if (ended || !result.ok) return null;
        putSaved(result.data.accounts);
        if (result.data.trades) putSavedTrades(result.data.trades);
        return seen(result.data.accounts.accounts.flatMap((a) => (a.connection?.sync?.intervalMs ? [a.connection.sync] : [])));
      };
      const after = await load(owed);
      if (after !== null) {
        if (after === before) owed = false;
        else owed = (await load(true)) === null;
      }
      busy = false;
      plan();
    }
    const visibility = () => {
      if (document.visibilityState !== "visible") return window.clearTimeout(timer);
      if (Date.now() - askedAt > 60_000) void ask();
      else plan();
    };
    plan();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      ended = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return null;
}

function Stream() {
  const { accounts } = useWorkspace();
  const ids = accounts.filter((a) => a.connection?.sync && !["not_connected", "disconnected"].includes(a.connection.sync.state)).map((a) => a.id).sort().join(",");

  const shown = useRef("");
  /** An account that is connecting or loading its history: its progress is saved without an announcement. */
  const loading = useRef(false);
  useEffect(() => {
    loading.current = accounts.some((a) => ids.split(",").includes(a.id) && ["connecting", "synchronizing"].includes(a.connection?.sync?.state ?? ""));
    shown.current = JSON.stringify(accounts.filter((a) => ids.split(",").includes(a.id)).map((a) => [a.id, a.balance]));
  }, [accounts, ids]);

  useEffect(() => {
    if (!ids) return;
    const list = ids.split(",");
    let source: EventSource | null = null;
    let up = false;
    let retry: number | undefined;
    let failures = 0;
    let records: string | null = null;
    let loadedAt = Date.now();
    let busy = false;
    let again = false;
    let ended = false;

    // One request at a time; an announcement during it is followed by exactly one more.
    async function load(trades: boolean) {
      if (busy) {
        again ||= trades;
        return;
      }
      busy = true;
      loadedAt = Date.now();
      const result = await callServer(() => loadSyncedRecordsAction(trades));
      busy = false;
      if (ended) return;
      if (result.ok) {
        const before = shown.current;
        const now = JSON.stringify(result.data.accounts.accounts.filter((a) => list.includes(a.id)).map((a) => [a.id, a.snapshot ? Number(a.snapshot.balance) : null]));
        putSaved(result.data.accounts);
        if (result.data.trades) putSavedTrades(result.data.trades);
        // A balance that moved without an announcement (it was made before this page connected) also means new trades.
        if (now !== before && !trades) again = true;
      } else if (trades) {
        // Still owed: the slow refresh below asks again.
        records = null;
      }
      if (again) {
        again = false;
        void load(true);
      }
    }

    function open() {
      window.clearTimeout(retry);
      if (source || document.visibilityState !== "visible") return;
      const stream = (source = new EventSource("/api/live"));
      let first = true;
      stream.onmessage = (message: MessageEvent<string>) => {
        const versions = receive(JSON.parse(message.data) as WireEvent);
        failures = 0;
        up = true;
        if (!versions) return;
        // The page's own load is the baseline of the first stream; after a gap (hidden tab, restart) the version says what was missed.
        const missed = records === null ? !first : versions.records !== records;
        first = false;
        records = versions.records;
        if (missed) void load(true);
      };
      stream.onerror = () => {
        // The browser does not say why. A session that is over is one reason.
        void checkSession();
        stream.close();
        if (source === stream) {
          source = null;
          up = false;
        }
        window.clearTimeout(retry);
        if (!ended) retry = window.setTimeout(open, spread(RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]));
      };
    }
    function shut() {
      window.clearTimeout(retry);
      source?.close();
      source = null;
      up = false;
    }
    const visibility = () => {
      if (document.visibilityState !== "visible") return shut();
      failures = 0;
      open();
    };

    open();
    document.addEventListener("visibilitychange", visibility);
    const clock = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      age();
      if (Date.now() - loadedAt >= (up && (allStreaming(list) || !loading.current) ? SAFETY_MS : REFRESH_MS)) void load(records === null && source !== null);
    }, 1_000);
    return () => {
      ended = true;
      shut();
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [ids]);
  return null;
}
