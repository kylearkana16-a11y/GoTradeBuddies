import { NextResponse } from "next/server";
import { PERSONAL } from "@/lib/mode";
import { refuse } from "@/server/connector-route";
import { offeredStatement } from "@/server/installer";
import { measured } from "@/server/ops/metrics";

/**
 * P2K.9: the signed statement of the newest GoTradeBuddies Connector. Public and the same for everyone: no token, no account, no database.
 * Caches may keep it for an hour; a changed one is refused by every connector.
 */
export const dynamic = "force-dynamic";

async function handle() {
  const offered = PERSONAL ? await offeredStatement() : null;
  if (!offered) return refuse(404, "none", "GoTradeBuddies offers no connector update.");
  return NextResponse.json(offered.envelope, { headers: { "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
}

export const GET = measured("connector.release", handle);
