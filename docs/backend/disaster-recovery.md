# Disaster recovery (P2K.8)

How TradeAxis is backed up and brought back. The tools are built and rehearsed, also with a real
backup of the official project (2026-12-27); **no schedule is active, and nothing was bought**.
They run on an administrator's computer, never in the app: the app holds neither the service role key nor the database owner's password.

## Recommended targets

The owner proposed the public testing column on 2026-12-27 (24 hours, 4 hours). It is met only once daily backups run (`operations.md`, "Proposed settings").

| | Public testing | Before the first paying user |
|---|---|---|
| Recovery point (records that may be lost) | 24 hours: one backup a day | Minutes: Supabase point-in-time recovery, a paid add-on. Check the price first |
| Recovery time | 4 hours, by hand | 1 hour, practised every quarter |
| Kept | 7 daily, 5 weekly, 12 monthly (`scripts/ops/retention.mjs`) | The same, once legal review accepts it |
| Copies | This computer and the backup project ("Second copy" below) | The same |

A deleted user's records stay in older backups until those expire: at most 12 months. The privacy text must say so, or fewer backups are kept.

## What a backup holds

`backup.mjs create` takes the database parts from one exported snapshot, so they belong together:

- the `app` schema with the migration history, `app_storage`, and the Storage structure and list;
- sign-in accounts: users with password hashes, identities and second factors. Not sessions: everybody signs in again;
- every ready private file, copied once and shared by later backups.

Each file is encrypted with AES-256-GCM and has a SHA-256 checksum. The list of files is signed, so a changed, missing or exchanged file is found. A backup counts as finished only
after its last step. Passing counters and live pictures (unlogged tables) are left out.

## Setting up (once, after approval)

```bash
node scripts/ops/backup.mjs key <file outside the repository>     # then set TRADEAXIS_BACKUP_KEY_FILE to it
```

**Without this key no backup can ever be read.** Keep one copy in a password manager and one offline, never beside the backups.

Check a second copy by using it: `node scripts/ops/backup.mjs verify <one backup> --key <the copy>`. For the connector release key compare `Get-FileHash` of both files. The owner makes these copies; no script writes a key anywhere else.

## Every day

```bash
node scripts/ops/backup.mjs create <backup folder>      # refused while the backup job is off; --manual runs it once
node scripts/ops/backup.mjs verify <one backup>         # checksums, signature, decryption
node scripts/ops/backup.mjs prune  <backup folder>      # lists what is no longer kept; --apply removes it
```

Result, size and duration are recorded in `app.ops_runs`; while the job is on, a missing backup opens a critical alert after two days. The computer must be on at the chosen time.

## Second copy (P2L.1-R)

| | Main | Backup |
|---|---|---|
| Project | `srrkstlurqsajqsikcwm` | `owzfenmgdeymqmgvzcud` |
| Role | Database, sign-in, private files | Encrypted backups only. Never a replacement for the main one |
| Reached by | App (restricted role), operator | Operator only, with its own secret key |

The private bucket `private-backups` takes objects of up to 50 MB and has no policy, so only the project's secret key reads or writes it.

| Folder | Holds | Keep (proposed) |
|---|---|---|
| `monthly/` | The first backup of a month | 12, subject to privacy review |
| `weekly/` | The first of any other week | 5 |
| `daily/` | Every other one | 7 |
| `verification/` | One receipt for each copy that was read back and compared | With its backup |
| `files/` | Private files, each once, shared by all backups | While a backup names it |

Each backup is stored once. **Nothing is ever deleted there**: `status` only counts what the proposal would let go.

```bash
# offsite.env, outside the repository, readable by the operator only: OFFSITE_URL, OFFSITE_SECRET_KEY, OFFSITE_PUBLISHABLE_KEY, OFFSITE_BUCKET, OFFSITE_LIMIT_MB
# TRADEAXIS_OFFSITE_FILE names that file.
node scripts/ops/offsite.mjs push   <backup>              # verify, upload what is missing, read back, compare SHA-256
node scripts/ops/offsite.mjs check                        # the public key and no key reach nothing
node scripts/ops/offsite.mjs status                       # space, age of the newest copy; exit code 2 above 80 % of the limit
node scripts/ops/offsite.mjs pull   latest <new folder>   # then backup.mjs verify and restore
node scripts/ops/offsite.mjs run    <backup folder>       # daily: create and push; does nothing while the backup job is off
```

- Another place is another settings file. The main project is refused as a destination.
- A push above 95 % of the limit is refused before anything is sent. Every push, good or failed, is one line in `offsite-history.jsonl` beside the settings file. A failed push does **not** raise an
  alert in the app; a scheduler sees the exit code.
- To activate later, after approval: enable the `backup` job, then let Windows Task Scheduler start `run` once a day. Neither is done.
- **The key is not restricted to one bucket.** Supabase has no such key, so the project of its own is the limit: this key opens nothing in the main project, and the main project's keys open nothing here.
- **Free plan:** 1 GB of files, 50 MB for each, and a project without activity for a week is paused. Until a daily run exists, push or run `status` weekly and check in the dashboard that the project is active; a paused one must
  be resumed there before a recovery. No price change: $0 a month.
- **Shared risk:** both projects belong to one Supabase account and organization, in one region (eu-west-1). Losing that account loses both. The copy on the owner's computer is the only one outside Supabase; an offline copy remains
  recommended.
- The backup key is never stored there. **If this computer is lost before the key is copied elsewhere, the second copy is unreadable.**

## Recovery

0. If this computer is lost: install Node.js, the PostgreSQL 17 tools and this repository, write `offsite.env` with a key from the backup project's dashboard, `pull latest`, and use the protected copy of the backup key.
1. Stop the app, so that nothing writes. Do not delete the damaged project.
2. `verify` the newest backup. If it fails, take the one before.
3. `restore <backup> --into <empty local database>`. It refuses any other target and compares every table with the backup row by row.
4. Look at the restored records locally: accounts, trades, ledger totals, newest dates.
5. **Owner decision:** repair the project or create a new one. Restoring into Supabase is a manual, approved step and is **not rehearsed**: the script refuses remote databases on purpose.
6. `files <backup> --allow-remote` uploads private files that are missing. It never overwrites one.
7. Restrict the role again (`npm run db:app-role`), check `operations.md`, "Verify", then start the app.
8. In a restored database the backup job reads "busy" for up to two hours after the backup began: the backup was taken while its own run held the lock. It clears itself; the next run records the old one as abandoned.
9. Do not run `cleanup.mjs` until the database and the files are from the same time. It also stops by itself when it finds unusually many unknown files.
10. If credentials may have leaked, rotate them before the app starts again.

| Case | What to do |
|---|---|
| One user deleted something by mistake | Restore locally and copy those records after approval; never roll back everybody |
| A migration went wrong | Return the app to the version before, then the rehearsed rollback in `TradeAxis-backups` |
| Private files lost, database intact | Steps 2 and 6 |
| A backup was interrupted | Nothing: the next run records and removes the unfinished one |
| Backup key lost | Old backups are lost. Make a new key and a new backup at once |

## Rehearsal

`node tests/ops/rehearsal.mjs` (own database, stand-in for Storage) and in CI `--stack` (Supabase's own Auth tables and Storage server). It covers backup, restore, sign-in accounts,
files, corruption, interruption, two runs at once and cleanup. With `--stack` it also covers the second copy: refusals, upload, reading back, restore and an exchanged object. Results: `implementation-plan.md`, "P2K.8".
