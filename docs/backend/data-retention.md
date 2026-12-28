# Data retention policy (DRAFT, P2K.8)

**Draft for the owner and for legal review. Nothing here is active: no snapshot is deleted today.** The public draft for users is `/legal/data-retention` (`docs/legal/README.md`).

**Owner decision 2026-12-27:** automatic snapshot deletion stays disabled. All trading records, detailed snapshots, journal entries and files are kept. Retention saves
little money today, and accurate history comes first. The periods below are a design, not a plan with a date.

| Data | Kept | State |
|---|---|---|
| Detailed snapshots from synchronization | 7 days, then whole days are removed | Built, switched off |
| Hourly summaries | 90 days | Built, switched off |
| Daily summaries (reporting time zone) | Long-term | Built, switched off |
| Snapshots of an import or a manual entry, and the newest day of each account | Long-term | Never removed |
| Closed trades, deals, ledger entries, journal, strategies, certificates | Until the user deletes them or the account | Unchanged |
| Private files in use | The same | Unchanged |
| Unfinished, refused or removed uploads | Until the next cleanup after their deadline | Built, switched off |
| Stored objects without a record | At least 1 day | Built, switched off |
| Monitoring figures / closed alerts | 400 / 180 days | Without user, address or account |
| Encrypted backups | 7 daily, 5 weekly, 12 monthly | Proposal |

## What a summary keeps

First, last, lowest and highest balance and equity, the times of the equity extremes, the largest fall in money and in percent with both of its values, floating result, margin, credit, the
number of snapshots, first and last time, period, time zone and source. The largest fall over any run of whole periods can be computed exactly from them, because each
one keeps its own fall, high and low.

## What is lost

- **The points in between.** After 7 days a curve has one step an hour, after 90 days one a day. A fall between two moments *inside* one hour or day is no longer visible.
- A changed reporting time zone does not redraw old days, and days at the change can overlap. Today only `Asia/Manila` is allowed.
- **A fall that nobody recorded cannot be found later.** Snapshots are at most one every 5 minutes, so equity drawdown is a lower bound before and after summarizing.

No financial figure is computed from snapshot history: analytics, reports and the ledger use trades and records, and an account's balance uses its newest snapshot, which stays.
A future equity chart must read details and summaries together.

## Before it is switched on

1. Owner approval of this policy, and its text in the Privacy Policy.
2. A verified backup, then the `rollup` job for at least a week, and its summaries compared with the details.
3. The dry run of `retention` looked at. Then the database owner sets `ops_settings.snapshot_deletion`; until then the database itself refuses (`TX010`).

Removed details come back only from a backup. The rollback of the P2K.8 migration refuses once details were removed.
