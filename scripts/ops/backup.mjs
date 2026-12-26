// P2K.8: encrypted backups of the database, the sign-in accounts, the private files and the migration history, and their recovery.
//
//   node scripts/ops/backup.mjs key     <file>                  makes a new backup key; without it no backup can ever be read
//   node scripts/ops/backup.mjs create  <root> [--manual]       one consistent backup; unfinished ones never look finished
//   node scripts/ops/backup.mjs verify  <backup>                checksums, signature and decryption of everything
//   node scripts/ops/backup.mjs restore <backup> --into <url>   into an EMPTY LOCAL database, then compares every table row by row
//   node scripts/ops/backup.mjs files   <backup> [--allow-remote]  uploads private files missing in Storage; never overwrites one
//   node scripts/ops/backup.mjs prune   <root> [--apply]        lists, or with --apply removes, what the retention no longer keeps
//
// Needs TRADEAXIS_BACKUP_KEY_FILE (or --key <file>), the PostgreSQL 17 client tools in PATH (or --tools <folder>), DIRECT_URL and, for create and
// files, the Storage settings. The database is only read. Every file is AES-256-GCM; nothing readable is written to the disk, and no address,
// key or password is printed. Keep the key apart from the backups. Guide: docs/backend/disaster-recovery.md.
import { execFileSync, spawn } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { closeSync, createReadStream, createWriteStream, existsSync, fsyncSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { asJob, BUCKET, connect, databaseAddress, flag, inLanes, installation, OpsError, option, supabaseCa, words } from "./lib.mjs";
import { kept } from "./retention.mjs";
import { redactSecrets } from "../redact.mjs";

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NAME = /^tradeaxis-\d{8}T\d{6}Z$/;
// Restored in this order. Passing counters (unlogged tables) are not part of a backup.
const PARTS = {
  "auth-schema": ["--schema-only", "--schema=auth"],
  auth: ["--data-only", "--table=auth.users", "--table=auth.identities", "--table=auth.mfa_factors"],
  app: ["--schema=app", "--no-unlogged-table-data"],
  "app-storage": ["--schema=app_storage"],
  "storage-schema": ["--schema-only", "--schema=storage"],
  "storage-data": ["--data-only", "--table=storage.buckets", "--table=storage.objects"],
};
const OUTSIDE = ["auth.users", "auth.identities", "auth.mfa_factors", "storage.buckets", "storage.objects"];

const [command, target] = words(["--into", "--key", "--tools"]);
if (!["key", "create", "verify", "restore", "files", "prune"].includes(command ?? "") || !target) throw new Error("Usage: node scripts/ops/backup.mjs key|create|verify|restore|files|prune <path>");
const path = resolve(target);
if ((path + sep).startsWith(REPOSITORY + sep)) throw new Error("Choose a place outside the repository.");

// ---- Keys and files

function keys() {
  const file = option("--key") ?? process.env.TRADEAXIS_BACKUP_KEY_FILE;
  if (!file || !existsSync(file)) throw new Error("The backup key file is missing. Set TRADEAXIS_BACKUP_KEY_FILE or --key.");
  if (dirname(resolve(file)) === path || (resolve(file) + sep).startsWith(path + sep)) throw new Error("Keep the key apart from the backups.");
  const master = Buffer.from(readFileSync(file, "utf8").trim(), "base64");
  if (master.length !== 32) throw new Error("The backup key file is damaged.");
  const derive = (use) => Buffer.from(hkdfSync("sha256", master, "tradeaxis-backup-1", use, 32));
  return { seal: derive("encrypt"), sign: derive("sign"), name: derive("name") };
}

/** Only this Windows or Unix user may open the folder. */
function restrict(folder) {
  if (process.platform !== "win32") return;
  execFileSync("icacls", [folder, "/inheritance:r", "/grant:r", `${process.env.USERDOMAIN}\\${process.env.USERNAME}:(OI)(CI)F`], { stdio: "ignore", windowsHide: true });
}

/** Encrypts a stream into a file: nonce, ciphertext, tag. `label` is bound to the content, so files cannot be exchanged. Returns size and checksum. */
async function seal(source, file, key, label) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce).setAAD(Buffer.from(label));
  const hash = createHash("sha256").update(nonce);
  let bytes = nonce.length;
  const tap = new Transform({
    transform(chunk, _, done) {
      hash.update(chunk);
      bytes += chunk.length;
      done(null, chunk);
    },
    flush(done) {
      const tag = cipher.getAuthTag();
      hash.update(tag);
      bytes += tag.length;
      done(null, tag);
    },
  });
  const out = createWriteStream(file, { mode: 0o600, flags: "wx" });
  out.write(nonce);
  await pipeline(source, cipher, tap, out);
  const handle = openSync(file, "r+");
  fsyncSync(handle);
  closeSync(handle);
  return { bytes, sha256: hash.digest("hex") };
}

