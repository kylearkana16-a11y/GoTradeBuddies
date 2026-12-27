// P2K.8: what the operator scripts share. They run on the owner's computer (or a private worker) with administrative credentials; the app has none
// of them. Guide: docs/backend/operations.md, "Background jobs (P2K.8)".
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { loadLocalEnv } from "../local-env.mjs";
import { exitWithRedactedError, parseSecretUrl, redactSecrets } from "../redact.mjs";

process.on("uncaughtException", exitWithRedactedError);
process.on("unhandledRejection", exitWithRedactedError);

export const BUCKET = "workspace-files";
export const isLoopback = (host) => ["127.0.0.1", "localhost", "[::1]"].includes(host);
/** A failure with a code that may be saved: never a message, which could name a record. */
export class OpsError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function option(name) {
  const at = process.argv.indexOf(name);
  return at < 0 ? undefined : process.argv[at + 1];
}
export const flag = (name) => process.argv.includes(name);
/** The words of the command line that are neither an option nor its value. `valued`: options that take a value. */
export const words = (valued) => process.argv.slice(2).filter((w, i, all) => !w.startsWith("--") && !valued.includes(all[i - 1]));

/** The Supabase certificate the app pins, for a database that is not on this computer. */
export const supabaseCa = () => {
  const source = readFileSync(new URL("../../src/server/supabase-ca.ts", import.meta.url), "utf8");
  return source.slice(source.indexOf("-----BEGIN"), source.lastIndexOf("-----") + 5);
};

export function databaseAddress(value, name = "DIRECT_URL") {
  const url = parseSecretUrl(name, value);
  return {
    host: url.hostname, port: Number(url.port) || 5432, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)) || "postgres", local: isLoopback(url.hostname),
  };
}
export async function connect(address) {
  const { local, ...rest } = address;
  const db = new pg.Client({ ...rest, ssl: local ? undefined : { ca: supabaseCa(), rejectUnauthorized: true }, keepAlive: true, connectionTimeoutMillis: 60_000 });
  // A lost connection must end the run as a recorded failure, not as an unhandled event.
  db.on("error", (error) => console.error(`database connection: ${redactSecrets(error.message)}`));
  await db.connect();
  await db.query("SET timezone = 'UTC'");
  return db;
}

/** The settings of the installation: DIRECT_URL for the database, the project address and its service key for Storage. */
export function installation() {
  loadLocalEnv();
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, DIRECT_URL } = process.env;
  const address = databaseAddress(DIRECT_URL);
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.");
  const project = new URL(url).hostname;
  if (isLoopback(project) !== address.local) throw new Error("The database and Storage must both be local or both be remote.");
  if (!address.local && !`${address.host} ${address.user}`.includes(project.split(".")[0])) throw new Error("The database and Storage belong to different projects.");
  return { address, remote: !address.local, storage: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from(BUCKET) };
}

/**
 * Runs `work` as the background job `job`: one run at a time on every computer and server, with its result or a code in the history. A database
 * without the job tables (before the P2K.8 migration) runs it unrecorded.
 */
export async function asJob(db, job, { manual, dry }, work) {
  const [{ ready }] = (await db.query("SELECT to_regclass('app.ops_jobs') IS NOT NULL AS ready")).rows;
  if (!ready) {
    console.log("The job tables are not there yet: this run is not recorded and has no lock.");
    return work({ until: Date.now() + 600_000, locked: false });
  }
  const [{ outcome, run, seconds }] = (await db.query("SELECT * FROM app.ops_begin($1, $2, $3)", [job, manual ? "manual" : "schedule", dry])).rows;
  if (outcome !== "started") {
    console.log(`${job}: ${outcome}. Nothing was done.${outcome === "disabled" ? " Its schedule is off; --manual starts it once." : ""}`);
    if (outcome === "busy") process.exitCode = 3;
    return null;
  }
  const end = (succeeded, result, code) => db.query("SELECT app.ops_end($1, $2, $3, $4) AS held", [run, succeeded, JSON.stringify(result), code]);
  try {
    const result = await work({ until: Date.now() + seconds * 800, locked: true });
    if (!(await end(true, result, null)).rows[0].held) throw new OpsError("lost_lock", `${job} took longer than its ${seconds} seconds, so another run may have started.`);
    return result;
  } catch (error) {
    const code = error instanceof OpsError ? error.code : /^[A-Za-z0-9_.:-]{1,60}$/.test(error?.code ?? "") ? error.code : "failed";
    await end(false, {}, code).catch(() => console.error("The failure could not be recorded."));
    throw error;
  }
}

/** Runs `work` for every item, at most `lanes` at a time. */
export async function inLanes(items, lanes, work) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(lanes, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}
