# TradeAxis Roadmap

The owner approved a frontend-first sequence. V16 (`docs/design/TradeAxis_UI_Preview_V16.html`) supersedes V13 as the visual
reference; existing functionality and financial calculations stay authoritative.

## Frontend phases

| Phase | Scope | Status |
| --- | --- | --- |
| P1-P2A | Frontend foundation and shared components | Complete, awaiting owner review |
| P1-P2B | Overview | Complete |
| P1-P2C | Accounts and Account Connections | Complete, approved |
| P1-P2D | Prop Firms and Finances | Complete, approved with deferred issues |
| P1-P2E | Calendar and Journal | Complete, approved with deferred issues |
| P1-P2F | Analytics and Strategies | Complete, approved with deferred issues |
| P1-P2G | Certificates, Reports and Imports | Complete, approved with deferred issues |
| P1-P2H | Profile and Settings | Complete, approved |
| P1-P2I | Final frontend closeout and verification | Complete, awaiting owner review |
| P1-P2J.1 | shadcn/ui modernization: design tokens, app shell, sidebar, Overview | Complete, awaiting owner review |
| P1-P2J.2 | shadcn/ui refinement of all pages: shared components, Recharts charts, spacing and type scale | Complete, awaiting owner review |
| P1-P2J.3 | Final UI/UX closeout: dark default, early-selection fix, small-screen refinements, full verification | Complete, awaiting owner review |
| P1-P2J.4 | Owner corrections A to E: Overview layout, shared trading calendar, realized R, theme control, scrollbars | Complete, awaiting owner review |
| P1-P2J.5 | Owner corrections F and G: account actions, account editing, guarded permanent deletion | Complete, awaiting owner review |
| P1-P2J.6 | Separate Archive and permanent deletion with an exact-text cascade | Complete, awaiting owner review |
| P1-P2K.1 | Shared analytics foundation | Complete |
| P1-P2K.2 | General financial records | Complete |
| P1-P2K.3 | Overview restructuring and radial breakdown | Complete |
| P1-P2K.4 | Calendar grid, weekly and monthly summaries | Complete |
| P1-P2K.5 | Account information and charts | Complete |
| P1-P2K.6 | Periods and trade explorer | Complete |
| P1-P2K.7 | Advanced analytics, sessions and streaks | Complete |
| P1-P2K.8 | Goals and forecast | Complete |
| P1-P2K.9 | Monthly analytics | Complete |
| P1-P2K.10 | Financial reports and expense analytics | Complete |
| P1-P2K.11 | Final integration and regression closeout | Complete |
| P1-P2K.12 | Analytics completeness, portfolio scopes, realized R and planned RR corrections | Complete, awaiting owner review |
| P1-P2K.13 | Monthly charts, responsive corrections and navigation performance | Complete, awaiting owner review |
| P1-P2K.14 | Profit retention, financial profit margin, deferred monthly chart and reliable chart clicks | Complete, awaiting owner review |
| P1-P2K.15 | Realized R audit, one display per calendar, self-drawing monthly charts | Complete, awaiting owner review |
| P1-P2K.16 | Navigation stability and final regression | Complete, awaiting owner review |
| P1-P2K.17 | Selective prefetching and skeletons for pages being opened | Complete, awaiting owner review |
| P1-FR | Final frontend release: checkpoint `ddba645` merged into `main` through pull request #1 | Complete |

Each phase starts only when the owner authorizes it. Details: `docs/frontend-progress.md`.


## Deferred from P1-P2D

Resolved: the full browser regression after the finance test correction, and pending-to-received payout settlement (P1-P2I).

## Deferred from P1-P2E

- Screenshot storage: browser storage holds about 5 MB in total, so large images may last for the session only.

## Deferred from P1-P2F

- Archiving a strategy: recommendation in `docs/strategy-lifecycle.md`, awaiting an owner decision.

Resolved in P1-P2I: removing a saved strategy reference image.

## Deferred from P1-P2G

- MT5 CSV limitations: statements that list profit, commission and swap separately need a net P&L column first.
- Imported trade corrections: imported trades cannot be edited or removed.

Resolved in P1-P2I: saved PDF verification.