/** Decrypts a file into `sink`. Throws when a single bit differs; what `sink` got before that must not be used. */
async function unseal(file, key, label, sink) {
  const size = statSync(file).size;
  if (size < 28) throw new OpsError("damaged", "A backup file is incomplete.");
  const [nonce, tag] = await Promise.all([slice(file, 0, 11), slice(file, size - 16, size - 1)]);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce).setAAD(Buffer.from(label)).setAuthTag(tag);
  try {
    await pipeline(size === 28 ? [] : createReadStream(file, { start: 12, end: size - 17 }), decipher, sink);
  } catch (error) {
    if (/authenticate/.test(error.message)) throw new OpsError("damaged", "A backup file is damaged, or the key is not the one it was made with.");
    throw error;
  }
}
async function slice(file, start, end) {
  const parts = [];
  for await (const part of createReadStream(file, { start, end })) parts.push(part);
  return Buffer.concat(parts);
}
async function unsealBytes(file, key, label) {
  const parts = [];
  await unseal(file, key, label, new Transform({
    transform(chunk, _, done) {
      parts.push(chunk);
      done();
    },
  }));
  return Buffer.concat(parts);
}
async function fileHash(file) {
  const hash = createHash("sha256");
  for await (const part of createReadStream(file)) hash.update(part);
  return hash.digest("hex");
}
const signature = (text, key) => createHmac("sha256", key).update(text).digest("hex");

/** The signed list of a finished backup, and the private part (tables, files) once decrypted. */
async function open(folder, k) {
  if (!NAME.test(folder.split(sep).at(-1))) throw new OpsError("unfinished", "This is not a finished backup.");
  const text = readFileSync(join(folder, "manifest.json"), "utf8");
  const signed = Buffer.from(readFileSync(join(folder, "manifest.sig"), "utf8").trim(), "hex");
  const expected = Buffer.from(signature(text, k.sign), "hex");
  if (signed.length !== expected.length || !timingSafeEqual(signed, expected)) throw new OpsError("damaged", "The backup's list was changed, or the key is not the one it was made with.");
  const manifest = JSON.parse(text);
  return { manifest, contents: async () => JSON.parse((await unsealBytes(join(folder, "contents.enc"), k.seal, `${manifest.id}/contents`)).toString("utf8")) };
}

// ---- The PostgreSQL tools

const tool = (name) => (option("--tools") ? join(option("--tools"), process.platform === "win32" ? `${name}.exe` : name) : name);
/** The address goes through the environment, so a password never appears in a process list. */
function toolEnv(address) {
  const env = { ...process.env, PGHOST: address.host, PGPORT: String(address.port), PGUSER: address.user, PGPASSWORD: address.password, PGDATABASE: address.database, PGCONNECT_TIMEOUT: "60" };
  if (address.local) return { env, done() {} };
  const folder = mkdtempSync(join(tmpdir(), "tradeaxis-ca-"));
  writeFileSync(join(folder, "ca.pem"), supabaseCa());
  return { env: { ...env, PGSSLMODE: "verify-full", PGSSLROOTCERT: join(folder, "ca.pem") }, done: () => rmSync(folder, { recursive: true, force: true }) };
}
function start(name, args, env, stdio) {
  const child = spawn(tool(name), args, { env, stdio, windowsHide: true });
  let message = "";
  child.stderr.on("data", (part) => (message = (message + part).slice(-2_000)));
  const ended = new Promise((done, fail) => {
    child.on("error", () => fail(new OpsError("tool_missing", `${name} was not found. Install the PostgreSQL 17 client tools or use --tools.`)));
    child.on("close", (code) => (code === 0 ? done() : fail(new OpsError(`${name}_failed`, `${name} failed: ${redactSecrets(message).split("\n").slice(0, 3).join(" ")}`))));
  });
  ended.catch(() => undefined);
  return { child, ended };
}

