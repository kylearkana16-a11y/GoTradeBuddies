import type { NextRequest } from "next/server";
import { answer } from "@/server/connector-route";
import { PERSONAL } from "@/lib/mode";
import { operatorReport } from "@/server/dal/operations";
import { currentViewer } from "@/server/session";

/** P2K.8: the monitoring figures for a signed-in operator, the base of the later Founder Dashboard. To everybody else this address does not exist. */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = PERSONAL ? await currentViewer() : null;
  if (!viewer) return answer(404, { ok: false });
  const hours = Number(request.nextUrl.searchParams.get("hours") ?? 24);
  if (!Number.isInteger(hours) || hours < 1 || hours > 744) return answer(422, { ok: false });
  try {
    const report = await operatorReport(viewer, hours);
    return report ? answer(200, { ok: true, ...report }) : answer(404, { ok: false });
  } catch (error) {
    console.error(`ops status: not read (${(error as { code?: string })?.code ?? (error as Error)?.name ?? "unknown"})`);
    return answer(503, { ok: false });
  }
}