## Backend phases

Design, blockers and owner decisions: `docs/backend/implementation-plan.md`.

| Phase | Scope | Status |
| --- | --- | --- |
| P2A | Backend audit, architecture, schema, security, precision, migration, MT5 and CI plans | Complete, awaiting owner review |
| P2B.1-2 | CI, read-only Supabase preflight | CI complete; preflight continued in P2B.2R-FIX |
| P2B.2R | Old server commit `db1b2f3` superseded by the owner | Complete |
| P2B.2R-FIX | Official Supabase project corrected and inspected read-only | Project verified, no app tables; policy and role check open |
| P2B.3 | Prisma schema, first migration, RLS, isolation tests, backup procedure | Complete; first migration applied to the official project on 2026-12-21 |
| P2C | Authentication, protected routes, demo and personal mode | Complete; Gmail SMTP and the owner's real sign-in verified 2026-12-23 (P2C-R2) |
| P2D | Accounts, prop firms and manual account connections saved on the server, with audit lines | Complete: accepted by the owner with P2D-R, 2026-12-23 |
| P2D-R | Owner account verified; Demo/Real and Free Trial saved per account; connection status shown apart from lifecycle; demo results out of real totals; first backup and restore test | Complete 2026-12-23: migration applied, ACG account classified Demo / Free Trial, Real/Demo/All filter; PR #14, main `82bfec9`; owner smoke checks passed (P2D_ACCOUNTS_PROP_FIRMS_PERSISTENCE_COMPLETE) |
| P2E | Persistent financial ledger: fees, deposits, withdrawals, payouts, settlements, general expenses, initial account fee and deposit | Complete: accepted by the owner with P2E-R, 2026-12-23 (PR #16, main `f1c7cc0`; no migration) (P2E_FINANCIAL_LEDGER_PERSISTENCE_COMPLETE) |
| P2E-R | Actual-finance-only account selectors (no Demo); account-specific form and its empty state; optional Deductibility Review | Complete: accepted by the owner 2026-12-23 (PR #17, main `59fd713`; no migration) |
| Removed | Dedicated Paid Prep Expense category | Cancelled by the owner 2026-12-23; existing categories unchanged |
| P2E.1 | Partial payout settlement, multiple receipt transactions, remaining outstanding amounts, settlement reversal with reasons and audit history, reconciliation safeguards, partial deductible amounts | Complete: migration `20261223100000_partial_payout_settlement` applied 2026-12-23 (owner-approved, checksum `41610404`, backup restore-tested, data unchanged); PR #19, main `f9e8003`; accepted by the owner 2026-12-23 (P2E1_ADVANCED_FINANCIAL_LEDGER_COMPLETE) |
| P2F | Trades, journal and strategies saved on the server: manual trade entry, correction and removal, journal notes, strategies with archive and restore, account plans, trade attribution, Real/Demo scope on Journal and Strategies | Complete: merged 2026-12-23 (PR #21, main `0b61820`; no migration); accepted by the owner with P2F-R, 2026-12-23 |
| P2F-R | Automation-only journal: manual trade creation removed (button, form, action, data function); historical manual records preserved; unified Edit Journal with one Save Journal (strategy, notes, lessons, improvements, risk annotations; execution fields protected); automatic risk %, planned/achieved RR, realized R and outcome; honest sync status and empty state. Migration `20261223200000_journal_improvements` (additive column) | Complete: migration `20261223200000_journal_improvements` applied 2026-12-23 (owner-approved, checksum `ac46ab00…d828`, backup `pre-p2f-r` restore-tested, owner records unchanged); PR #23, final release main `e82e094`; accepted by the owner 2026-12-23 (P2F_R_AUTOMATION_ONLY_JOURNAL_COMPLETE) |
| P2G | Database-powered analytics and reporting (owner renamed; performance with large workspaces folds in here) | Complete: merged 2026-12-23 (PR #25, release main `ce6dbb5`; no migration): one consistent server read, snapshot-only balances, Real/Demo/All trading reports, personal-mode labels; validation unit 243, database 170, demo-preview browser 38/38, 8/8 CI; accepted by the owner 2026-12-23 (P2G_DATABASE_POWERED_ANALYTICS_COMPLETE) |
| P2G-R | Multi-currency: original currency kept, historical exchange rate per transaction, manual rate entry first, no paid rate API at first | Complete: PR #27 (implementation, release main `44f44d5`), PR #28 (credential redaction remediation, main `7f18940`), PR #30 (automated acceptance + five defect fixes, main `74f2771`), PR #31 (native payout currency correction, main `2716573`); migration `20261224000000_multi_currency` (checksum `ba288427…921d`) approved by the owner and **applied** to the official project 2026-12-24 after a restore-tested backup; all 8 CI checks green; accepted by the owner 2026-12-24 (P2G_R_MULTI_CURRENCY_CONVERSION_COMPLETE). Limitations: `docs/backend/implementation-plan.md`, "P2G-R closeout" |
| P2H | Private file attachments: financial receipts, invoices, payout confirmations, deposit and withdrawal proofs, journal screenshots, certificates, profile photos; private storage for manually uploaded and automatically captured trade screenshots with capture metadata and failure tracking | Built on `feat/p2h-private-file-storage` (2026-12-24), PR #33: one private bucket, upload lifecycle, journal (8 × 3 MB, Annotated chart category), receipts, certificates (edit/replace/remove), strategy images, profile photo, capture contract for P2J (no capture built), file backup tool. Migration `20261224100000_private_file_storage` (checksum `584924d9…ffa8`) **superseded by P2H-R** before any apply. **P2H-R (2026-12-24, same PR):** upload validation race fixed in strict token mode: no Storage upload authorization reaches the browser; the server claims `validating` with a one-time write token, validates in memory, writes once without upsert, reads back and compares SHA-256, then marks `ready`; seven-state lifecycle enforced by trigger; exact-key idempotent cleanup. Revised migration checksum `d70ead9e…5d92`, rehearsed on a restored copy with no drift and a verified rollback; **P2H-R.1 (2026-12-24):** owner-approved; fresh backup restore-tested, migration applied to the official project (bucket private, 3 storage policies, 23 / 87 / 81, existing data unchanged), automated acceptance matrix passed in CI, PR #33 merged. **Complete (2026-12-24):** owner accepted P2H-R.1; release evidence verified (PR #33 merge `5314f50`, recorded checksum `d70ead9e…5d92` on the official project, main CI green); closeout and GitHub branch protection + Dependabot recorded in `implementation-plan.md` ("P2H closeout") |
| P2I | MT5 CSV import and trade correction history; a historical manual trade that matches an imported one is not duplicated and keeps its annotations (matching rules: `mt5-integration.md`, clarified 2026-12-23: broker identifiers decide, similar details are only a candidate for owner confirmation) | **Built 2026-12-24** on `feat/p2i-mt5-csv-import`, no migration: MT5 deal-table CSV with per-file column map (owner decision: documented fields, no layout claimed as verified), preview → digest-checked confirmation in one transaction, position keys per account, manual-trade candidates decided by the owner, balance operations kept out of trades and ledger, import history. Merged via PR #37 after 8/8 CI (unit 329, DB 231, signed-in 97). **Complete (2026-12-24):** owner verification passed (`implementation-plan.md` "P2I closeout") |
| P2I-R | Native MT5 report import: HTML, Open XML (.xlsx) and XML Spreadsheet as MT5 saves them, no manual conversion | **Merged 2026-12-24** (PR #38, main `b522387`), no migration: layout taken from real ACG demo reports (never committed), checked exactly; deals matched to the Positions table only when unique; report imported only into its own login/server; same review, digest and duplicate keys as P2I (cross-format duplicates tested). **Complete (2026-12-24):** owner verification passed (`mt5-integration.md` "P2I-R") |
| P2I-R2 | Import automation (account detected from login, server and currency; no destination dropdown), Overview and Calendar cleanup for demo scopes, Account Details fix, automatic exchange rates | **Merged 2026-12-24** (PR #39, main `ecf6475`), no migration: root cause of the empty demo Account Details fixed (`accountData` analysed a group scope, real by default); report broker summary saved as `import` snapshot; Frankfurter (ECB) rates fetched server-side and saved. **Complete (2026-12-24):** owner verification passed (`implementation-plan.md` "P2I closeout") |
| P2J | Read-only automatic MT5 synchronization: balance, equity, floating P&L and margin snapshots; open positions and orders; closed trades and deals with prices, times, volume, costs and broker provenance; automatic trade and journal records; original stop/target risk and realized R; protected broker fields with audited overrides; evaluated automatic chart screenshots at entry and exit; honest connection, stale and failed states with last sync time. Owner requirements: `CLAUDE.md`, `docs/backend/mt5-integration.md` | Built 2026-12-24 on `feat/p2j-mt5-automatic-sync`, PR #41 (CI 8/8): local read-only MQL5 connector with owner-approved pairing and revocable device tokens, transactional sync through the P2I position builder, open positions, pending orders, MT5 floating P&L, broker balance history, events, eight connection states, MT5 entry risk. Migration `20261224200000_mt5_automatic_sync` (sha256 `1c6c6d40…2dad`) rehearsed on a restored backup with no drift and a verified rollback; **not applied, awaits owner approval**; PR not merged. Synthetic tests only; real-terminal acceptance (ACG Free Trial 50K demo) pending. Chart capture local-only; automatic upload needs an owner decision **P2J-R (2026-12-24, owner-approved): TradeAxis Connector for Windows is the primary method** (EA and native import stay as fallbacks): installer, browser device authorization, automatic MT5 detection, multi-terminal manager with one worker process per terminal, no migration (P2J schema reused). Real ACG demo verified by Claude on a disposable database (exact reconciliation, offline/reconnect, revoke); owner acceptance and real multi-terminal acceptance pending; screenshots → P2J-R1. Guide: `docs/backend/desktop-connector.md` |
| P2J-R1 | Optional automatic entry/exit chart screenshots (consent per account, off by default; capture-only EA; quarantine then publish under the owner's session, no Storage permission change), genuine Paused state, broker symbol precision | **Built 2026-12-25; final security and compatibility corrections 2026-12-25** (broker gating: never on ACG Free Trial or EA-disabled accounts; six capture states; atomic quota; revocation during publication; burst records; same-message Live MT5 figures). Revised migration `20261225000000_automatic_trade_screenshots`, `98e1efbd…32c5`, owner-approved and **applied to the official project 2026-12-25** after a restore-tested backup (29 / 109 / 98 / 0, existing records unchanged), PR #46, connector 1.1.0. **Ready for owner verification.** Pending: real screenshot acceptance (needs a broker-approved account), real multi-terminal acceptance (needs a second account); publication depends on the owner's session. Design: `docs/backend/automatic-screenshots.md` |
| P2J-R2 | Whole-app motion system and action feedback; connection codes for one or several accounts with a guided window; connector 1.3.0 (accounts synchronized one after another in one terminal, or side by side in several); compact Live MT5 Data on Overview with numbered pages; BUY green / SELL red everywhere; screenshot settings redesign | **Built 2026-12-26** on `feat/p2j-r2-unified-connector-ui`, no migration, no permission or formula change. **Ready for owner verification**: tested with the real connector code on synthetic MT5 terminals; real-terminal acceptance pending. Details: `implementation-plan.md` "P2J-R2" |
| P2K | Integration, security review and public readiness, without deploying (permanent owner decision 2026-12-24, `docs/backend/deployment.md`): public registration, email verification, password recovery, configurable email limits and resend cooldown, automatic individual workspace creation, anti-spam and registration abuse protection, multi-user isolation across all modules, automated security and regression tests. Open items: private files (P2H/P2H-R): per-user storage quotas, malware scanning review, upload abuse protection (rate limits on reservations and `/api/files`), scheduled file cleanup worker; automatic screenshots (P2J-R1): per-workspace storage quota with usage display, capacity test of held captures against the database plan and of published images against the Storage plan, measured image sizes; connector distribution: installer signing and an authenticated automatic update channel before public release (a certificate is a purchase that needs owner approval) | Not started |
| P2K.1 | Security and capacity assessment | Complete 2026-12-26. The full report is private and stays off GitHub; owner decisions are in `docs/backend/implementation-plan.md`, "P2K.2" |
| P2K.2 | Server security and abuse prevention: bounded report parsing, request limits, fair rate limits, short transactions | **Built 2026-12-26** on `feat/p2k2-server-hardening`, no migration, no new dependency, no formula or interface change. **Ready for owner verification.** Details: `docs/backend/implementation-plan.md`, "P2K.2" |
| P2K.3 | Database security and performance: least-privilege grants, protected broker values, faster workspace policies, patched dependencies | **Released 2026-12-26** (PR #51), owner verification pending. Migration `20261226000000_database_hardening` applied with owner approval, every row unchanged; no formula or interface change. Details: `docs/backend/implementation-plan.md`, "P2K.3" |
| P2K.4 | Limits shared by every server process, storage quota, connected-account limit, Usage in Workspace settings | **Released 2026-12-26** (PR #52), PostgreSQL only. Migration `20261227000000_usage_controls` owner-approved and applied. Owner acceptance pending. Details: `docs/backend/implementation-plan.md`, "P2K.4" |
| P2K.5 | Public registration, email verification, password recovery, onboarding, profile, consent records, sessions, data export and account deletion. Registration stays closed on the official project until P2L | **Released 2026-12-26** (PR #53). Migration `20261228000000_public_onboarding` owner-approved and applied, every existing row unchanged. Registration stays closed. **Ready for owner verification.** Details: `docs/backend/implementation-plan.md`, "P2K.5" |
| P2K.6 | Browser protections, request origins, compact report transfer, bot check (built, off), hosted settings, local launcher | **Built 2026-12-26** (PR #54), no migration, no new dependency, no formula change. **Ready for owner verification.** Details: `docs/backend/implementation-plan.md`, "P2K.6" |
| P2K.7 | Live MT5 figures shared by every server process: one overwritten picture per account in PostgreSQL behind the existing private stream. Supabase Realtime was evaluated first and not chosen | **Released 2026-12-26** (PR #55). Migration `20261229000000_shared_live_pictures` owner-approved and applied, every existing row unchanged. **Ready for owner verification**; real-terminal and real-host tests pending. Details: `docs/backend/implementation-plan.md`, "P2K.7" |
| P2K.7-R | Adaptive MT5 synchronization, start-up protection, lower infrastructure cost: connector 1.4.0, no migration | **Released 2026-12-26** (PR #57). Real-market acceptance pending. Details: `docs/backend/implementation-plan.md`, "P2K.7-R"; costs: `docs/backend/infrastructure-costs.md` |
| P2K.8 | Encrypted backups and recovery, monitoring, budget alerts, snapshot summaries, storage cleanup, background jobs. Every job is off | **Released 2026-12-27** (PR #58). Migration `20261230000000_operations` owner-approved and applied, every existing row unchanged. Every job and snapshot deletion stay off. **Ready for owner verification.** Details: `docs/backend/implementation-plan.md`, "P2K.8" |
| P2K.9 | Signed connector updates, safer Setup with recovery, maintained runtime, download guidance: connector 1.5.0, no migration | **Released locally 2026-12-27**, nothing published. **Ready for owner verification.** Code signing and real-device tests are open. Details: `docs/backend/implementation-plan.md`, "P2K.9" |
| P2K.10 | Final review of security, isolation, figures, load, cost, recovery and launch gates; long histories load and calculate faster, same results | **Review complete 2026-12-27** (PR #61), no migration, no formula change. **Launch is blocked** by open requirements: `docs/backend/launch-readiness.md`. Phase 3 stays on hold |
| P2L.1 | Credential inventory and rotation plan, fresh backup with restore rehearsal, launch requirement inventory, report disclaimer | **Plan ready 2026-12-27, awaiting owner approval.** Nothing rotated, deployed or activated. Details: `docs/backend/implementation-plan.md`, "P2L.1" |
| P2L.1-R | Encrypted second copy in a dedicated Supabase backup project, checked by download and restore; tool for daily use prepared, schedule off | **Storage verified 2026-12-27; rotation stays blocked** until protected copies of the backup key and the connector release key exist and are tested. No migration, no deployment. Details: `docs/backend/implementation-plan.md`, "P2L.1-R" |
| P2L.3 | Vercel deployment to the approved destination (team `keion-cmds-projects`, project `gotradebuddies`), registration closed, verified before testers are invited | **Not started.** The project exists since 2026-12-27 with a synthetic demo behind the Vercel login; the real application is not deployed. P2L.1-R must be complete first. Details: `docs/backend/deployment.md`, "Deployment destination" |
| P2L-AUTH | Email delivery on the hosted app: cause found, GoTradeBuddies emails, clearer answers after a request, hosted addresses in `config.toml` | **Awaiting owner verification 2026-12-27.** Missing emails: the typed address had no account and registration is closed. Open: receipt confirmed in a real mailbox, registration email (needs approved legal texts). No migration. Details: `docs/backend/security.md`, "When an email does not arrive" |
| P2L-AUTH-R | GoTradeBuddies brand in the whole web app, one sign-in layout with the TAKI artwork, registration with name, password and consents on one form, verification by emailed code, welcome with TAKI | **Released 2026-12-28** (PR #67), no migration, no package, no formula change. Registration stays closed: approved legal texts and operator details are missing, and real mailbox receipt is unconfirmed. Details: `docs/design/brand.md`, `docs/backend/security.md`, "Public accounts" |
| P2L-AUTH-R2 | Sign-in brand panel built from separate layers with TAKI cut out and its phone hand over the divider; email templates of the official project synchronized; main, localhost and Vercel on one commit | **Released 2026-12-28, awaiting owner verification**, no migration, no package, no formula change. Open: receipt of an email confirmed in a real mailbox; registration stays closed (`docs/backend/deployment.md`, "What still keeps registration closed"). Details: `docs/design/brand.md`, "Sign-in layout" |
| P2L-LEGAL-DRAFT | Drafts of eight legal documents as public reading pages, consent links, a stricter registration gate, and a review package for the owner and a qualified reviewer | **Drafts ready for review 2026-12-28, released with P2L-LEGAL-DRAFT-R**, no migration, no package, no formula change. None is approved or in force. Open: legal operator, qualified review, backup period. Details: `docs/legal/README.md` |
| P2L-LEGAL-DRAFT-R | Mandatory Trading Disclaimer acknowledgment, draft and active document versions apart, expired and ended sessions leave open pages, local launcher restored | **Released 2026-12-29, awaiting owner verification** (PR #69, `26e9293`, on localhost and Vercel; `docs/backend/release-management.md`, "Release log"). Migration `20261231000000_disclaimer_consent` **applied 2026-12-29**. No package, no formula change, no text approved, registration closed. Details: `docs/legal/README.md`, `docs/backend/operations.md`, `docs/backend/security.md`, "Public accounts" |
| P2L-LEGAL-FINALIZATION | Legal drafts compared with the code, brand and legal operator apart, version register, export and deletion on the consent page, tests of expired and used codes, costs of the Version 18 plans, one launch checklist | **Released 2026-12-29, awaiting owner verification** (PR #71, `26f4eaa`, on localhost and Vercel; `docs/backend/release-management.md`, "Release log"). No migration, no package, no formula change, no text approved, registration closed. Open: `docs/backend/launch-readiness.md`, "Consolidated launch checklist" |
| P2L-AUTH-EMAIL | Real email delivery: evidence for each stage from request to signed-in session, hosted checks without sending, comparison of email providers | **Blocked 2026-12-29 on the owner's mailbox check.** SMTP accepts messages; no receipt, no completed reset and no sign-in since 2026-12-23. Documentation only: no code, migration, provider change or purchase. Details: `docs/backend/security.md`, "Evidence by stage" |
| P2L-AUTH-EMAIL-R | Resend (Free plan) prepared: sender, DNS records, SMTP values, way back to Gmail, delivery tests, usage limits; a DNS check without credentials; at most 50 registrations a day for all visitors together | **Preparation complete 2026-12-29; sender domain, Resend activation and real mailbox verification deferred by the owner.** No migration, no package. Gmail SMTP stays, Resend is not connected, no delivery is confirmed, registration closed. Details: `docs/backend/security.md`, "Resend setup" |
| P2L-PRIVATE-TESTING-R | Owner-only private testing: Coming Soon page for visitors, sign-in for the owner's account alone, every implemented function at the Pro level, MT5 synchronization every 30 minutes enforced by the server, connector 1.6.0 | **Released 2027-01-01 (PR #77, `c0630bd`), awaiting owner verification.** No migration, no package, no formula change. State and open items: `docs/backend/release-management.md`, "Batch 6" |
| **P2L-PRIVATE-TESTING-R2** | **Active phase.** Invitation-only testers beside the owner, each in a workspace of their own; the Windows app is named GoTradeBuddies Connector, version 1.6.1 | **Implemented 2027-01-01.** No migration, no package, no formula change. State and open items: `docs/backend/release-management.md`, "Batch 7" |
| P2L | Public deployment on Vercel (owner authorization required): rotate exposed credentials before public access; production environment variables; Supabase production authentication URLs; Vercel deployment; public email registration with no per-user owner approval; approved SMTP rate limits; verify real email delivery, registration, login, password recovery, MT5 sync and workspace isolation; production acceptance tests | Not started |

## Private testing (active, since 2026-12-31)

Owner decisions, 2026-12-31 and 2027-01-01. GoTradeBuddies is in private testing by the owner and the testers the owner invites. This pauses public testing; it does not cancel the public
deployment policy below.

- A visitor sees the Coming Soon page. Only the owner and approved testers can sign in; registration stays closed.
- Everybody who can sign in has every implemented function at the Pro level, without subscription, trial or payment. The 8-account, 100 MB, upload, import and isolation limits stay.
- Every MT5 account synchronizes every 30 minutes. The server enforces it (`docs/backend/mt5-integration.md`, "P2L-PRIVATE-TESTING-R").
- **Deferred:** commercial billing, the marketing website, public registration and Phase 3.

## Temporary public repository

Owner decision, 2026-12-24. The repository is temporarily public during development so CI runs on standard GitHub-hosted runners without
charges; return it to private after development, subject to final owner approval. Phase 3 remains on hold; local-first MT5 synchronization
remains approved. No production deployment is authorized by this change. Rules: `CLAUDE.md`, section Temporary Public Repository.

## Public deployment policy

Permanent owner decision, 2026-12-24. TradeAxis launches as a public multi-user application on Vercel. There will be no separate private
beta, invitation-only registration or email allowlist, and public registration never needs the owner to approve each user. Until P2L, keep
the personal authentication settings, the official Supabase project and the Gmail SMTP credentials, and do not deploy. Details:
`docs/backend/deployment.md`.

## Development and controlled release policy

Permanent owner decision, 2026-12-27. Every change is built and tested on localhost first, reviewed by the owner, merged through a pull request with
every CI check passed, and collected in a release batch. Only an approved batch is deployed to Vercel, by hand, and then verified on the hosted
application. Migrations and deployments are approved separately; critical security fixes may be expedited.

Order after the first real deployment (P2L.3):

1. **Legal and consent system, before public trader access:** Terms of Service, Privacy Policy, Trading Risk Disclaimer, MT5 Connection Agreement,
   Screenshot Consent, Acceptable Use Policy, Cookie Policy and Data Retention Policy, with versions, registration checkboxes, enforcement on the
   server, timestamps, history, new acceptance after material updates, and the documents in Settings. Qualified review and owner approval come first.
2. **Public registration**, when every launch gate has passed.
3. **Subscription and refund terms**, before commercial billing (Phase 3, on hold).

Steps, pending deployment checklist, rollback and state of each legal document: `docs/backend/release-management.md`.

## Brand (owner decisions, 2026-12-26 and 2026-12-27)

**GoTradeBuddies** is the final brand and **gotradebuddies.com** the final domain (this replaces the earlier TraderBuddies proposal).
P2L-AUTH-R applied the brand, the TAKI mascot and the approved colours to the web app: `docs/design/brand.md`. The Windows connector keeps its
name until a phase of its own, and internal names stay. Nothing is configured for the domain. Phase 3 stays on hold.

## Public testing access and future pricing

Permanent owner decision, 2026-12-26.

- During P2L public testing every registered tester gets every implemented dashboard function free of charge, at the planned Pro level:
  up to 8 connected MT5 accounts, near-real-time synchronization, automatic history and journal, broker-permitted screenshots, analytics,
  financial reports, strategies, calendar, certificates and imports. The P2K.4 limits stay on.
- No payment, checkout, card, feature lock, automatic charge or trial expiry during public testing.
- Profile and ranking visibility is private by default. Public profiles and leaderboards belong to Phase 3 (on hold); none exists today, and a
  user's profile can be read only by that user.
- No payment information is asked for. The 100 MB workspace storage, the 8-account limit and the upload and import limits stay on.

### Subscription plans (commercial planning targets, Phase 3, on hold)

Owner decision, roadmap Version 18, 2026-12-28; confirmed 2026-12-29. **Synchronization targets revised by the owner on 2026-12-31** (before: Essential every 4 hours, Advanced
every 15 minutes, Pro adaptive). They stay subject to the owner's review and to a check of the real costs. It replaces the plans of 2026-12-26 with a lifetime Free plan, $14.99 and $29.99. Documentation only: nothing
here is built, billed or enforced, and the code has no plan, price or lock. Prices and quotas are proposals.

| | Trial | Essential | Advanced | Pro | Owner private testing |
| --- | --- | --- | --- | --- | --- |
| Proposed price a month | $0, 14 days | $21 | $49 | $109 | $0 |
| MT5 accounts | 1 | 3 | 5 | 8 | 8, the existing limit |
| Routine synchronization | Every 8 hours | Every 5 hours | Every 3 hours | Every 30 minutes | Every 30 minutes (built) |
| Analytics | Preview | Standard | Advanced | Full | Full |
| Portfolio folders | 1 | 5 | 15 | 50 | As built today |
| Storage | 10 MB | 100 MB | 500 MB | 2 GB | 100 MB, the existing limit |

- **14-day free trial only, no lifetime Free plan.** No payment to start it, and protection against repeated trials.
- After the trial, synchronization and dashboard tools pause until a plan is chosen. Sign-in, privacy settings, data export and account deletion stay available.
- MT5 synchronization depends on the subscription. The plan sets its frequency and the number of accounts; excess accounts pause and do not disappear.
- Infrastructure cost is kept down by that frequency. The estimates in `infrastructure-costs.md` use these plans since 2026-12-29; they are projections, not bills, and are checked against real use before a price is final.
- No automatic charge without explicit consent.
- A downgrade keeps every existing record.
- Entitlements and quotas are enforced by the server, never by the page or the connector alone.
- Security and privacy protections are the same on every plan.
- Costs, margins and abuse risks per plan: `docs/backend/infrastructure-costs.md`.

### Snapshot retention (built in P2K.8, not active)

Owner decision 2026-12-27: automatic deletion stays disabled and all detailed history is kept. Retention saves little money, and accurate history comes first.

| Data | Planned time |
| --- | --- |
| Detailed intraday snapshots | 7 days |
| Hourly aggregates | 90 days |
| Daily performance summaries | Long-term |
| Closed trades, journal entries, financial records | Kept, subject to the approved account-deletion and retention policies |

No record is deleted until the owner approves the policy (`docs/backend/data-retention.md`). An aggregate is a new row computed from
snapshots; it never changes a trade, a ledger entry or a total, because no financial figure is computed from snapshot history today.

## Deferred to the backend phases


- Permanent private file storage for certificates, screenshots and strategy images.
- MT5 CSV compatibility.
- Imported trade correction and audit history.
- Financial rounding policy (half-cent averages differ from V13 by 1 cent).
- Persistence of trades, strategies, goals, journal records and certificates (accounts and prop firms: P2D; financial records: P2E).
- Receipt files for financial records (private file storage).

These gates still apply when that work begins:

- Supabase PostgreSQL and Auth, with Prisma as the sole migration authority.
- No further migration, remote database access, broker connection or deployment without owner authorization.
- The financial integrity and security rules in `CLAUDE.md`.

This file is the only roadmap. The earlier one (server commit `db1b2f3`) was superseded by the owner on 2026-12-21, never recovered or inspected.
Historical record: `docs/backend/implementation-plan.md`.
