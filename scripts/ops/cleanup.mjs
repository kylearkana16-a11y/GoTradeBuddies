// P2K.8: removes stored private files that nobody can reach any more, in every workspace. The app cleans up for the signed-in user; this also
// covers workspaces whose user never returns. The app has no key that could do it.
//
//   node scripts/ops/cleanup.mjs [--dry] [--manual] [--batch 100]
//
// Removes: objects of rows in a cleanup state (rejected, failed, expired, deleting) whose write deadline has passed, then those rows; and objects
// that have had no row for a day. Never a `ready`, `pending` or `validating` file, and never one a record still points at. Reports, without
// changing anything, ready files whose object is missing or has another size. Run it again at any time: what is done stays done.
import { asJob, BUCKET, connect, flag, installation, OpsError, option } from "./lib.mjs";

const dry = flag("--dry");
const batch = Number(option("--batch") ?? 100);
if (!Number.isInteger(batch) || batch < 1 || batch > 500) throw new Error("--batch must be between 1 and 500.");
/** More orphans than this, and more than a tenth of everything stored: the database is probably older than the files. Nothing is removed then. */
const SUSPICIOUS = 20;

const CLEANABLE = `f.status IN ('rejected', 'failed', 'expired', 'deleting') AND (f.upload_deadline IS NULL OR f.upload_deadline < now())
  AND NOT EXISTS (SELECT 1 FROM app.journal_images x WHERE x.file_id = f.id) AND NOT EXISTS (SELECT 1 FROM app.strategy_images x WHERE x.file_id = f.id)
  AND NOT EXISTS (SELECT 1 FROM app.certificates x WHERE x.file_id = f.id) AND NOT EXISTS (SELECT 1 FROM app.ledger_entries x WHERE x.receipt_file_id = f.id)
  AND NOT EXISTS (SELECT 1 FROM app.user_profiles x WHERE x.photo_file_id = f.id)`;
const ORPHANS = `FROM storage.objects o WHERE o.bucket_id = '${BUCKET}' AND o.created_at < now() - interval '1 day'
  AND NOT EXISTS (SELECT 1 FROM app.files f WHERE f.bucket = o.bucket_id AND f.object_key = o.name)`;

const { address, storage } = installation();
const db = await connect(address);
const one = async (sql, values) => (await db.query(sql, values)).rows[0];

/** Removes exactly these objects and asks the database, which Storage updates, that they are gone. Returns the names still there. */
async function remove(names) {
  if (!names.length) return new Set();
  const { error } = await storage.remove(names);
  if (error) throw new OpsError("storage_failed", `Storage refused or could not be reached (${error.statusCode ?? error.name}). Nothing was forgotten: the next run tries again.`);
  return new Set((await db.query("SELECT name FROM storage.objects WHERE bucket_id = $1 AND name = ANY ($2)", [BUCKET, names])).rows.map((r) => r.name));
}

try {
  const result = await asJob(db, "storage_cleanup", { manual: flag("--manual") || dry, dry }, async ({ until }) => {
    const counts = { files: 0, bytes: 0, orphans: 0, failed: 0, more: false };
    // 1. Rows in a cleanup state: the object first, the row only once the object is gone.
    let after = "00000000-0000-0000-0000-000000000000";
    for (;;) {
      const { rows } = await db.query(`SELECT f.id, f.object_key FROM app.files f WHERE f.id > $1 AND ${CLEANABLE} ORDER BY f.id LIMIT $2`, [after, batch]);
      if (!rows.length) break;
      after = rows.at(-1).id;
      if (dry) {
        counts.files += rows.length;
        continue;
      }
      const left = await remove(rows.map((r) => r.object_key));
      const gone = rows.filter((r) => !left.has(r.object_key)).map((r) => r.id);
      // The states are checked once more in the statement that deletes. Its audit line names the file, never its content or place.
      const done = await one(`WITH gone AS (DELETE FROM app.files f WHERE f.id = ANY ($1) AND ${CLEANABLE} RETURNING f.id, f.workspace_id, f.status, f.byte_size),
        noted AS (INSERT INTO app.audit_events (workspace_id, actor_type, action, entity_type, entity_id, changes)
          SELECT g.workspace_id, 'system', 'file.cleaned', 'file', g.id, jsonb_build_object('state', g.status) FROM gone g)
        SELECT count(*)::int AS files, coalesce(sum(byte_size), 0)::bigint AS bytes FROM gone`, [gone]);
      counts.files += done.files;
      counts.bytes += Number(done.bytes);
      counts.failed += rows.length - done.files;
      if (Date.now() > until) {
        counts.more = true;
        break;
      }
    }

    // 2. Objects without a row.
    const seen = await one(`SELECT (SELECT count(*)::int ${ORPHANS}) AS orphans, (SELECT count(*)::int FROM storage.objects WHERE bucket_id = '${BUCKET}') AS objects`);
    if (seen.orphans > SUSPICIOUS && seen.orphans > seen.objects / 10 && !flag("--many-orphans")) {
      throw new OpsError("many_orphans", `${seen.orphans} of ${seen.objects} stored files have no row. Was an older database restored? Nothing of them was removed; check first, then use --many-orphans.`);
    }
    if (dry) counts.orphans = seen.orphans;
    else {
      for (let tries = 0; tries < 1_000 && Date.now() < until; tries++) {
        const { rows } = await db.query(`SELECT o.name ${ORPHANS} ORDER BY o.created_at LIMIT $1`, [batch]);
        if (!rows.length) break;
        const left = await remove(rows.map((r) => r.name));
        counts.orphans += rows.length - left.size;
        counts.failed += left.size;
        if (left.size) break;
      }
    }

    // 3. The quota counts rows, so it is right exactly when rows and objects agree.
    const check = await one(`SELECT count(*) FILTER (WHERE o.id IS NULL)::int AS missing, count(*) FILTER (WHERE (o.metadata ->> 'size')::bigint <> f.byte_size)::int AS size,
      count(*)::int AS ready FROM app.files f LEFT JOIN storage.objects o ON o.bucket_id = f.bucket AND o.name = f.object_key WHERE f.status = 'ready'`);
    return { ...counts, ready: check.ready, readyWithoutObject: check.missing, readyWithOtherSize: check.size };
  });
  if (result) console.log(`cleanup${dry ? " (dry run, nothing changed)" : ""}: ${JSON.stringify(result)}`);
  if (result && (result.failed || result.readyWithoutObject || result.readyWithOtherSize)) process.exitCode = 2;
} finally {
  await db.end();
}
