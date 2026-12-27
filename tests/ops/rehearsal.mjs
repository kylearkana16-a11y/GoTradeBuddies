// P2K.8 rehearsal of backups, recovery and storage cleanup on synthetic records. A local server only.
//   REHEARSAL_URL=postgresql://postgres@127.0.0.1:5432/postgres node tests/ops/rehearsal.mjs            own database, stand-in for Storage
//   ... --stack   the running local Supabase stack (CI): its Auth tables and its real Storage server
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { isLoopback } from "../../scripts/ops/lib.mjs";
import { insert, seedWorkspace } from "../db/seed.ts";

const stack = process.argv.includes("--stack");
const server = new URL(process.env.REHEARSAL_URL);
assert(isLoopback(server.hostname), "a local server only");
const stamp = Date.now();
const urlOf = (database) => Object.assign(new URL(server), { pathname: `/${database}` }).href;
const client = async (url) => {
  const db = new pg.Client(url);
  await db.connect();
  await db.query("SET timezone = 'UTC'");
  return db;
};
const root = await client(server.href);
const source = stack ? server.pathname.slice(1) : `p2k8_source_${stamp}`;
const made = [];
const folder = mkdtempSync(join(tmpdir(), "tradeaxis-rehearsal-"));
const backups = join(folder, "backups");
const key = join(folder, "backup.key");
const wrongKey = join(folder, "wrong.key");
let db;
let standIn;
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const passed = (letter, text) => console.log(`PASS ${letter}  ${text}`);

