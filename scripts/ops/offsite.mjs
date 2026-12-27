// P2L.1-R: copies finished encrypted backups to a place of their own: a private bucket of the dedicated backup project, never the main project.
//
//   node scripts/ops/offsite.mjs setup                     makes the private bucket if it is missing; never changes an existing one
//   node scripts/ops/offsite.mjs check                     proves that the public key, and no key at all, reach nothing
//   node scripts/ops/offsite.mjs push   <backup>           verifies, uploads what is missing, downloads it again and compares every checksum
//   node scripts/ops/offsite.mjs pull   <name|latest> <new root>   brings a backup back; then `backup.mjs verify` and `restore`
//   node scripts/ops/offsite.mjs status                    space used, limit, copies, age of the newest one, what the retention would let go
//   node scripts/ops/offsite.mjs run    <root>             the daily work: `backup.mjs create`, then push. Does nothing while the backup job is off
//
// Needs TRADEAXIS_OFFSITE_FILE (or --to <file>): a file outside the repository with OFFSITE_URL, OFFSITE_SECRET_KEY, and optionally
// OFFSITE_PUBLISHABLE_KEY (for check), OFFSITE_BUCKET and OFFSITE_LIMIT_MB. push and run also need the backup key, as backup.mjs does; pull and
// status do not. Only encrypted files leave this computer. Nothing is ever overwritten or deleted there: removal is an owner decision that is not
// built. Every push is written to offsite-history.jsonl beside the settings file. Guide: docs/backend/disaster-recovery.md, "Second copy".
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv } from "../local-env.mjs";
import { parseSecretUrl } from "../redact.mjs";
import { inLanes, isLoopback, option, OpsError, words } from "./lib.mjs";
import { createdAt, KEEP, placeOf } from "./retention.mjs";

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NAME = /^tradeaxis-\d{8}T\d{6}Z$/;
const PART = /^([a-z-]+\.enc|manifest\.(json|sig))$/;
const TIERS = ["daily", "weekly", "monthly"];
const TYPE = "application/octet-stream";
const FILE_LIMIT = 50 * 1024 * 1024; // the largest object of a Free project
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

const [command, target, place] = words(["--to", "--key", "--tools"]);
const COMMANDS = { setup, check, push: () => push(resolve(target)), pull, status, run };
if (!Object.hasOwn(COMMANDS, command ?? "") || (["push", "pull", "run"].includes(command) && !target) || (command === "pull" && !place)) throw new Error("Usage: node scripts/ops/offsite.mjs setup | check | push <backup> | pull <name|latest> <new folder> | status | run <root>");

// ---- The destination

loadLocalEnv();
const settingsFile = option("--to") ?? process.env.TRADEAXIS_OFFSITE_FILE;
if (!settingsFile || !existsSync(settingsFile)) throw new Error("The off-site settings file is missing. Set TRADEAXIS_OFFSITE_FILE or --to.");
if ((resolve(settingsFile) + sep).startsWith(REPOSITORY + sep)) throw new Error("Keep the off-site settings outside the repository.");
const settings = parseEnv(readFileSync(settingsFile, "utf8"));
const address = parseSecretUrl("OFFSITE_URL", settings.OFFSITE_URL);
if (!settings.OFFSITE_SECRET_KEY) throw new Error("OFFSITE_SECRET_KEY is missing.");
const main = process.env.NEXT_PUBLIC_SUPABASE_URL;
// A copy inside the main project is lost together with it.
if (main && URL.canParse(main) && new URL(main).hostname === address.hostname && !isLoopback(address.hostname)) throw new Error("The off-site copy must not go to the main project.");
const BUCKET = settings.OFFSITE_BUCKET || "private-backups";
const LIMIT = Number(settings.OFFSITE_LIMIT_MB || 1000) * 1_000_000; // Free: 1 GB of files
if (!(LIMIT > 0)) throw new Error("OFFSITE_LIMIT_MB must be a number.");
const storageAs = (key) => createClient(address.origin, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
const admin = storageAs(settings.OFFSITE_SECRET_KEY);
const bucket = admin.from(BUCKET);
const must = ({ data, error }, code) => {
  if (error) throw new OpsError(code, `Off-site storage: ${code} (${error.statusCode ?? error.status ?? error.name}).`);
  return data;
};

/** Every object below `prefix`: path and size. */
async function objects(prefix = "") {
  const found = [];
  for (let offset = 0; ; offset += 1000) {
    const page = must(await bucket.list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } }), "list_failed");
    for (const entry of page) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id) found.push({ path, size: entry.metadata?.size ?? 0 });
      else found.push(...(await objects(path)));
    }
    if (page.length < 1000) return found;
  }
}
/** Name -> tier of every backup whose list and signature arrived. They are sent last, so an interrupted copy never counts. */
const copies = (all) => new Map(all.filter((o) => o.path.endsWith("/manifest.sig")).map((o) => o.path.split("/")).filter(([tier, name]) => TIERS.includes(tier) && NAME.test(name)).map(([tier, name]) => [name, tier]));
const total = (all) => all.reduce((n, o) => n + o.size, 0);
async function fetched(path) {
  return Buffer.from(await must(await bucket.download(path), "download_failed").arrayBuffer());
}

