// Shared by the load tests: raw HTTP with a cookie jar per user, and the real sign-in form.
import http from "node:http";
import { createHash } from "node:crypto";
export const PASSWORD = "violet harbor 12 lamp";
export const md5 = (s) => createHash("md5").update(s).digest("hex");
export const uuid = (s) => md5(s).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
export const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
export const quantile = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]) : null; };
export const agent = new http.Agent({ keepAlive: true, maxSockets: 3000 });
export function ask(port, path, { method = "GET", body, headers = {}, jar, ip = "10.1.1.1", timeout = 30_000 } = {}) {
  return new Promise((done) => {
    const started = performance.now();
    const cookie = jar && Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
    const request = http.request({ agent, host: "127.0.0.1", port, path, method, headers: { host: `localhost:${port}`, "x-forwarded-for": ip, "accept-encoding": "identity", ...(cookie && { cookie }), ...(method !== "GET" && { origin: `http://localhost:${port}` }), ...(body && { "content-length": body.length }), ...headers } }, (response) => {
      const first = performance.now() - started, chunks = [];
      for (const line of response.headers["set-cookie"] ?? []) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(line); if (jar) { if (v && !/max-age=0/i.test(line)) jar[k] = v; else delete jar[k]; } }
      response.on("data", (c) => chunks.push(c));
      response.on("error", () => done({ status: 0, headers: {}, body: Buffer.alloc(0), ms: performance.now() - started }));
      response.on("end", () => done({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks), first, ms: performance.now() - started }));
    });
    request.setTimeout(timeout, () => request.destroy());
    request.on("error", (e) => done({ status: 0, error: e.code, headers: {}, body: Buffer.alloc(0), ms: performance.now() - started }));
    request.end(body);
  });
}
/** Fills in the sign-in form as a browser without JavaScript does, so the real action, limits and Supabase Auth take part. */
export async function signIn(port, n, ip = `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`) {
  const jar = {}, page = await ask(port, "/login", { jar, ip });
  const html = page.body.toString(), form = html.split("<form").find((f) => f.includes('name="password"')) ?? "", boundary = "----load" + md5(String(Math.random()));
  const unescape = (s) => s.replaceAll("&quot;", '"').replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
  const fields = [...form.split("</form>")[0].matchAll(/<input[^>]*type="hidden"[^>]*>/g)].map(([tag]) => [/name="([^"]*)"/.exec(tag)?.[1], unescape(/value="([^"]*)"/.exec(tag)?.[1] ?? "")]).filter(([k]) => k);
  fields.push(["email", `load${n}@example.com`], ["password", PASSWORD]);
  const body = Buffer.from(fields.map(([k, v]) => `--${boundary}\r\ncontent-disposition: form-data; name="${unescape(k)}"\r\n\r\n${v}\r\n`).join("") + `--${boundary}--\r\n`);
  const answer = await ask(port, "/login", { method: "POST", body, jar, ip, headers: { "content-type": `multipart/form-data; boundary=${boundary}` } });
  const signedIn = answer.status === 303 && Object.keys(jar).some((k) => k.includes("auth-token"));
  const text = answer.body.toString();
  return { jar, ip, n, ok: signedIn, ms: answer.ms, status: answer.status, reason: signedIn ? "" : (/Too many attempts|is incorrect|unavailable right now/.exec(text)?.[0] ?? `status ${answer.status}`) };
}
