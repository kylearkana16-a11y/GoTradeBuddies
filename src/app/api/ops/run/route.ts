import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { answer, clientKey } from "@/server/connector-route";
import { withinLimit } from "@/server/connector-auth";
import { schedulerSecret } from "@/server/env";
import { isJob, JOBS, runJob, type JobAnswer } from "@/server/ops/jobs";
import { count } from "@/server/ops/metrics";

/**
 * P2K.8: starts background jobs. Only a scheduler that knows CRON_SECRET may ask (Vercel Cron sends it as `Authorization: Bearer`); without
 * that setting the address does not exist. `?job=` names one job, otherwise every job that is due runs. `manual=1` starts a job that is off or
 * not due; `dry=1` changes no record. The secret opens nothing else, and the answer holds counts only.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const digest = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: NextRequest) {
  const secret = schedulerSecret();
  if (!secret) return answer(404, { ok: false });
  const client = clientKey(request);
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    count("denied.scheduler");
    return withinLimit(`ops:${client}`, 20, 600_000) ? answer(401, { ok: false }) : answer(429, { ok: false }, 600);
  }
  const query = request.nextUrl.searchParams;
  const name = query.get("job");
  if (name !== null && !isJob(name)) return answer(404, { ok: false });
  const trigger = query.get("manual") === "1" ? "manual" : "schedule";
  if (trigger === "manual" && name === null) return answer(422, { ok: false });
  const done: JobAnswer[] = [];
  try {
    for (const job of name ? [name] : JOBS) done.push(await runJob(job, trigger, query.get("dry") === "1"));
  } catch (error) {
    console.error(`ops job: not started (${(error as { code?: string })?.code ?? (error as Error)?.name ?? "unknown"})`);
    return answer(503, { ok: false, jobs: done });
  }
  const ok = done.every((d) => d.outcome !== "failed" && d.outcome !== "lost");
  return answer(ok ? 200 : 500, { ok, jobs: done });
}
