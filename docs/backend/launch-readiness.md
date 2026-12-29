# Launch readiness (consolidated by P2L-LEGAL-FINALIZATION, 2026-12-29)

**Result: not ready for public registration.** The hosted app is live at gotradebuddies.vercel.app for the owner, with registration closed in the app and in Supabase. What blocks the launch is mostly
outside the code. A finished review is not an approval. The detailed security assessment is private and not in this repository.

## Consolidated launch checklist

**Mandatory** items must be done before registration opens. "Accept" means that the owner may accept the risk in writing instead.

| # | Area | State on 2026-12-29, with evidence | Remaining action | Who | Mandatory |
|---|---|---|---|---|---|
| 1 | Legal approval | Eight drafts, none in force. `legalGaps()` lists every gap, and the server refuses to open registration while one is left (`tests/unit/legal`) | Qualified review of `docs/legal/review-package.html`, answers to its questions, final versions with a date, the owner's approval | Reviewer, owner | Yes |
| 2 | Actual operator | **Not known.** "Gotradebuddies" is the brand, not a person or a registered business; the app does not accept it as the operator | Name the individual or the registered business, with the contact details the reviewer asks for, and a person accountable for data protection | Owner | Yes |
| 3 | Business registration | **Pending.** Nothing claims a registration | Ask the reviewer which registration (DTI or SEC), permits and tax registration are needed before free testing and before sales | Owner, reviewer | As the reviewer decides; before any sale in any case |
| 4 | Email delivery | Supabase hands messages to Gmail. **No receipt is confirmed:** the reset message of 2026-12-28 05:08 UTC was never used and has expired. Codes and links that are expired, replaced, wrong or used are refused (local stack) | The check with the owner at the mailbox: `security.md`, "Mailbox check". Then an address outside Gmail, and the move to Resend's free plan. **Deferred by the owner 2026-12-29 until further approval:** sender domain, Resend activation, real mailbox verification (`security.md`, "Resend setup") | Owner | Yes |
| 5 | Hosting plan | Vercel Hobby, for personal and non-commercial use; Supabase Free, which pauses idle projects and makes no backups | Decide on Vercel Pro ($20) and Supabase Pro ($25 a month, list prices). Nothing was bought | Owner | Yes, decision |
| 6 | Backup retention and recovery | Encrypted backups by hand, restored locally, second copy in a separate Supabase project. No schedule, no retention period, no protected key copies, no rehearsal into a hosted project | Decide the period (proposal: 7 daily, 5 weekly, 12 monthly), store key copies away from the PC and have them tested, approve a daily run and a hosted rehearsal | Owner | Yes |
| 7 | Credential rotation | **Not done**, plan ready. The owner deferred it on 2026-12-27 for the restricted app | Rotate in the written order (`security.md`, "Credential rotation"), each old credential proved refused | Owner, with support | Yes (CRITICAL) |
| 8 | Registration safeguards | Closed in the app and in Supabase (checked 2026-12-29: sign-ups off, anonymous off). Limits, bot check, consents and isolation are built and tested | Choose hosted Auth limits, verify Turnstile on the real address, two-factor and malware scan: build or accept, alerts that reach a person | Owner | Yes; two-factor and scan: accept |
| 9 | Real MT5 verification | **Pending.** Synthetic tests only | "Owner checklist (real market)" below, with an open market | Owner | Yes |
| 10 | Production owner acceptance | **Pending** for P2J, P2K.2 to P2K.9 and the P2L releases | Sign in on the public address and go through the checks; accept or refuse each phase | Owner | Yes |

Order: 4, 2 and 1 can start today and do not depend on each other. 6 comes before 7. 8, 9 and 10 follow on the hosted app. Opening registration is a separate approval at the very end.

Commercial billing is not part of this launch. It also needs a refund policy, prices with taxes, a payment provider and Phase 3, which is on hold.

CRITICAL blocks deployment to the public. HIGH blocks public access. MEDIUM is weighed before access. LOW is a documented improvement.

## Launch gates in detail

