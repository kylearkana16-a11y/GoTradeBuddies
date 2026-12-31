# Release management runbook

Permanent owner decision, 2026-12-27: GoTradeBuddies is developed on localhost first and reaches Vercel only in approved, consolidated releases.
Rules in short: `CLAUDE.md`, "Development and Controlled Release Policy". Hosting settings and launch gates: `deployment.md`. Brand and the
internal names that stay: `docs/design/brand.md`.

## Principles

- Every feature, interface change, bug fix and backend change is built and tested on localhost first.
- Vercel holds one stable version. A minor change does not trigger a deployment; it waits in the pending checklist below.
- Four approvals are separate, and none implies another: the owner's review of the work, a database migration, a deployment, and opening public registration.
- Merging into `main` never deploys (`deploymentEnabled: false` in `vercel.json`).

## Release cycle (mandatory, in this order)

| Step | Work | Done when |
| --- | --- | --- |
| 1 | Develop locally | It runs on localhost, never against production data without permission |
| 2 | Dedicated feature branch | Branched from the current `main`; one objective |
| 3 | Test functionality and security | Focused tests, typecheck and build pass; access and isolation tests when data or routes changed |
| 4 | Verify financial accuracy | Results are compared with the approved formulas (`docs/analytics/metric-definitions.md`). A formula change stops here until the owner has reviewed it |
| 5 | Owner review | The owner accepts the change on localhost |
| 6 | Pull request | Describes the change, tests, migration and settings; the pending checklist is updated |
| 7 | CI | Every required check passed on the head commit. Then merge |
| 8 | Consolidated release | The batch is complete, with release notes and rollback instructions; no incomplete feature in it |
| 9 | Deployment approval | The owner approves this exact commit and batch in writing |
| 10 | Deploy to Vercel | Only the approved commit, by hand, following "Deploying" below |
| 11 | Verify the hosted application | Every line of "Hosted verification" passed on the real address; the result is recorded |

A failed step returns the change to step 1. Never skip a step to save time.

## Pending deployment checklist

Update it in the pull request of each change. After a deployment, move the batch to "Release log" and start an empty one.

### Batch 1: first real deployment (P2L.3)

Not approved. Blocked by credential rotation (P2L.1) and the open gates in `launch-readiness.md`.

| Item | State on 2026-12-27 |
| --- | --- |
| Feature changes | The whole application on `main`; phases in `docs/ROADMAP.md`. Owner acceptance is pending for several of them (`implementation-plan.md`, "Exact next task") |
| Bug fixes | Included in the phases above |
| Database changes | None waiting |
| Environment configuration | Nothing set yet. Exact list: `deployment.md`, "P2L: production deployment", step 3 |
| Test results | Synthetic results: `launch-readiness.md`. Record the CI run of the release commit here |
| Security findings | Open gates: `launch-readiness.md`. Never write details of an open weakness here: the repository is public |
| Release notes | To be written for the release commit |
| Rollback instructions | See "Rollback and recovery". There is no earlier real version: the fallback is to take the address offline |

### Batch 2: authentication and rebranding (P2L-AUTH-R)

Deployment authorized by the owner on 2026-12-27, after local validation and CI, with registration closed.

| Item | State on 2026-12-27 |
| --- | --- |
| Feature changes | GoTradeBuddies brand, sign-in layout, registration form and code verification, legal summary pages |
| Database changes | None |
| Environment configuration | None. `TRADEAXIS_REGISTRATION` stays unset |
| Waiting | The email templates in `supabase/templates/` changed and are **not pushed** to the official project. Before registration opens the confirmation email needs its code: push `config.toml` then, after reading the printed differences |
| Security findings | None open from this change |
| Rollback instructions | Promote the previous deployment in Vercel. No data or setting depends on this release |

### Batch 3: legal drafts and consent versions (P2L-LEGAL-DRAFT, P2L-LEGAL-DRAFT-R)

