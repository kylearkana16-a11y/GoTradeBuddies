import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { NextRequest } from "next/server";
import { PERSONAL } from "@/lib/mode";
import { refuse } from "@/server/connector-route";
import { INSTALLER, installerInfo } from "@/server/installer";
import { measured } from "@/server/ops/metrics";

/**
 * P2K.9: the signed installer for a connector that updates itself, from a TradeAxis that keeps the file on its own disk (local use). A hosted
 * release names an https address outside the app in its signed statement, and there is no file here to serve.
 */
export const dynamic = "force-dynamic";
const AT_ONCE = 4;
let running = 0;

async function handle(request: NextRequest) {
  const info = PERSONAL ? await installerInfo() : null;
  if (!info?.release) return refuse(404, "none", "GoTradeBuddies offers no connector update.");
  if (running >= AT_ONCE) return refuse(503, "busy", "Other downloads are running. Try again in a moment.", 30);
  const path = join(/* turbopackIgnore: true */ process.cwd(), "public", "connector", INSTALLER);
  const size = (await stat(path)).size;
  const from = Number(/^bytes=(\d{1,12})-$/.exec(request.headers.get("range") ?? "")?.[1] ?? 0);
  if (from >= size) return refuse(416, "range", "Nothing is left to download.");
  running += 1;
  const file = createReadStream(path, { start: from });
  file.once("close", () => { running -= 1; });
  request.signal.addEventListener("abort", () => file.destroy());
  return new Response(Readable.toWeb(file) as ReadableStream, {
    status: from ? 206 : 200,
    headers: {
      "content-type": "application/octet-stream", "content-length": String(size - from), "cache-control": "no-store", "accept-ranges": "bytes",
      "content-disposition": `attachment; filename="${INSTALLER}"`, "x-content-type-options": "nosniff",
      ...(from && { "content-range": `bytes ${from}-${size - 1}/${size}` }),
    },
  });
}

export const GET = measured("connector.installer", handle);