Matrix of P2K.10. Where it differs from the checklist above, the checklist counts.

| Gate | Status | Severity | Evidence | Remaining action | Owner approval |
|---|---|---|---|---|---|
| Credential rotation | **Open**, plan ready (P2L.1) | CRITICAL | `security.md`, incident record and "Credential rotation" | Owner approves the private plan; then `postgres`, `tradeaxis_app`, new API keys, legacy keys off, legacy JWT secret revoked | Yes |
| Security findings | Passed, with the open gates below | HIGH | All P2K.1 findings reviewed again; suites below | Close the gates of this table | For accepted risks |
| Database security | Passed | | Row security on every table, exact grant list, fixed functions: `tests/db/isolation`, `permissions`, `schema` | Compare the catalog again after rotation | No |
| Authentication | Built, closed | HIGH | `tests/auth`, `tests/auth-public` against a real local Auth server | Choose the hosted Auth limits for the expected number of users and verify them on the real host | Yes |
| Two-factor | Prepared only | MEDIUM | `security.md` | Accept the risk or have it built | Yes |
| Legal and consent system | **Full drafts, not reviewed** | HIGH | Consent record, version register, export and deletion also for whoever refuses, and the closed gate are tested (`tests/unit/legal`, `tests/auth-public`) | Operator, qualified review, backup period: `docs/legal/README.md` | Yes |
| Financial integrity | Passed (synthetic) | | "Financial results" below | Owner compares one real account with MT5 | No |
| MT5 accuracy | Passed (synthetic) | HIGH | 105+ connector tests, 28 installer checks, load test | Real-market test, below | Owner takes part |
| Performance | Passed up to 10,000 trades; slower above | MEDIUM | "Large workspaces" below | Decide on server-side calculation when real users pass about 20,000 trades | Later |
| Scalability | Passed locally up to 1,000 synthetic users | HIGH | "Load test" below | Repeat on the real host before opening registration | With P2L |
| Connector distribution | Signed updates built, nothing published | HIGH | `connector-distribution.md` | Host, production key, production build, offline key copy | Yes |
| Code signing | **Open** | HIGH | `code-signing.md` | Publisher name and certificate | Purchase |
| SMTP | **Open** | HIGH | Gmail, 10 messages an hour | Sender with enough capacity; delivery test to outside addresses | Yes, maybe a purchase |
| CAPTCHA | Built, off | HIGH | `tests/auth-public/bot-check` | Approve the free Turnstile widget and create it for the final address | Yes |
| Backups | Built and rehearsed, again on 2026-12-27 (P2L.1); not scheduled | HIGH | `tests/ops`, `disaster-recovery.md`, backup log in `operations.md` | Computer or service that runs daily, protected copies of the key. Second place: done (P2L.1-R) | Yes |
| Hosted disaster recovery | **Never rehearsed** | HIGH | Local rehearsal only | Restore into a second Supabase project | Yes, maybe a cost |
| Monitoring | Built, off | HIGH | `tests/db/operations` | Switch the jobs on, uptime check, a way to reach the founder | Yes |
| Budget controls | Built, off | MEDIUM | `tests/db/operations`, test P | Set the monthly budget and the host's own spend limit | Yes |
| Production configuration | Live since 2026-12-27, registration closed | HIGH | `release-management.md`, "Release log" | Check body limit and stream length on the host | Yes |
| Uploaded files | No malware scan | MEDIUM | Type, header, size and hash are checked; files are private and never executed | Accept, or approve a scanner | Yes |
| Trading day | Always Asia/Manila | MEDIUM | `database-schema.md` | Decide before users in other zones join: a later change redraws their days | Yes |
| Real-market testing | **Pending** | HIGH | None can be produced without the owner | Checklist below | Owner takes part |
| Owner acceptance | **Pending** | HIGH | P2J, P2K.2 to P2K.9 (`implementation-plan.md`, "Exact next task") | Checklist below | Yes |

## Acceptance tests

"Synthetic" means passed with invented data on a disposable stack.