/** Rows and content of every saved table, independent of their order. */
async function fingerprints(db) {
  const { rows } = await db.query(`SELECT 'app.' || c.relname AS t FROM pg_class c WHERE c.relnamespace = 'app'::regnamespace AND c.relkind = 'r' AND c.relpersistence = 'p' ORDER BY 1`);
  const tables = {};
  for (const name of [...rows.map((r) => r.t), ...OUTSIDE]) {
    if (!(await db.query("SELECT to_regclass($1) IS NOT NULL AS there", [name])).rows[0].there) continue;
    const [row] = (await db.query(`SELECT count(*)::int AS rows, coalesce(md5(string_agg(h, '' ORDER BY h)), '-') AS md5 FROM (SELECT md5(t::text) AS h FROM ${name} t) x`)).rows;
    tables[name] = row;
  }
  return tables;
}
const differences = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((t) => a[t]?.rows !== b[t]?.rows || a[t]?.md5 !== b[t]?.md5);

// ---- Commands

async function create() {
  const k = keys();
  const { address, storage } = installation();
  mkdirSync(join(path, "files"), { recursive: true, mode: 0o700 });
  restrict(path);
  const db = await connect(address);
  // Its own connection holds the lock and the history, so the read-only snapshot below stays untouched.
  const control = await connect(address);
  try {
    const result = await asJob(control, "backup", { manual: flag("--manual"), dry: false }, async ({ locked, until }) => {
      const started = Date.now();
      // A run that was interrupted leaves `.partial`. With the lock held nobody else is writing one.
      for (const old of readdirSync(path).filter((n) => /^tradeaxis-\d{8}T\d{6}Z\.partial$/.test(n))) {
        if (locked || Date.now() - statSync(join(path, old)).mtimeMs > 6 * 3_600_000) rmSync(join(path, old), { recursive: true });
      }
      const nameNow = () => `tradeaxis-${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`;
      let id = nameNow();
      // A small backup takes less than a second: wait for a name of its own.
      while (existsSync(join(path, id))) {
        await new Promise((r) => setTimeout(r, 200));
        id = nameNow();
      }
      const work = join(path, `${id}.partial`);
      mkdirSync(work, { mode: 0o700 });
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const [{ snapshot }] = (await db.query("SELECT pg_export_snapshot() AS snapshot")).rows;
      const tables = await fingerprints(db);
      const parts = Object.entries(PARTS).filter(([name]) => name.startsWith("app") || Object.hasOwn(tables, name.startsWith("auth") ? "auth.users" : "storage.objects"));
      const files = {};
      const { env, done } = toolEnv(address);
      // Keeps the connection that owns the snapshot alive during a long dump.
      const alive = setInterval(() => db.query("SELECT 1").catch(() => undefined), 10_000);
      try {
        await inLanes(parts, 2, async ([name, args]) => {
          const kept = args.filter((a) => !a.startsWith("--table=") || Object.hasOwn(tables, a.slice(8)));
          const { child, ended } = start("pg_dump", ["--format=custom", `--snapshot=${snapshot}`, ...kept], env, ["ignore", "pipe", "pipe"]);
          files[`${name}.enc`] = await seal(child.stdout, join(work, `${name}.enc`), k.seal, `${id}/${name}`);
          await ended;
        });
      } finally {
        clearInterval(alive);
        done();
      }

      // Private files. One never changes once it is ready, so a copy made by an earlier backup is used again.
      const ready = (await db.query("SELECT id, object_key, mime, byte_size, sha256 FROM app.files WHERE status = 'ready' ORDER BY id")).rows;
      const objects = [];
      const missing = [];
      let copied = 0;
      await inLanes(ready, 4, async (file) => {
        if (Date.now() > until) throw new OpsError("timeout", "The private files took too long. The next run goes on from here.");
        const name = signature(`${file.object_key}:${file.sha256}`, k.name);
        const place = join(path, "files", name);
        if (!existsSync(place) || statSync(place).size !== file.byte_size + 28) {
          const { data } = await storage.download(file.object_key);
          const bytes = data && Buffer.from(await data.arrayBuffer());
          if (!bytes || createHash("sha256").update(bytes).digest("hex") !== file.sha256) {
            missing.push(file.id);
            return;
          }
          rmSync(`${place}.new`, { force: true });
          await seal([bytes], `${place}.new`, k.seal, `file/${name}`);
          renameSync(`${place}.new`, place);
          copied++;
        }
        objects.push({ name, key: file.object_key, mime: file.mime, size: file.byte_size, sha256: file.sha256 });
      });
      // Removed by its user while the backup ran: not a loss.
      const lost = missing.length ? (await control.query("SELECT count(*)::int AS n FROM app.files WHERE id = ANY ($1) AND status = 'ready'", [missing])).rows[0].n : 0;
      const migrations = (await db.query("SELECT migration_name, checksum FROM app._prisma_migrations WHERE finished_at IS NOT NULL ORDER BY 1")).rows;
      await db.query("ROLLBACK");

      files["contents.enc"] = await seal([Buffer.from(JSON.stringify({ tables, migrations, objects }))], join(work, "contents.enc"), k.seal, `${id}/contents`);
      const bytes = Object.values(files).reduce((n, f) => n + f.bytes, 0);
      const fileBytes = objects.reduce((n, o) => n + o.size, 0);
      const manifest = JSON.stringify({ format: "tradeaxis-backup-1", id, createdAt: new Date(started).toISOString(), files, privateFiles: objects.length, privateFileBytes: fileBytes, lostFiles: lost }, null, 2);
      writeFileSync(join(work, "manifest.json"), manifest, { mode: 0o600 });
      writeFileSync(join(work, "manifest.sig"), signature(manifest, k.sign), { mode: 0o600 });
      // From here on it counts as finished.
      renameSync(work, join(path, id));
      const facts = { id, tables: Object.keys(tables).length, bytes, privateFiles: objects.length, privateFileBytes: fileBytes, copied, lost, ms: Date.now() - started };
      console.log(`backup: ${JSON.stringify(facts)}`);
      if (lost) throw new OpsError("files_missing", `${lost} private files are damaged or missing in Storage. The backup holds everything else.`);
      return facts;
    });
    return result;
  } finally {
    await Promise.allSettled([db.end(), control.end()]);
  }
}

