import { NextResponse } from "next/server";
import { PERSONAL } from "@/lib/mode";
import { opsStore } from "@/server/db";

/** P2K.8: whether TradeAxis answers and reaches its database, for an uptime check. It says nothing else, and asks the database at most every 5 seconds. */
export const dynamic = "force-dynamic";
const KEEP_MS = 5_000;
let last: { at: number; ok: Promise<boolean> } | undefined;

export async function GET() {
  if (PERSONAL && (!last || Date.now() - last.at > KEEP_MS)) last = { at: Date.now(), ok: opsStore.reachable() };
  const ok = PERSONAL ? await last!.ok : true;
  return NextResponse.json({ status: ok ? "ok" : "unavailable" }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