Migration, merge and deployment approved by the owner on 2026-12-29 (PR #69), with registration closed and every text a draft. Result: "Release log".

| Item | State on 2026-12-29 |
| --- | --- |
| Feature changes | Draft legal pages and links, stricter registration gate, Trading Disclaimer acknowledgment, draft and active versions apart |
| Bug fixes | A page left open after its session ended now leaves the workspace; local launcher restored |
| Database changes | `20261231000000_disclaimer_consent`, applied 2026-12-29. The previous version of the app works with it |
| Environment configuration | None |
| Drafts on the public address | Visible, marked as drafts and kept out of search engines |
| Rollback instructions | Promote the previous deployment (`b34737b`). The migration stays: it is compatible |

### Batch 4: legal finalization (P2L-LEGAL-FINALIZATION)

Review, merge and deployment of `918225a` approved by the owner on 2026-12-29 (PR #71), with registration closed and every text a draft. Result: "Release log".

| Item | State on 2026-12-29 |
| --- | --- |
| Feature changes | Export and account deletion on the consent page, changed documents named there, version of the last answer in Settings, new drafts of Terms and Privacy Policy, version register |
| Bug fixes | The deletion window no longer says that backups expire on a schedule |
| Database changes | None |
| Environment configuration | None |
| Test results | Local, 2026-12-29: unit tests 598, consent and account database tests 18, registration, consent and legal browser tests 30 (bot check, legal pages and accounts in separate runs; earlier runs failed on time limits of the overloaded PC), build and type check. The sign-in suite with registration closed and the other database tests ran in CI on the pull request: all 10 checks passed |
| Security findings | None from this change |
| Rollback instructions | Promote the previous deployment (`26e9293`). No data depends on this release |

| Kind | State on 2026-12-29 |
| --- | --- |
| Completed development | Everything under "Feature changes" and "Bug fixes" above, tested and released |
| Owner acceptance | **Pending.** List below |
| Outstanding launch gates | All ten items of `launch-readiness.md`, "Consolidated launch checklist". This release closes none of them |

Owner acceptance, signed in on https://gotradebuddies.vercel.app:

1. Sign in and out. After signing out, the Back button shows no record.
2. Overview, Accounts, Finances, Calendar, Journal and Reports show the same figures as on localhost.
3. Settings, Privacy and data: every legal document opens and is marked as a draft. "Download my data" gives a file. "Delete my account" opens a window that asks for the password and the text; **close it**.
4. Light and dark theme, on the computer and on a phone.
5. The connector goes on synchronizing: the time of the last synchronization moves.
6. Read the new drafts of the Terms and the Privacy Policy. Accepting this release does not approve them.

The consent page appears only to somebody who has not accepted a version in force. None is in force, so the owner does not see it; CI tests it with synthetic users.

### Batch 5: email sender preparation (P2L-AUTH-EMAIL-R)

| Item | State on 2026-12-29 |
| --- | --- |
| Feature changes | At most 50 registrations a day for all visitors together (`registerDay`); no effect while registration is closed. `scripts/ops/mail-domain.mjs` checks the sender domain's public DNS |
| Database changes | None |
| Environment configuration | None. The SMTP values are entered in Supabase by the owner, not here (`security.md`, "Resend setup") |
| Approvals | Owner, 2026-12-29: pull request, merge after CI, localhost and Vercel |
| Tests | The cap across four server processes, after a restart and in the next window (`tests/db/usage`); in the browser: refused, no message sent, password reset still delivered to the test mailbox (`tests/auth-public`) |
| Deferred by the owner | Sender domain, Resend activation, real mailbox verification. Not part of this release |
| Rollback instructions | Promote the previous deployment. For the sender: put the Gmail values back in Supabase |

### Template for later batches

| Item | Entry |
| --- | --- |
| Release commit and version | |
| Feature changes | Pull request and one line each |
| Bug fixes | Pull request and one line each |
| Database changes | Migration, its approval, whether the previous version still works with it |
| Environment configuration | Names only, never a value |
| Test results | CI run, local checks, financial comparison |
| Security findings | Closed or accepted, without details of open weaknesses |
| Release notes | In plain words for traders |
| Rollback instructions | Previous deployment, and what cannot be undone |
| Approvals | Migration and deployment, each with its date |

### Batch 6: owner-only private testing (P2L-PRIVATE-TESTING-R)

Implementation, merge and deployment authorized by the owner on 2026-12-31. Deployed 2027-01-01; result: "Release log".

| Item | State on 2026-12-31 |
| --- | --- |
| Feature changes | Coming Soon page, MT5 synchronization every 30 minutes, connection and freshness shown apart, connector 1.6.0 |
| Database changes | None |
| Environment configuration | None to add. Check that `TRADEAXIS_REGISTRATION` and `TRADEAXIS_SYNC_SECONDS` are absent and that `TRADEAXIS_OWNER_ID` is the owner's account |
| Test results | The CI run of the release commit |
| Still open | `DATABASE_URL` and `TRADEAXIS_OWNER_ID` in `.env.local`, without which localhost does not start on the development PC |
| Rollback | The previous deployment; nothing in the database to undo |

**Owner acceptance**

1. Open the address without signing in: Coming Soon, in both themes, on a computer and a phone. Private Tester Access opens the sign-in page.
2. Ask for a password reset. The email arrives and its link works; then sign in. Another address gets no access.
3. Install connector 1.6.0 over the running one. The accounts are still there and synchronize.
4. An account shows Connected, the last and the next synchronization and "every 30 minutes".
5. With the market open, close a small trade: it is in Journal and Calendar after the next synchronization, once, with the figures of MT5.
6. Switch the internet off for an hour: the account becomes Offline, then Stale data. Back on, the missed trades arrive once.
7. Real and Demo accounts stay apart.

### Batch 7: invited testers and GoTradeBuddies Connector 1.6.1 (P2L-PRIVATE-TESTING-R2)

Implementation, merge and deployment authorized by the owner on 2027-01-01, after CI, with registration closed.

| Item | State on 2027-01-01 |
| --- | --- |
| Feature changes | Approved testers beside the owner, `npm run tester:create`, the connector's visible name and installer name |
| Database changes | None |
| Environment configuration | `TRADEAXIS_TESTER_IDS` (new, secret, Production). `TRADEAXIS_REGISTRATION` and `TRADEAXIS_SYNC_SECONDS` stay absent |
| Legal texts | New draft versions of the texts that name the connector. None is in force |
| Test results | The CI run of the release commit |
| Release notes | GoTradeBuddies Connector is the new name of TradeAxis Connector. Your connected accounts and settings stay. The installer is not signed: Windows shows "Unknown publisher" |
| Rollback | The previous deployment, which lets the owner in alone. Nothing in the database to undo. An installed connector 1.6.1 works with it |

**Owner acceptance**

1. The owner signs in: accounts, trades and finances are as before.
2. The tester opens "Forgot password", receives the email, chooses a password and signs in to an empty workspace. The owner's records are nowhere in it, and the other way round.
3. An address that was not invited gets no access.
4. Connector 1.6.1 over the installed one: one shortcut with the new name, the same accounts, the next synchronization on schedule.
5. The points of batch 6 that are still open, above all a real trade after its 30 minutes and the offline test.

## Deploying

1. Check that the batch, the commit and the approval match, and that CI passed on that commit.
2. Make a fresh encrypted backup and check it (`operations.md`, "Backups").
3. Write down the current production deployment: it is the rollback target.
4. Apply a migration only with its own approval (`operations.md`, "Migrating the official project"). Prefer migrations that the previous version can also run with.
5. Check the names of the environment variables at Vercel. Values are typed there by the owner, never in chat, GitHub or a log.
6. Deploy the approved commit from a clean checkout. No change is added on the way.
7. Do the hosted verification at once. If a line fails, roll back first and investigate afterwards.

## Hosted verification

On the real address, not on localhost:

- `/api/health` answers, the security headers are present, and the build is the approved commit.
- Sign-in, sign-out and password recovery work. Registration is open or closed exactly as approved.
- Two test users cannot see each other's records, files or live figures.
- Known accounts show the same figures as on localhost; Real and Demo stay apart.
- MT5 synchronization arrives once, without duplicates.
- A file and a report can be uploaded and opened within the host's size limits.
- Legal documents open, and required consent is enforced (once built).
- Logs show no new error and no secret.

## Rollback and recovery

| Problem | Action |
| --- | --- |
| Faulty application version | Return Vercel to the deployment noted before the release, then repeat the hosted verification. Check beforehand which earlier deployments the current plan allows |
| Wrong environment variable | Correct it and deploy the same commit again: a running deployment keeps the values it was built with |
| Faulty migration | An application rollback does not undo it. Use a reviewed corrective migration with the owner's approval; never edit an applied one |
| Lost or wrong records | `operations.md`, "Recovery", and `disaster-recovery.md`. Never restore over the official project |
| Exposed credential | `security.md`, "Credential rotation". Never return to an old credential |
| No safe version | Take the address offline and tell the owner |

Rolling back to the noted deployment is part of the deployment approval. Anything that deletes or overwrites data needs a new one.

## Expedited security release

A critical security fix need not wait for the next batch. It contains only the fix and still needs a branch, focused tests, a pull request, every CI check, the owner's deployment approval and
the hosted verification. A database change still needs its own approval. Record it in the release log like any other release.

## First priority after the first deployment: legal and consent system

It comes before any trader gets public access. Drafts need a review by a qualified person and then the owner's approval. Never mark a text approved without both.

Full drafts, their addresses, the review package and the open decisions: `docs/legal/README.md`.

| Document | State on 2026-12-28 |
| --- | --- |
| Terms of Service, Privacy Policy, Acceptable Use Policy, Cookie Policy | Full draft, awaiting review |
| Trading Risk Disclaimer | Full draft, awaiting review. Its mandatory acknowledgment is built, and the migration behind it is applied. Asked once a version is in force |
| MT5 Connection Agreement and Screenshot Consent | Full draft in one document, MT5 Connector Terms. The two consents stay separate |
| Data Retention Policy | Full draft. The backup period is undecided |
| Subscription and refund terms | Future draft without a refund policy. Needed before commercial billing is activated, not before public access |

| Requirement | State on 2026-12-28 |
| --- | --- |
| Versioned documents | Built: each document and each consent has a version (`src/lib/legal.ts`, `src/lib/consent.ts`) |
| Registration checkboxes | Built on the registration form, and on the consent page where an answer is missing. Includes the Trading Disclaimer |
| Enforcement on the server | Built for the required consents, including the Trading Disclaimer, and MT5 synchronization: page, registration and every workspace query |
| Acceptance timestamps | Built |
| Consent history | Recorded and part of the data export. Settings shows only the latest answer |
| New acceptance after a material update | Built: a new version in force is asked again; a new draft is not |
| Documents in Settings | Built: Settings, Privacy and data links every document |

Mandatory consent stays separate from the optional permissions for marketing and screenshots: none is ticked beforehand, and refusing an optional one never blocks the workspace.

## Permanent safeguards

- No automatic production deployment.
- No unapproved paid service.
- No unauthorized database migration.
- No destructive operation.
- No change to a financial formula without review.
- No public registration before the launch gates pass.
- No commercial feature without the owner's approval.

## Release log

| Date | Commit | Content | Result |
| --- | --- | --- | --- |
| 2026-12-27 | `114a139` | Demo with synthetic data, behind the Vercel login. Not a release: no real data, no environment variables | Reachable only with a Vercel login; `gotradebuddies.vercel.app` answers 404 |
| 2026-12-27 | `114a139`, then `882dc56` (PR #66) | First real application, registration closed; then GoTradeBuddies emails and clearer answers after a request | Live |
| 2026-12-28 | `85c50da` (PR #67) | GoTradeBuddies brand, sign-in layout with the TAKI artwork, registration form with emailed code. Deployed before its merge; merged the same day as `46bd93f` with the same files | Live, replaced |
| 2026-12-28 | Merge commit of P2L-AUTH-R2 | Layered sign-in panel with the transparent TAKI; email templates synchronized. The commit is in the deployment's own data (`vercel list gotradebuddies --prod --format json`, meta `gitCommitSha`) | Live as `b34737b`, replaced |
| 2026-12-29 | `26e9293` (PR #69) | Draft legal pages, Trading Disclaimer acknowledgment with its migration, draft and active versions apart, ended sessions leave open pages. Registration closed | Live. Visitor-side checks passed on localhost (45) and on the public address (46), connector answers unchanged. Signed-in checks passed in CI only; on the public address they wait for the owner. Rollback target: `b34737b`. Replaced by `26f4eaa` |
| 2026-12-29 | `26f4eaa` (PR #71) | Legal finalization: export and deletion on the consent page, version register, new drafts of Terms and Privacy Policy, brand never accepted as legal operator. No migration. Registration closed | Live. CI: 10 of 10 checks. Visitor-side checks passed on localhost (45 and 15) and on the public address (46 and 15), connector answers unchanged, no user, trading or financial record changed. Signed-in checks passed in CI only; on the public address they wait for the owner. Rollback target: `26e9293` |
| 2027-01-01 | `c0630bd` (PR #77) | Private testing: Coming Soon page, synchronization every 30 minutes, connector 1.6.0. Registration closed. No migration | Live. Visitor-side checks passed on the public address; signed-in checks passed in CI only. No fresh database backup was made before it: the development PC has no database credentials. Rollback target: `eb4244d` |
| 2027-01-01 | `f668d26` (PR #78) | Private testing R2: approved testers beside the owner, GoTradeBuddies Connector 1.6.1. Registration closed. No migration | Live. CI passed on the pull request and on the merge commit; the deployed files equal the commit. Visitor-side checks passed on the public address, desktop and phone, both themes. A tester's reset email arrived in a real mailbox and its link proved the address; that account was refused by the version before, which did not know the list. Sign-in of the owner and of the tester on this version: waiting for them. Update of the connector from 1.3.0 and from 1.4.0 tested beside an installed one and in CI. No fresh database backup before it. Rollback target: `c0630bd` |