/** Checks a backup completely and returns its contents. */
async function verify(k) {
  const started = Date.now();
  const { manifest, contents } = await open(path, k);
  for (const [name, expected] of Object.entries(manifest.files)) {
    const file = join(path, name);
    if (!existsSync(file) || statSync(file).size !== expected.bytes || (await fileHash(file)) !== expected.sha256) throw new OpsError("damaged", `${name} is damaged or missing.`);
    // The checksum finds an accident; the tag also finds a file somebody replaced together with its checksum.
    await unseal(file, k.seal, `${manifest.id}/${name.slice(0, -4)}`, new Transform({ transform: (_, __, done) => done() }));
  }
  const inside = await contents();
  let damaged = 0;
  await inLanes(inside.objects, 4, async (o) => {
    try {
      const bytes = await unsealBytes(join(path, "..", "files", o.name), k.seal, `file/${o.name}`);
      if (createHash("sha256").update(bytes).digest("hex") !== o.sha256) damaged++;
    } catch {
      damaged++;
    }
  });
  if (damaged) throw new OpsError("damaged", `${damaged} of ${inside.objects.length} private files in the backup are damaged or missing.`);
  console.log(`verify: ${manifest.id} is complete: ${Object.keys(manifest.files).length} database files, ${inside.objects.length} private files, ${Date.now() - started} ms`);
  return { manifest, inside };
}