| Test | Result | Where |
|---|---|---|
| A Authentication security | Synthetic | `tests/auth/auth`, `tests/auth-public` |
| B Session and device revocation | Synthetic | `public-accounts`, `connector`, `desktop-connector`, `live-shared` |
| C Workspace isolation | Synthetic | `tests/db/isolation` (every table), `live-shared`, load test: 0 foreign events |
| D Private storage isolation | Synthetic | `tests/auth/storage-policies`, `tests/db/files` |
| E Unauthorized API access | Synthetic | `tests/auth`, `tests/db/abuse` |
| F Rate limits | Synthetic; hosted Auth limits blocked until P2L | `tests/db/usage`, `abuse` |
| G Malicious reports | Synthetic | `tests/unit` (hostile files), `tests/db/imports` |
| H Financial reconciliation | Synthetic | Below, `tests/db/acceptance` |
| I Real and Demo apart | Synthetic | `tests/db/acceptance`, `ledger` |
| J Currency conversion | Synthetic | Below, `tests/db/currency`, `fx-auto` |
| K Duplicate trades | Synthetic | `tests/db/imports`, `connector`, load test |
| L Synchronization accuracy | Synthetic; **owner** for a real market | `tests/db/connector`, `connector-desktop/tests` |
| M Several terminals | Synthetic; **owner** for real ones | `tests/db/desktop-connector`, `connector-desktop/tests` |
| N Offline recovery | Synthetic | `tests/db/adaptive-sync`, `connector-desktop/tests` |
| O Pause and resume | Synthetic | `tests/db/live`, `captures` |
| P Update signature | Synthetic | `connector-desktop/tests/test_release.py` |
| Q Installation and rollback | Synthetic (Windows Server 2025, owner's PC); **owner** for the update | CI "Connector installer tests" |
| R Large histories | Synthetic, slow above 50,000 trades | Below |
| S Many users | Synthetic, local only | Below |
| T Backup and recovery | Synthetic; hosted recovery **blocked** | CI database job, `tests/ops` |
| U Storage cleanup | Synthetic | `tests/ops` |
| V Monitoring access | Synthetic | `tests/db/operations`, test O |
| W Budget alerts | Synthetic; delivery to a person **not built** | `tests/db/operations`, test P |
| X Responsive dashboard | Passed | `tests/e2e`: every route, three widths, both themes |
| Y Privacy and export | Synthetic | `public-accounts` |
| Z Complete regression | Passed in CI | The 10 checks of PR #61 |

## Financial results

Recalculated by separate code that shares nothing with the app:

- Trading figures in whole cents at 1,000 / 10,000 / 50,000 / 100,000 trades (net, gross, win rate, profit factor, realized R, best, fees, drawdown, months, weeks, strategies): 0 differences.
- Money of 400 random workspaces in six currencies (expenses, payouts in parts, returned and mistaken receipts, refunds, transfers, ROI, margin, missing and inverse rates, yen): 5,600 figures, 0 differences.
- Broker time to trading day over two years in six zones and the New York close clock, with 20 skipped and 20 repeated hours: 77,014 times, 0 differences.
- The faster calculations of this phase against the earlier ones: 50,410 results on 450 random workspaces, identical. **No formula changed.**

## Large workspaces

GitHub runner, 4 cores, app, database and Chrome on one machine. Seconds until the page is ready and the browser is idle; five accounts with a recorded balance.

| Trades | Overview before / now | Journal | Analytics | Calendar | Reports | Server answer |
|---|---|---|---|---|---|---|
| 1,000 | 0.6 / 0.7 | 0.2 / 0.2 | 0.4 / 0.4 | 0.2 / 0.2 | 0.2 / 0.2 | 0.1 / 0.1 |
| 10,000 | 2.2 / 1.1 | 0.7 / 0.8 | 4.6 / 1.0 | 1.2 / 0.7 | 1.3 / 0.7 | 0.4 / 0.3 |
| 50,000 | 12.5 / 3.7 | 4.0 / 3.1 | 36.5 / 4.0 | 6.8 / 3.1 | 6.2 / 3.2 | 2.3 / 1.6 |
| 100,000 | 21.3 / 7.5 | 8.0 / 6.7 | not ready after 55 / 7.6 | not reached / 7.1 | not reached / 6.6 | 4.3 / 3.3 |

- Accounts (Account Details) and Strategies: 6.7 and 6.6 s at 100,000 trades, 0.6 s at 10,000. On the owner's busy PC the earlier version could not load 100,000 trades at all (15 s limit of a transaction).

- Causes of the slowness before: some calculations went through all trades again for every day, and every trade passed through the database library one object at a time.
- What remains: every full page load reads and sends the whole history, about 0.66 KB a trade from the database and 0.75 KB a trade to the browser before compression. The fix would be to
  calculate on the server, which is a larger change and not needed at today's sizes.
- The same reads explain a slow first opening for long histories. Live figures themselves then arrive within 2 s with a position open, or at the next message (up to 15 s, 60 s with nothing open), as designed.

## Load test

`tests/load`, workflow `load.yml`. Three `next start` processes, PostgreSQL and Supabase Auth and Storage on one 4-core GitHub runner. 70 % of users have one account, 20 % three, 10 % eight; half have eight open
positions; one in ten has the dashboard open and moves between pages; some import a report or upload an image. 75 s measured after 25 s of start.

| Users | Accounts | Pages open | Requests a second | Page p50 / p95 | Live message p50 / p95 | Synchronization p50 / p95 | Price to page p50 / p95 | Told to wait | Trade events stored | Processor | Database transactions a second | App memory, 3 processes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 10 | 21 | 3 | 2 | 66 / 104 ms | 7 / 12 ms | 21 / 40 ms | 250 / 911 ms | 0 | 4 of 4 | 3 % | 9 | 788 MB |
| 50 | 105 | 5 | 6 | 58 / 105 | 7 / 11 | 19 / 67 | 564 / 848 | 0 | 20 of 20 | 5 % | 17 | 860 |
| 100 | 210 | 10 | 12 | 47 / 118 | 6 / 13 | 18 / 155 | 273 / 950 | 0 | 42 of 42 | 7 % | 33 | 924 |
| 200 | 420 | 20 | 23 | 43 / 115 | 6 / 14 | 16 / 301 | 249 / 924 | 0 | 84 of 84 | 11 % | 60 | 935 |
| 300 | 630 | 30 | 35 | 43 / 89 | 6 / 20 | 24 / 542 | 283 / 967 | 0 | 126 of 126 | 17 % | 90 | 955 |
| 500 | 1,050 | 50 | 59 | 38 / 75 | 5 / 21 | 95 / 1,173 | 251 / 946 | 5 (0.4 %) | 210 of 210 | 21 % | 145 | 1,598 |
| 1,000 | 2,100 | 100 | 117 | 36 / 117 | 5 / 21 | 23 / 1,111 | 266 / 942 | 161 (6.5 %) | 420 of 420 | 35 % | 281 | 2,177 |

- Every trade event arrived once. No page received an event of another workspace. No error other than "busy, try again", which the server gives on purpose during a start burst; the connector waits and repeats.
- The pool of 5 connections a process was fully open from 100 users on; at most 10 of 15 were working at one time, and nothing waited for a lock.
- Sign-in at the same moment: 50 of 50 within 1.9 s. Of 200, 139 within 4.9 s and 61 were asked to try again, because the small local Auth server was overloaded.
- **One hour with 100 users:** 42,401 requests, 0 failed; response times stayed flat (page p95 50 ms, synchronization 18 ms); 42 of 42 trade events once; the database grew by 2.8 MB. Memory per process went from
  about 380 MB after 5 minutes to 445 MB after 60, by 1 to 3 MB in the last 10 minutes. Whether it levels off completely needs a longer run on the real host.
- **Not measured:** 24 hours (a GitHub job ends after 6 hours, and the owner's PC has too little free memory), more than 1,000 users, a hosted database, real network distances, real terminals.
  Files were reserved directly in the database, and pages did not reload after a synchronization as a browser does. These figures say nothing certain about the capacity of the real host.
- Recovery of connectors after an outage: `implementation-plan.md`, "P2K.7-R".

## Legal review

For a qualified person, not decided here: Terms and Privacy Policy; the legal name of the operator; where data is stored (Ireland) and transfers abroad; processors to name (Supabase, Vercel, the email sender, Cloudflare,
the exchange-rate source); retention of trades, logs and backups, and how long a deleted account stays in backups; minimum age; the wording that nothing here is financial or tax advice; use of the
MT5 name and prop-firm names; the consent texts of `src/lib/consent.ts`.

Reports now say "Prepared from imported, synchronized and self-entered records. Not independently verified." (owner decision, P2L.1). The rest of the report header is unchanged.

## Owner checklist (real market, read-only connector; the owner places any trade)

1. Install connector 1.5.0 over the running one; the accounts go on synchronizing. Settings > Check for updates.
2. With the market open: Overview shows live figures equal to MT5; open and close a small trade in MT5, once by take profit or stop loss: it appears once, with the right net and reason.
3. Close part of a position, then the rest: one trade, right total.
4. Pause, resume, disconnect one account; the others go on. Close the page, open it again.
5. Unplug the internet for 5 minutes, then restart MT5, then the PC: everything catches up.
6. Compare one account's balance, equity and month with MT5's own report.
7. Sign in, edit a record, import a known report, open a private image and a PDF, both themes, on a phone too.
8. Accept or refuse P2J and P2K.2 to P2K.9, one by one.

## Remaining P2L requirements (P2L.1 inventory; none was activated)

| Requirement | State | What it needs |
|---|---|---|
| Hosted authentication limits | Not chosen | Values for the expected users, set and verified on the real host |
| CAPTCHA | Built, off | Approval, a Turnstile widget for the final address |
| Two-factor authentication | Prepared only | Accept the risk or approve building it |
| Malware scanning | None | Accept the risk or approve a scanner |
| Legal documents | Drafts | Qualified review, then the owner's approval |
| Reporting time zones | Always Asia/Manila | A decision before other users join; configurable zones are not built |
| Production SMTP | Gmail, 10 messages an hour | A sender, maybe a purchase; delivery test to outside addresses |
| Scheduled encrypted backups | Tool ready, schedule off | A computer or service that runs daily |
| Off-site backup storage | Verified 2026-12-27 in a project of its own; by hand, same Supabase account | Daily run; protected key copies |
| Alert delivery | Alerts are recorded, nobody is told | A way to reach the founder; not built |
| Budget monitoring | Built, off | The monthly budget and the host's own spend limit |
| Hosted recovery rehearsal | Never done | A second Supabase project, maybe a cost |
| Connector code signing | None | Publisher name and certificate, a purchase |
| Secure installer hosting | None | A host and its final https address |
| Production release signing | No production key | Made on the day the release is approved |
| Real-market MT5 verification | Pending | The owner, with an open market |
| Hosted security and load tests | Pending | The deployed host and a separate project with invented users |

## P2L checklist (nothing starts without the owner's word)

1. Decisions: legal texts, publisher name, email sender, hosting and database plans, CAPTCHA, two-factor, files, trading day, budget.
2. Fresh backup (made and restored 2026-12-27; repeat it on the day), offline copies of the backup and release keys, then **rotate every exposed credential**; prove that the old ones are refused.
3. Rehearse a recovery into a second hosted project.
4. Production project settings, exact environment variables, address and region; deploy with registration closed.
5. Hosted Auth limits, sender, templates, redirect addresses; real email to outside addresses.
6. On the real host: isolation with two users, body limit, stream length, the load test with synthetic users in a separate project, and costs against `infrastructure-costs.md`.
7. Jobs one by one: monitor, expiry, summaries; daily backup with a second place; alerts that reach a person. Snapshot deletion stays off.
8. Production release key, signed production connector, its host; clean Windows 10 and 11 tests.
9. Owner's acceptance on the real address, then open registration.
