import type { NextRequest } from "next/server";
import { PERSONAL } from "@/lib/mode";
import { SessionEnded, withUser } from "@/server/db";
import { fromOtherSite } from "@/server/origin";
import { takeRate } from "@/server/rate-limit";
import { currentViewer } from "@/server/session";
import { measured } from "@/server/ops/metrics";

/**
 * P2L-LEGAL-DRAFT-R: whether the session of an open page still counts (src/state/session-guard.ts). An expired one never gets here, because the
 * proxy already leads it to the sign-in page. One that was ended elsewhere is known to the database only. The answer says nothing else.
 */
export const dynamic = "force-dynamic";
const answer = (status: number, retryAfter?: number) =>
  new Response(null, { status, headers: { "cache-control": "private, no-store", ...(retryAfter !== undefined && { "retry-after": String(retryAfter) }) } });

async function handle(request: NextRequest) {
  if (!PERSONAL) return answer(404);
  if (fromOtherSite(request)) return answer(403);
  const viewer = await currentViewer();
  if (!viewer) return answer(401);
  const verdict = await takeRate("page", viewer.sub);
  if (!verdict.ok) return answer(429, verdict.retryAfter);
  try {
    await withUser(viewer, async () => undefined);
    return answer(204);
  } catch (error) {
    return answer(error instanceof SessionEnded ? 401 : 503);
  }
}

export const GET = measured("session", handle);