async function restore() {
  const k = keys();
  const into = databaseAddress(option("--into"), "--into");
  // Never over the official project: recovery goes into an empty local database first (docs/backend/disaster-recovery.md).
  if (!into.local) throw new Error("--into must be a database on this computer.");
  const { manifest, inside } = await verify(k);
  const started = Date.now();
  const db = await connect(into);
  try {
    const [{ used }] = (await db.query("SELECT count(*)::int AS used FROM pg_namespace WHERE nspname IN ('app', 'app_storage', 'auth', 'storage')")).rows;
    if (used) throw new Error("The database is not empty. Create a new one.");
    // Roles belong to the server, not to a backup. Here they only receive the permissions; none can sign in.
    for (const role of ["tradeaxis_app", "anon", "authenticated", "service_role", "authenticator", "supabase_admin", "supabase_auth_admin", "supabase_storage_admin", "dashboard_user"]) {
      await db.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role} NOLOGIN; END IF; END $$`);
    }
    const { env, done } = toolEnv(into);
    try {
      for (const name of Object.keys(PARTS).filter((n) => manifest.files[`${n}.enc`])) {
        const extra = name.endsWith("-schema") ? ["--no-privileges"] : [];
        // Supabase's own triggers must not run on recovered rows. References are still checked, and no superuser is needed.
        const named = PARTS[name].filter((a) => a.startsWith("--table=")).map((a) => a.slice(8));
        const quiet = (await db.query("SELECT t FROM unnest($1::text[]) t WHERE to_regclass(t) IS NOT NULL", [named])).rows.map((r) => r.t);
        for (const table of quiet) await db.query(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
        const { child, ended } = start("pg_restore", ["--no-owner", "--exit-on-error", ...extra, `--dbname=${into.database}`], env, ["pipe", "ignore", "pipe"]);
        await Promise.all([unseal(join(path, `${name}.enc`), k.seal, `${manifest.id}/${name}`, child.stdin).catch((error) => {
          // pg_restore stopping early closes its input; its own message says why.
          if (error.code !== "EPIPE" && error.code !== "EOF") throw error;
        }), ended]);
        for (const table of quiet) await db.query(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
      }
    } finally {
      done();
    }
    const wrong = differences(inside.tables, await fingerprints(db));
    if (wrong.length) throw new OpsError("differs", `Restored, but ${wrong.length} tables differ: ${wrong.join(", ")}`);
    const rows = Object.values(inside.tables).reduce((n, t) => n + t.rows, 0);
    console.log(`restore: ${Object.keys(inside.tables).length} tables with ${rows} rows are identical to the backup, ${inside.migrations.length} migrations, ${Date.now() - started} ms`);
  } finally {
    await db.end();
  }
}

/** Puts private files back into Storage. The database must hold their rows already. */
async function files() {
  const k = keys();
  const { address, storage, remote } = installation();
  if (remote && !flag("--allow-remote")) throw new Error("Restoring into a remote project needs --allow-remote.");
  const { inside } = await verify(k);
  const db = await connect(address);
  const counts = { restored: 0, present: 0, withoutRow: 0 };
  try {
    const rows = new Map((await db.query("SELECT object_key, sha256 FROM app.files WHERE status = 'ready'")).rows.map((r) => [r.object_key, r.sha256]));
    const stored = new Set((await db.query("SELECT name FROM storage.objects WHERE bucket_id = $1", [BUCKET])).rows.map((r) => r.name));
    await inLanes(inside.objects, 4, async (o) => {
      if (rows.get(o.key) !== o.sha256) counts.withoutRow++;
      else if (stored.has(o.key)) counts.present++;
      else {
        const bytes = await unsealBytes(join(path, "..", "files", o.name), k.seal, `file/${o.name}`);
        const { error } = await storage.upload(o.key, new Blob([bytes], { type: o.mime }), { upsert: false, contentType: o.mime });
        if (error) throw new OpsError("upload_failed", `One private file could not be uploaded (${error.statusCode ?? error.name}).`);
        const { data } = await storage.download(o.key);
        if (!data || createHash("sha256").update(Buffer.from(await data.arrayBuffer())).digest("hex") !== o.sha256) throw new OpsError("differs", "One restored private file differs from the backup.");
        counts.restored++;
      }
    });
    console.log(`files: ${JSON.stringify(counts)}`);
  } finally {
    await db.end();
  }
}

async function prune() {
  const k = keys();
  const apply = flag("--apply");
  const names = readdirSync(path).filter((n) => NAME.test(n));
  if (!names.length) return console.log("prune: no backup here.");
  const keep = kept(names);
  // A backup that cannot be read could be the last good one that names a private file, or a sign that the key is wrong: nothing is removed then.
  const needed = new Set();
  for (const name of keep) for (const o of (await (await open(join(path, name), k)).contents()).objects) needed.add(o.name);
  const old = names.filter((n) => !keep.has(n));
  const unused = readdirSync(join(path, "files")).filter((n) => /^[0-9a-f]{64}$/.test(n) && !needed.has(n) && Date.now() - statSync(join(path, "files", n)).mtimeMs > 86_400_000);
  if (apply) {
    for (const name of old) rmSync(join(path, name), { recursive: true });
    for (const name of unused) rmSync(join(path, "files", name));
  }
  console.log(`prune: keeps ${keep.size} backups; ${apply ? "removed" : "would remove"} ${old.length} backups and ${unused.length} private file copies`);
}

if (command === "key") {
  if (existsSync(path)) throw new Error("This file exists already. A key is never overwritten.");
  writeFileSync(path, `${randomBytes(32).toString("base64")}\n`, { mode: 0o600, flag: "wx" });
  if (process.platform === "win32") execFileSync("icacls", [path, "/inheritance:r", "/grant:r", `${process.env.USERDOMAIN}\\${process.env.USERNAME}:F`], { stdio: "ignore", windowsHide: true });
  console.log("key: made. Keep a second copy in a password manager: without it every backup is lost.");
} else if (command === "verify") await verify(keys());
else await { create, restore, files, prune }[command]();