/** The four Storage calls the scripts make, with the bookkeeping Supabase does in storage.objects. */
async function storageStandIn() {
  const objects = new Map();
  const slow = { ms: 0 };
  const http = createServer(async (request, response) => {
    const parts = [];
    for await (const part of request) parts.push(part);
    const body = Buffer.concat(parts);
    const name = decodeURIComponent(new URL(request.url, "http://x").pathname).replace(/^\/storage\/v1\/object\/workspace-files\/?/, "");
    const send = (status, value) => response.writeHead(status, { "content-type": Buffer.isBuffer(value) ? "application/octet-stream" : "application/json" }).end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
    if (request.method === "GET") {
      await new Promise((r) => setTimeout(r, slow.ms));
      return objects.has(name) ? send(200, objects.get(name)) : send(400, { statusCode: "404", error: "not_found", message: "Object not found" });
    }
    if (request.method === "DELETE") {
      const { prefixes } = JSON.parse(body);
      for (const p of prefixes) objects.delete(p);
      await db.query("DELETE FROM storage.objects WHERE name = ANY ($1)", [prefixes]);
      return send(200, prefixes.map((p) => ({ name: p })));
    }
    if (objects.has(name)) return send(400, { statusCode: "409", error: "Duplicate", message: "exists" });
    const start = body.indexOf("\r\n\r\n", body.indexOf('name=""')) + 4;
    const bytes = body.subarray(start, body.indexOf(`\r\n--${/boundary=(\S+)/.exec(request.headers["content-type"])[1]}`, start));
    objects.set(name, bytes);
    await db.query("INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('workspace-files', $1, jsonb_build_object('size', $2::int))", [name, bytes.length]);
    return send(200, { Key: name, Id: randomUUID() });
  });
  await new Promise((r) => http.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${http.address().port}`, slow, close: () => http.close() };
}

const env = () => ({ ...process.env, DIRECT_URL: urlOf(source), NEXT_PUBLIC_SUPABASE_URL: standIn?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: standIn ? "synthetic" : process.env.SUPABASE_SERVICE_ROLE_KEY, TRADEAXIS_BACKUP_KEY_FILE: key });
const tools = process.env.PG_TOOLS ? ["--tools", process.env.PG_TOOLS] : [];
/** Every line the scripts print, to check at the end that none holds anything private. */
let printed = "";
const run = (script, args, more = {}) =>
  new Promise((done) => execFile(process.execPath, [`scripts/ops/${script}.mjs`, ...args], { env: { ...env(), ...more } }, (error, stdout, stderr) => {
    printed += stdout + stderr;
    done({ code: error ? (error.code ?? 1) : 0, text: stdout + stderr });
  }));
const backup = (...args) => run("backup", [...args, ...tools]);
const finished = () => readdirSync(backups).filter((n) => /^tradeaxis-\d+T\d+Z$/.test(n)).sort();

try {
  if (!stack) {
    await root.query(`CREATE DATABASE ${source} ${process.env.REHEARSAL_TEMPLATE ? `TEMPLATE ${process.env.REHEARSAL_TEMPLATE}` : ""}`);
    made.push(source);
    if (!process.env.REHEARSAL_TEMPLATE) await new Promise((done, fail) => execFile(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: env() }, (e) => (e ? fail(e) : done())));
  }
  db = await client(urlOf(source));
  if (!stack) {
    await db.query(`CREATE SCHEMA auth; CREATE SCHEMA storage;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, encrypted_password text);
      CREATE TABLE auth.identities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id text NOT NULL, user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE, identity_data jsonb NOT NULL, provider text NOT NULL);
      CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users ON DELETE CASCADE);
      CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false);
      CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets, name text, metadata jsonb, created_at timestamptz DEFAULT now(), UNIQUE (bucket_id, name));
      INSERT INTO storage.buckets VALUES ('workspace-files', 'workspace-files')`);
    standIn = await storageStandIn();
  }
  const storage = createClient(env().NEXT_PUBLIC_SUPABASE_URL, env().SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage.from("workspace-files");
  const put = async (name, bytes) => assert.equal((await storage.upload(name, new Blob([bytes], { type: "image/png" }), { contentType: "image/png" })).error, null);
  const stored = async () => new Set((await db.query("SELECT name FROM storage.objects")).rows.map((r) => r.name));
  // The sign-in tests leave files of their own on the shared stack: what is unusable goes first, and the rest is the starting point.
  const foreign = { missing: 0, size: 0 };
  if (stack) {
    await db.query("SELECT app.ops_expire(200, false)");
    const slate = await run("cleanup", ["--manual"]);
    const found = JSON.parse(slate.text.match(/cleanup: (\{.*\})/)?.[1] ?? assert.fail(slate.text));
    console.log(`starting point: ${JSON.stringify(found)}`);
    Object.assign(foreign, { missing: found.readyWithoutObject, size: found.readyWithOtherSize });
  }
  const others = new Set((await db.query("SELECT o.name FROM storage.objects o JOIN app.files f ON f.object_key = o.name WHERE f.status = 'ready'")).rows.map((r) => r.name));

  // ---- Two synthetic users with one record of every kind and every state of a file
  const people = [];
  for (const tag of ["R8-A", "R8-B"]) {
    const s = await seedWorkspace(db, tag);
    await db.query("INSERT INTO auth.users (id, email, encrypted_password) VALUES ($1, $2, 'synthetic-hash')", [s.user, `${tag.toLowerCase()}@example.com`]);
    await db.query("INSERT INTO auth.identities (provider_id, user_id, identity_data, provider) VALUES ($1::text, $1::uuid, $2, 'email')", [s.user, { sub: s.user }]);
    people.push(s);
  }
  const bytesOf = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), randomBytes(400)]);
  const to = async (id, status, extra = "") => db.query(`UPDATE app.files SET status = '${status}', write_token_sha256 = NULL ${extra} WHERE id = $1`, [id]);
  const validating = (id, deadline) => db.query(`UPDATE app.files SET status = 'validating', write_token_sha256 = repeat('a', 64), upload_deadline = now() + $2::interval WHERE id = $1`, [id, deadline]);
  const ready = async (id, bytes) => {
    await db.query("UPDATE app.files SET sha256 = $2, byte_size = $3, validated_at = now(), status = 'ready', write_token_sha256 = NULL WHERE id = $1", [id, sha(bytes), bytes.length]);
  };
  const file = async (s, purpose = "journal") => {
    const row = { id: randomUUID(), workspace_id: s.workspace, purpose, object_key: `${s.workspace}/${purpose}/${randomUUID()}`, original_name: "private name.png", mime: "image/png", byte_size: 1000, uploaded_by: s.user };
    await insert(db, "files", row);
    return row;
  };
  const keep = new Set();
  const gone = new Set();
  const goneIds = [];
  for (const s of people) {
    for (const row of (await db.query("SELECT id, object_key FROM app.files WHERE workspace_id = $1", [s.workspace])).rows) {
      const bytes = bytesOf();
      await db.query("UPDATE app.files SET status = 'validating', write_token_sha256 = repeat('a', 64), upload_deadline = now() + interval '5 minutes' WHERE id = $1", [row.id]);
      await put(row.object_key, bytes);
      // Seeded with 10 bytes; a file is never larger than its reservation.
      await db.query("ALTER TABLE app.files DISABLE TRIGGER files_storage_quota");
      await ready(row.id, bytes);
      await db.query("ALTER TABLE app.files ENABLE TRIGGER files_storage_quota");
      keep.add(row.object_key);
    }
    const bad = async (status, reason) => {
      const f = await file(s);
      await validating(f.id, "-1 minute");
      await put(f.object_key, bytesOf());
      await to(f.id, status, reason ? `, failure_reason = '${reason}'` : "");
      gone.add(f.object_key);
      goneIds.push(f.id);
      return f;
    };
    await bad("failed", "write");
    await bad("deleting");
    await bad("rejected", "content");
    const profile = await file(s, "profile");
    await validating(profile.id, "5 minutes");
    const photo = bytesOf();
    await put(profile.object_key, photo);
    await ready(profile.id, photo);
    await db.query("UPDATE app.user_profiles SET photo_file_id = $2 WHERE id = $1", [s.user, profile.id]);
    keep.add(profile.object_key);
    // Abandoned an hour ago, interrupted, and both still going on.
    s.abandoned = await file(s);
    await db.query("UPDATE app.files SET created_at = now() - interval '2 hours' WHERE id = $1", [s.abandoned.id]);
    s.interrupted = await file(s);
    await validating(s.interrupted.id, "-1 minute");
    await put(s.interrupted.object_key, bytesOf());
    s.waiting = await file(s);
    s.writing = await file(s);
    await validating(s.writing.id, "4 minutes");
    await put(s.writing.object_key, bytesOf());
    keep.add(s.writing.object_key);
    // Marked for removal but, against every rule, still linked: the cleanup must not trust the state alone.
    s.linked = await file(s);
    await validating(s.linked.id, "-1 minute");
    await put(s.linked.object_key, bytesOf());
    await to(s.linked.id, "deleting");
    await insert(db, "journal_images", { workspace_id: s.workspace, trade_id: s.trade, file_id: s.linked.id, position: 5, category: "Entry", source: "upload" });
    keep.add(s.linked.object_key);
    s.orphan = `${s.workspace}/journal/${randomUUID()}`;
    await put(s.orphan, bytesOf());
    await db.query("UPDATE storage.objects SET created_at = now() - interval '2 days' WHERE name = $1", [s.orphan]);
    gone.add(s.orphan);
    s.recent = `${s.workspace}/journal/${randomUUID()}`;
    await put(s.recent, bytesOf());
    keep.add(s.recent);
  }

  // ---- Backup and recovery
  await run("backup", ["key", key]);
  await run("backup", ["key", wrongKey]);
  assert.notEqual((await backup("key", key)).code, 0, "a key is never overwritten");
  const off = await backup("create", backups);
  assert.match(off.text, /disabled/);
  const first = await backup("create", backups, "--manual");
  assert.equal(first.code, 0, first.text);
  const facts = JSON.parse(first.text.match(/backup: (\{.*\})/)[1]);
  const newest = join(backups, finished().at(-1));
  assert.equal((await backup("verify", newest)).code, 0);
  const target = `p2k8_restore_${stamp}`;
  await root.query(`CREATE DATABASE ${target}`);
  made.push(target);
  const restored = await backup("restore", newest, "--into", urlOf(target));
  assert.equal(restored.code, 0, restored.text);
  const copy = await client(urlOf(target));
  passed("A", `backup ${facts.tables} tables, ${facts.bytes} bytes, ${facts.ms} ms; ${restored.text.match(/restore: .*/)[0]}`);
  const users = (await copy.query("SELECT u.encrypted_password AS hash, i.provider FROM auth.users u JOIN auth.identities i ON i.user_id = u.id JOIN app.user_profiles p ON p.id = u.id WHERE u.id = ANY ($1)", [people.map((s) => s.user)])).rows;
  assert.deepEqual(users, [{ hash: "synthetic-hash", provider: "email" }, { hash: "synthetic-hash", provider: "email" }]);
  passed("B", "both sign-in accounts, their password hashes and identities are back and match their profiles");
  assert.equal((await copy.query("SELECT count(*)::int AS n FROM pg_class WHERE relnamespace = 'app'::regnamespace AND relkind = 'r' AND relrowsecurity")).rows[0].n, 45);
  await copy.end();
  assert.notEqual((await backup("restore", newest, "--into", urlOf(target))).code, 0, "never into a database that holds something");
  assert.notEqual((await backup("restore", newest, "--into", "postgresql://postgres:x@db.example.com/postgres")).code, 0, "never into a remote database");

  const lost = [...keep].filter((k) => !people.some((s) => [s.writing.object_key, s.linked.object_key, s.recent].includes(k)));
  assert.equal((await storage.remove(lost)).error, null);
  const back = await backup("files", newest);
  assert.equal(back.code, 0, back.text);
  assert.match(back.text, new RegExp(`"restored":${lost.length}\\b`));
  for (const s of people) {
    for (const row of (await db.query("SELECT object_key, sha256 FROM app.files WHERE workspace_id = $1 AND status = 'ready'", [s.workspace])).rows) {
      const { data } = await storage.download(row.object_key);
      assert.equal(sha(Buffer.from(await data.arrayBuffer())), row.sha256);
    }
  }
  passed("C", `${lost.length} private files removed from Storage and restored with their exact checksums`);

  assert.notEqual((await backup("verify", newest, "--key", wrongKey)).code, 0);
  const app = join(newest, "app.enc");
  const whole = readFileSync(app);
  const bent = Buffer.from(whole);
  bent[Math.floor(bent.length / 2)] ^= 1;
  writeFileSync(app, bent);
  const damaged = await backup("verify", newest);
  assert.notEqual(damaged.code, 0);
  assert.match(damaged.text, /app\.enc is damaged/);
  writeFileSync(app, whole.subarray(0, -100));
  assert.notEqual((await backup("verify", newest)).code, 0);
  writeFileSync(app, whole);
  const list = readFileSync(join(newest, "manifest.json"), "utf8");
  writeFileSync(join(newest, "manifest.json"), list.replace(/"lostFiles": 0/, '"lostFiles": 1'));
  assert.notEqual((await backup("verify", newest)).code, 0);
  writeFileSync(join(newest, "manifest.json"), list);
  const pool = join(backups, "files", readdirSync(join(backups, "files"))[0]);
  const good = readFileSync(pool);
  writeFileSync(pool, randomBytes(good.length));
  assert.notEqual((await backup("verify", newest)).code, 0);
  writeFileSync(pool, good);
  assert.equal((await backup("verify", newest)).code, 0);
  passed("D", "one changed bit, a cut file, a changed list, a replaced private file and a wrong key are each found");

  const child = spawn(process.execPath, ["scripts/ops/backup.mjs", "create", backups, "--manual", ...tools], { env: env(), stdio: "ignore" });
  const over = new Promise((r) => child.on("exit", r));
  for (let i = 0; i < 1_500 && !readdirSync(backups).some((n) => n.endsWith(".partial")); i++) await new Promise((r) => setTimeout(r, 10));
  child.kill("SIGKILL");
  await over;
  const partial = readdirSync(backups).filter((n) => n.endsWith(".partial"));
  assert.equal(partial.length, 1, "the interrupted backup is not finished");
  assert.notEqual((await backup("verify", join(backups, partial[0]))).code, 0);
  assert.equal((await backup("create", backups, "--manual")).code, 3, "its lock still holds");
  await db.query("UPDATE app.ops_jobs SET lease_until = now() - interval '1 second' WHERE job = 'backup'");
  const again = await backup("create", backups, "--manual");
  assert.equal(again.code, 0, again.text);
  assert.equal(readdirSync(backups).filter((n) => n.endsWith(".partial")).length, 0);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM app.ops_runs WHERE job = 'backup' AND status = 'abandoned'")).rows[0].n, 1);
  assert.match(again.text, /"copied":0/, "private files are copied once");
  passed("E", "a killed backup is never taken for a finished one; the next run records it, removes it and succeeds");
  // Names count seconds, and a small backup takes less than one: a name in use is never taken again.
  const taken = Array.from({ length: 8 }, (_, i) => join(backups, `tradeaxis-${new Date(Date.now() + i * 1_000).toISOString().replace(/[-:]|\.\d+/g, "")}`)).filter((p) => !existsSync(p));
  for (const p of taken) mkdirSync(join(p, "in-use"), { recursive: true });
  const next = await backup("create", backups, "--manual");
  assert.equal(next.code, 0, next.text);
  for (const p of taken) {
    assert.deepEqual(readdirSync(p), ["in-use"]);
    rmSync(p, { recursive: true });
  }
  const both = await Promise.all([backup("create", backups, "--manual"), backup("create", backups, "--manual")]);
  assert.deepEqual(both.map((b) => b.code).sort(), [0, 3], both.map((b) => b.text).join("\n"));
  passed("F", "of two backups started together one ran");
  assert.match((await backup("prune", backups)).text, /would remove/);
  assert.equal((await backup("prune", backups, "--apply")).code, 0);
  assert.equal(finished().length, 1, "the newest of the day stays");
  assert.equal((await backup("verify", join(backups, finished()[0]))).code, 0);

  // ---- Cleanup
  const quota = async (s) => (await db.query("SELECT stored + reserved AS used FROM app.storage_usage($1)", [s.workspace])).rows[0].used;
  const rowsOf = async (s) => (await db.query("SELECT count(*)::int AS n FROM app.trades WHERE workspace_id = $1", [s.workspace])).rows[0].n;
  const before = await stored();
  const dry = await run("cleanup", ["--dry"]);
  assert.equal(dry.code, foreign.missing + foreign.size ? 2 : 0, dry.text);
  assert.deepEqual(await stored(), before);
  const expired = (await db.query("SELECT app.ops_expire(200, false) AS r")).rows[0].r;
  assert(expired.files >= 4);
  for (const s of people) {
    gone.add(s.interrupted.object_key);
    goneIds.push(s.interrupted.id, s.abandoned.id);
  }
  const started = Date.now();
  const together = await Promise.all([run("cleanup", ["--manual", "--batch", "2"]), run("cleanup", ["--manual", "--batch", "2"])]);
  const ms = Date.now() - started;
  assert.equal(together.filter((r) => r.code === 3).length, 1, together.map((r) => r.text).join());
  const cleaned = JSON.parse(together.find((r) => r.code !== 3).text.match(/cleanup: (\{.*\})/)[1]);
  if (stack) assert(cleaned.files >= goneIds.length);
  else assert.equal(cleaned.files, goneIds.length);
  assert.equal(cleaned.orphans, 2);
  assert.deepEqual([cleaned.readyWithoutObject, cleaned.readyWithOtherSize, cleaned.failed], [foreign.missing, foreign.size, 0]);
  const now = await stored();
  for (const name of gone) assert(!now.has(name), "still stored");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM app.files WHERE id = ANY ($1)", [goneIds])).rows[0].n, 0);
  passed("G", `${cleaned.files} abandoned, failed and removed files and ${cleaned.orphans} orphans cleaned in ${ms} ms`);
  for (const name of [...keep, ...others]) assert(now.has(name), "a valid file is gone");
  passed("H", `${keep.size} files that are ready, being written, linked or recent are untouched`);
  for (const s of people) {
    assert.equal((await db.query("SELECT count(*)::int AS n FROM app.audit_events WHERE workspace_id = $1 AND action = 'file.cleaned'", [s.workspace])).rows[0].n, 5);
    assert.equal(await rowsOf(s), 1);
  }
  passed("I", "each workspace lost only its own unusable files, with one audit line each");
  const usage = await Promise.all(people.map(quota));
  for (const [i, s] of people.entries()) {
    const real = (await db.query("SELECT coalesce(sum(byte_size), 0)::text AS n FROM app.files WHERE workspace_id = $1 AND status IN ('ready', 'deleting', 'pending', 'validating')", [s.workspace])).rows[0].n;
    assert.equal(String(usage[i]), real);
  }
  passed("J", "the used quota equals the files that are left");
  const second = await run("cleanup", ["--manual"]);
  assert.equal(second.code, foreign.missing + foreign.size ? 2 : 0, second.text);
  assert.match(second.text, /"files":0,"bytes":0,"orphans":0/);
  assert.deepEqual(await stored(), now);
  passed("K", "two cleanups at once and one more afterwards remove nothing twice");
  const many = Array.from({ length: Math.max(25, Math.ceil(now.size / 8)) }, () => `${people[0].workspace}/journal/${randomUUID()}`);
  for (const name of many) await put(name, bytesOf());
  await db.query("UPDATE storage.objects SET created_at = now() - interval '2 days' WHERE name = ANY ($1)", [many]);
  const refused = await run("cleanup", ["--manual"]);
  assert.notEqual(refused.code, 0);
  assert.match(refused.text, /older database/);
  assert.equal((await stored()).size, now.size + many.length);
  passed("+", "with an older database behind newer files the cleanup removes nothing");

  // ---- The second copy (P2L.1-R), against the real Storage server only: a bucket of its own stands for the backup project
  if (stack) {
    const settings = join(folder, "offsite.env");
    const write = (more = "") => writeFileSync(settings, `OFFSITE_URL=${env().NEXT_PUBLIC_SUPABASE_URL}\nOFFSITE_SECRET_KEY=${env().SUPABASE_SERVICE_ROLE_KEY}\nOFFSITE_PUBLISHABLE_KEY=${process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}\n${more}`);
    write();
    const offsite = (...args) => run("offsite", [...args, "--to", settings, ...tools]);
    const good = async (...args) => {
      const r = await offsite(...args);
      assert.equal(r.code, 0, r.text);
      return r.text;
    };
    const place = createClient(env().NEXT_PUBLIC_SUPABASE_URL, env().SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage;
    const newestName = finished().at(-1);
    const local = join(backups, newestName);
    assert.match(await good("setup"), /made .*"public":false/);
    assert.match(await good("setup"), /found .*"public":false/);
    write("OFFSITE_LIMIT_MB=0.001\n");
    assert.match((await offsite("push", local)).text, /Nothing was uploaded/);
    write();
    const clean = readFileSync(join(local, "app.enc"));
    writeFileSync(join(local, "app.enc"), Buffer.from("PGDMP, readable"));
    assert.notEqual((await offsite("push", local)).code, 0, "a damaged or readable file never leaves");
    writeFileSync(join(local, "app.enc"), clean);
    writeFileSync(join(local, "backup.key"), readFileSync(key));
    assert.match((await offsite("push", local)).text, /not part of a backup/);
    rmSync(join(local, "backup.key"));
    assert.deepEqual((await place.from("private-backups").list("")).data, []);
    assert.match(await good("push", local), /"folder":"monthly"/);
    assert.match(await good("push", local), /"sent":0,/);
    assert.match(await good("check"), /reached nothing/);
    const pulled = join(folder, "pulled");
    await good("pull", "latest", pulled);
    assert.equal((await backup("verify", join(pulled, newestName))).code, 0);
    for (const name of readdirSync(local)) assert.equal(sha(readFileSync(join(pulled, newestName, name))), sha(readFileSync(join(local, name))));
    assert.notEqual((await offsite("pull", "latest", pulled)).code, 0, "never over an existing folder");
    const again = `p2l1r_restore_${stamp}`;
    await root.query(`CREATE DATABASE ${again}`);
    made.push(again);
    assert.equal((await backup("restore", join(pulled, newestName), "--into", urlOf(again))).code, 0);
    assert.match(await good("run", backups), /no new backup was made/);
    assert.match(await good("status"), /"monthly":1.*"withoutReceipt":0,"beyondRetention":0/);
    // Somebody exchanges an object: the next push says so and leaves it as it is.
    const bent = `monthly/${newestName}/auth.enc`;
    assert.equal((await place.from("private-backups").update(bent, new Blob(["x"], { type: "application/octet-stream" }), { contentType: "application/octet-stream" })).error, null);
    assert.match((await offsite("push", local)).text, /differ from the local ones/);
    const history = readFileSync(join(folder, "offsite-history.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.deepEqual(history.map((h) => (h.ok ? "ok" : h.code)), ["quota", "backup_verify_failed", "unknown_file", "ok", "ok", "differs"]);
    printed += JSON.stringify(history);
    assert(!printed.includes(env().SUPABASE_SERVICE_ROLE_KEY), "a key was printed");
    assert.equal((await place.emptyBucket("private-backups")).error, null);
    passed("R", "second copy: private bucket, no upload of readable, unknown or excess files, nothing sent twice, pulled back and restored, an exchanged object found");
  }

  const secret = readFileSync(key, "utf8").trim();
  for (const s of people) for (const word of [s.user, s.workspace, "synthetic-hash", "@example.com", "private name", secret]) assert(!printed.includes(word), "something private was printed");
  const saved = JSON.stringify((await db.query("SELECT * FROM app.ops_runs")).rows);
  assert(!people.some((s) => saved.includes(s.workspace)) && !saved.includes("@"));
  for (const name of readdirSync(join(backups, finished()[0]))) assert(!readFileSync(join(backups, finished()[0], name)).includes(people[0].workspace), `${name} is readable`);
  passed("Q", "no name, address, key or id in the output, the history or a backup file");
  if (stack) assert.equal((await storage.remove([...keep, ...many])).error, null);
} finally {
  await db?.end();
  standIn?.close();
  for (const name of made) await root.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await root.end();
  if (existsSync(folder)) rmSync(folder, { recursive: true, force: true });
}