// ---- What may leave this computer

/** Values that must never be inside an uploaded file, whatever its name says. */
function secrets() {
  const e = process.env;
  const file = option("--key") ?? e.TRADEAXIS_BACKUP_KEY_FILE;
  const key = file && existsSync(file) ? readFileSync(file, "utf8").trim() : null;
  const password = (url) => (url && URL.canParse(url) ? decodeURIComponent(new URL(url).password) : null);
  return [key, key && Buffer.from(key, "base64"), settings.OFFSITE_SECRET_KEY, e.SUPABASE_SERVICE_ROLE_KEY, password(e.DIRECT_URL), password(e.DATABASE_URL), "PRIVATE KEY-----"].filter((s) => s && s.length >= 8);
}
function guarded(file, hidden) {
  const bytes = readFileSync(file);
  if (bytes.subarray(0, 5).toString("latin1") === "PGDMP") throw new OpsError("not_encrypted", `${basename(file)} is not encrypted.`);
  if (hidden.some((s) => bytes.includes(s))) throw new OpsError("holds_secret", `${basename(file)} holds a key or password.`);
  if (bytes.length > FILE_LIMIT) throw new OpsError("too_large", `${basename(file)} is larger than one object may be.`);
  return bytes;
}
/** backup.mjs with the same --key and --tools. Its checks are the only ones that know the encryption. */
function backup(...args) {
  const same = ["--key", "--tools"].flatMap((o) => (option(o) ? [o, option(o)] : []));
  return new Promise((done, fail) => execFile(process.execPath, [join(REPOSITORY, "scripts/ops/backup.mjs"), ...args, ...same], { windowsHide: true }, (error, stdout, stderr) => {
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    if (error) fail(new OpsError(`backup_${args[0]}_failed`, `backup.mjs ${args[0]} failed.`));
    else done();
  }));
}
const record = (line) => appendFileSync(join(dirname(resolve(settingsFile)), "offsite-history.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), project: address.hostname.split(".")[0], ...line })}\n`, { mode: 0o600 });

// ---- Commands

async function setup() {
  const there = must(await admin.listBuckets(), "list_failed").find((b) => b.id === BUCKET);
  if (!there) must(await admin.createBucket(BUCKET, { public: false, fileSizeLimit: FILE_LIMIT, allowedMimeTypes: [TYPE] }), "bucket_failed");
  const b = must(await admin.getBucket(BUCKET), "bucket_failed");
  if (b.public) throw new OpsError("bucket_public", "The bucket is public. Make it private before anything is copied.");
  console.log(`setup: ${there ? "found" : "made"} ${JSON.stringify({ bucket: b.id, public: b.public, fileSizeLimit: b.file_size_limit, types: b.allowed_mime_types })}`);
}

/** Only a refusal, or an empty answer to a list, counts: an answer that cannot be read is a failure. */
async function check() {
  const all = await objects();
  const name = all[0]?.path;
  if (!name) throw new Error("Copy a backup first: without an object a refusal proves nothing.");
  if (must(await admin.getBucket(BUCKET), "bucket_failed").public) throw new OpsError("bucket_public", "The bucket is public.");
  if (!settings.OFFSITE_PUBLISHABLE_KEY) throw new Error("OFFSITE_PUBLISHABLE_KEY is missing.");
  const open = [];
  const probe = `verification/probe-${Date.now()}`;
  const body = () => new Blob(["x"], { type: TYPE });
  const s = storageAs(settings.OFFSITE_PUBLISHABLE_KEY);
  const f = s.from(BUCKET);
  const attempts = {
    buckets: () => s.listBuckets(), list: () => f.list("daily"), listAll: () => f.list(""), download: () => f.download(name), sign: () => f.createSignedUrl(name, 60),
    signUpload: () => f.createSignedUploadUrl(probe), upload: () => f.upload(probe, body(), { contentType: TYPE }), overwrite: () => f.update(name, body(), { contentType: TYPE }),
    copy: () => f.copy(name, probe), move: () => f.move(name, probe), remove: () => f.remove([name]), makePublic: () => s.updateBucket(BUCKET, { public: true }),
  };
  for (const [what, attempt] of Object.entries(attempts)) {
    const { data, error } = await attempt();
    if (!error && !(Array.isArray(data) && data.length === 0)) open.push(what);
  }
  for (const path of [`object/public/${BUCKET}/${name}`, `object/${BUCKET}/${name}`, `object/authenticated/${BUCKET}/${name}`]) if ((await fetch(`${address.origin}/storage/v1/${path}`)).ok) open.push(path.split("/")[1]);
  const after = await objects();
  if (after.length !== all.length || total(after) !== total(all) || must(await admin.getBucket(BUCKET), "bucket_failed").public) open.push("something changed");
  if (open.length) throw new OpsError("not_private", `Reachable without the secret key: ${open.join(", ")}.`);
  console.log(`check: ${Object.keys(attempts).length} attempts with the public key and 3 without any key reached nothing; ${all.length} objects unchanged`);
}

async function push(folder) {
  const started = Date.now();
  const name = basename(folder);
  try {
    if (!NAME.test(name)) throw new OpsError("unfinished", "This is not a finished backup.");
    await backup("verify", folder);
    if (must(await admin.getBucket(BUCKET), "bucket_failed").public) throw new OpsError("bucket_public", "The bucket is public.");
    const hidden = secrets();
    const parts = readdirSync(folder).sort((a, b) => a.startsWith("manifest") - b.startsWith("manifest") || (a < b ? -1 : 1));
    if (parts.some((p) => !PART.test(p))) throw new OpsError("unknown_file", "The backup folder holds a file that is not part of a backup.");
    const all = await objects();
    const known = copies(all);
    // Decided once: a copy that was interrupted goes on in the folder it began in.
    const tier = known.get(name) ?? all.find((o) => o.path.split("/")[1] === name)?.path.split("/")[0] ?? placeOf(name, known);
    const pool = join(dirname(folder), "files");
    const wanted = [...(existsSync(pool) ? readdirSync(pool).filter((n) => /^[0-9a-f]{64}$/.test(n)).map((n) => ({ file: join(pool, n), path: `files/${n}` })) : []), ...parts.map((p) => ({ file: join(folder, p), path: `${tier}/${name}/${p}` }))];
    const sizes = new Map(all.map((o) => [o.path, o.size]));
    const missing = wanted.filter((w) => !sizes.has(w.path));
    const bytes = missing.map((w) => guarded(w.file, hidden).length).reduce((a, b) => a + b, 0);
    const used = total(all);
    if (used + bytes > LIMIT * 0.95) throw new OpsError("quota", `${Math.round((used + bytes) / 1e6)} MB would be used of ${LIMIT / 1e6} MB. Nothing was uploaded.`);
    const upload = async (w) => {
      const { error } = await bucket.upload(w.path, new Blob([guarded(w.file, hidden)], { type: TYPE }), { upsert: false, contentType: TYPE, cacheControl: "0" });
      // Another run was faster: the comparison below decides.
      if (error && !/exists|duplicate/i.test(error.message)) must({ error }, "upload_failed");
    };
    await inLanes(missing.filter((w) => !w.path.includes("/manifest.")), 4, upload);
    for (const w of missing.filter((m) => m.path.includes("/manifest."))) await upload(w);
    // The backup itself is read back every time; a private file only when it is new.
    const compare = wanted.filter((w) => !w.path.startsWith("files/") || !sizes.has(w.path));
    const different = [];
    await inLanes(compare, 4, async (w) => {
      if (sha(await fetched(w.path)) !== sha(readFileSync(w.file))) different.push(w.path);
    });
    if (different.length) throw new OpsError("differs", `${different.length} uploaded files differ from the local ones: ${different.join(", ")}`);
    const manifest = sha(readFileSync(join(folder, "manifest.json")));
    const receipt = `verification/${name}.json`;
    if (!sizes.has(receipt)) {
      const text = JSON.stringify({ backup: name, folder: tier, manifestSha256: manifest, files: parts.length, checked: compare.length, verifiedAt: new Date().toISOString() });
      const { error } = await bucket.upload(receipt, new Blob([text], { type: TYPE }), { upsert: false, contentType: TYPE, cacheControl: "0" });
      if (error && !/exists|duplicate/i.test(error.message)) must({ error }, "upload_failed");
    }
    const facts = { backup: name, folder: tier, sent: missing.length, sentBytes: bytes, present: wanted.length - missing.length, compared: compare.length, usedBytes: total(await objects()), limitBytes: LIMIT, ms: Date.now() - started };
    record({ ok: true, ...facts, manifestSha256: manifest });
    console.log(`push: ${JSON.stringify(facts)}`);
    if (facts.usedBytes > LIMIT * 0.8) console.error(`WARNING: more than 80 % of the off-site space is used.`);
  } catch (error) {
    record({ ok: false, backup: name, code: error instanceof OpsError ? error.code : "failed" });
    throw error;
  }
}

async function pull() {
  const root = resolve(place);
  if ((root + sep).startsWith(REPOSITORY + sep)) throw new Error("Choose a place outside the repository.");
  if (existsSync(root)) throw new Error("Choose a new folder: nothing is overwritten.");
  const all = await objects();
  const known = copies(all);
  const name = target === "latest" ? [...known.keys()].sort().at(-1) : target;
  if (!known.has(name)) throw new Error("There is no such finished backup off-site.");
  const from = `${known.get(name)}/${name}/`;
  // Names come from a remote place: only the known forms become a path here.
  const wanted = all.filter((o) => (o.path.startsWith(from) && PART.test(o.path.slice(from.length))) || /^files\/[0-9a-f]{64}$/.test(o.path));
  mkdirSync(join(root, name), { recursive: true, mode: 0o700 });
  mkdirSync(join(root, "files"), { mode: 0o700 });
  await inLanes(wanted, 4, async (o) => writeFileSync(o.path.startsWith("files/") ? join(root, "files", basename(o.path)) : join(root, name, basename(o.path)), await fetched(o.path), { mode: 0o600, flag: "wx" }));
  console.log(`pull: ${name}, ${wanted.length} files, ${total(wanted)} bytes. Now: backup.mjs verify ${join(root, name)}`);
}

async function status() {
  const all = await objects();
  const known = copies(all);
  const names = [...known.keys()].sort();
  const newest = names.at(-1);
  const old = Object.entries(KEEP).flatMap(([tier, count]) => names.filter((n) => known.get(n) === tier).reverse().slice(count));
  const used = total(all);
  const perTier = Object.fromEntries([...TIERS, "verification", "files"].map((t) => [t, total(all.filter((o) => o.path.startsWith(`${t}/`)))]));
  console.log(`status: ${JSON.stringify({ usedBytes: used, limitBytes: LIMIT, usedPercent: Math.round((used / LIMIT) * 10_000) / 100, objects: all.length, bytes: perTier, backups: Object.fromEntries(TIERS.map((t) => [t, names.filter((n) => known.get(n) === t).length])), newest: newest ?? null, newestAgeHours: newest ? Math.round((Date.now() - createdAt(newest)) / 360_000) / 10 : null, withoutReceipt: names.filter((n) => !all.some((o) => o.path === `verification/${n}.json`)).length, beyondRetention: old.length })}`);
  if (used > LIMIT * 0.8) {
    console.error("WARNING: more than 80 % of the off-site space is used.");
    process.exitCode = 2;
  }
}

async function run() {
  const root = resolve(target);
  const finished = () => (existsSync(root) ? readdirSync(root).filter((n) => NAME.test(n)).sort() : []);
  const before = new Set(finished());
  try {
    await backup("create", root);
  } catch (error) {
    record({ ok: false, code: error.code });
    throw error;
  }
  const made = finished().filter((n) => !before.has(n)).at(-1);
  if (made) await push(join(root, made));
  else console.log("run: no new backup was made, so nothing was copied.");
}

await COMMANDS[command]();
