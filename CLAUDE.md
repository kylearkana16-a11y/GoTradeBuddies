# GoTradeBuddies (repository TradeAxis) — Project Instructions

## STRICT TOKEN MODE V2

These rules apply to every future task in this repository.

- One phase, one focused objective.
- Work only within the explicitly authorized scope.
- Zero subagents unless the owner authorizes them.
- No full repository audits unless explicitly requested.
- Use targeted searches and relevant line ranges.
- Never repeatedly read entire files.
- Never repeatedly read all project documentation.
- Read docs/frontend-progress.md when resuming frontend work
  and docs/backend/implementation-plan.md for backend work.
- Inspect only files necessary for the current task.
- Reuse existing components, utilities and services.
- Do not rebuild completed functionality.
- Avoid duplicate tool calls and repeated inspections.
- Keep terminal output concise.
- Suppress verbose successful command output when safe.
- Preserve full relevant error details when debugging.
- Run focused tests for the current phase.
- Run typecheck and build at appropriate checkpoints.
- Do not repeatedly run successful checks without
  relevant code changes.
- Do not run full visual regression during every phase.
- Do not generate unnecessary documentation.
- Do not provide lengthy progress narration.
- Do not explain routine implementation decisions.
- Final reports must not exceed 300 words.
- Never fabricate test results or verification evidence.

## Context Management

- Target 20k–40k context tokens per focused phase
  where practical.
- This is a working target, not a guaranteed hard limit.
- If context grows excessively, stop expanding scope.
- Save a concise checkpoint before context compaction
  or starting a fresh session.
- Continue from the checkpoint instead of reconstructing
  the entire conversation.
- Do not automatically start another phase.
- Stop after completing the authorized phase.

## Design Authority

docs/design/TradeAxis_UI_Preview_V16.html is the approved
visual reference. It supersedes V13 for visual design only.
Existing functionality, routes, filters, state and financial
calculations in this repository remain authoritative.
V13 stays in docs/design for phases not yet modernized.

- Reproduce the V16 visual design faithfully.
- GoTradeBuddies dark and light themes (docs/design/brand.md):
  navy and blue for the brand and actions; green, red and amber
  only for gains, losses and status.
- Compact cards with subtle borders and gradients. No forced
  square aspect ratio or excessive whitespace.
- Bold financial numbers with tabular numerals.
- Recharts area charts: gray gradient fill, thin line,
  crosshair and tooltip. Plot only real data points.
- Inter is served locally. Icons come from Lucide.
- Do not redesign or reinterpret the approved UI.
- Read only the relevant reference sections.
- Preserve typography, colors, spacing and alignment.
- Preserve navigation and component placement.
- Preserve light and dark modes.
- Preserve responsive behavior.
- Use shadcn/ui components with V16-specific styling.
- Do not introduce generic component-library styling.
- Keep the interface clean and minimalistic.
- Metric cards group a short label, a value and at most one
  line of useful context.
- Avoid unnecessary descriptions, badges and decorations.
- Retain essential warnings and data limitations.
- Trader profile stays at the bottom of the sidebar.
- Overview displays one finance section at a time.
- Account choices follow the selected finance type.
- Dedicated account and strategy pages must remain
  full-page views.

## Engineering Standards

- Next.js App Router and TypeScript.
- Tailwind CSS and shadcn/ui.
- Reusable components before new components.
- Server Components by default.
- Client Components only where interaction requires them.
- Separate UI, fixtures, state and future backend services.
- No monolithic HTML implementation.
- No iframe-based application.
- No unnecessary dependencies.
- Do not modify existing test expectations to hide failures.
- Fix root causes, not symptoms.

## Financial Integrity

- Trading P&L and business cash flow remain separate.
- Net prop cash equals received payouts plus received
  refunds minus paid prop expenses.
- Prop ROI equals net prop cash divided by paid expenses
  multiplied by 100.
- Zero paid expenses returns N/A.
- Pending payouts are not received cash.
- Funded allocation is not personal cash.
- Broker deposits are not trading profit.
- Never silently combine different currencies.
- Multi-currency (P2G-R, automated in P2I-R2): keep the original amount
  and currency of every record; convert to the workspace reporting
  currency (default USD, the global display currency) only in
  `src/lib/finance/fx.ts`, once per record, with the saved rate of the
  record's own date (1 original = rate reporting; inverse only from the
  same day's rate; no floats). Rates are fetched automatically on the
  server only (`src/server/fx/provider.ts`: Frankfurter, ECB reference
  rates, free, no key; requests carry currency codes and dates only)
  and saved as ordinary rates, which are the cache. Days without a
  publication use the previous publication, named in the reference;
  today's rate stays provisional and unsaved; on provider failure a
  saved provider rate of the last 7 days is shown as stale. Manual
  rates and corrections remain an audited fallback. A missing rate
  leaves the record unconverted and disclosed, never zero, never 1:1.
  Rates are immutable; a saved record keeps its locked rate. Current
  balances use the latest saved rate. Realized R stays native net ÷
  native risk; returns stay in the account's currency.
- Preserve failed challenge costs and history.
- Strategy assignment does not automatically attribute
  trades to a strategy.
- Unclassified trades remain Unassigned.
- Do not fabricate missing financial values.

## TradeAxis Design and Data Contract

1. Preserve the approved premium shadcn/ui design.
2. No unauthorized UI/UX redesign.
3. Myfxbook is a functionality reference only.
4. One shared financial ledger and one analytics engine (`src/lib/finance`, `src/lib/analytics`).
5. No duplicated formulas across pages. Definitions: docs/analytics/metric-definitions.md.
6. Trading performance is separate from financial cash flow.
7. Capital transfers are neither expenses nor revenue.
8. General expenses do not require a trading account.
9. Pending payouts are excluded from received cash.
10. Daily, weekly and monthly calendar totals reconcile.
11. Planned RR and realized R are separate metrics.
12. Reports derive from the existing data sources.
13. Unknown metrics remain unavailable.
14. Never fabricate broker or production data.
15. Archiving preserves every historical record and total.
16. Permanent deletion requires exact-text confirmation.
17. Follow Strict Token Mode.
18. Use phased local commits and checkpoint documentation.
19. No unauthorized deployment or database change. Push and merge follow the Git and Release Rules.

## Permanent Metric, Scope and Performance Rules

1. Preserve the approved TradeAxis UI/UX.
2. Every metric has valid source inputs, a documented calculation and a supported output scope.
3. Never hardcode computed financial outputs or fabricate missing broker information.
4. All Finances uses the shared portfolio aggregation. Account percentages are never added or averaged.
5. The Performance chart and Monthly Analytics share one scope. All account charts share the analytics engine.
6. Shared calendars reconcile daily, weekly and monthly.
7. Planned RR and realized R stay separate. A missing initial risk is not 0R.
8. Financial cash flow stays separate from trading P&L.
9. Do not duplicate mobile controls unnecessarily. Never hide a financial value to fix overflow.
10. Profile before optimizing, and measure the production build before any performance claim.
11. Validate cache invalidation after every kind of record change.
12. Preserve the archive and hard-delete contracts.
13. No unauthorized database or production change.
14. Profit retention is a trading metric: net P&L / gross winning-trade profit. Financial profit margin is a business metric:
    net financial result / received payouts. Never swap, merge or clamp them. No denominator means N/A.
15. Charts that start below the fold use `defer`. Tell a tap from a click by the event, never by the device.
16. Total realized R is the sum of the valid signed trade values. Never average it or divide a total P&L by one risk.
17. A calendar display shows only its own figures, in days, weekly totals and the monthly summary. A weekly total holds nothing else.
18. Disclose incomplete R coverage once per calendar, in the R displays only, never in every cell.
19. Every monthly chart draws itself without any action. Opening a month is optional.
20. No optimization may keep valid content hidden: never tie its first draw to idle priority.
21. Prefetch a detail page only when the reader is about to open it (`open.intent` in `src/state/use-open.ts`). Never prefetch a whole table or calendar.
22. Open pages through `useOpen`, `useNavigate` or `ButtonLink`, never `router.push`: they show the destination's skeleton (`page-skeleton.tsx`) at once.
    The shell stays. No minimum duration, no figures in a skeleton, and no old page in sight under a new heading.
23. Measure navigation with a slow server and a slow processor too. A fast local server hides both the gain and the cost.

## Security and Backend Boundaries

- Supabase PostgreSQL and Supabase Auth.
- Prisma is the sole migration authority.
- One remote Supabase project during personal use, official and only: srrkstlurqsajqsikcwm
  No separate or paid development project is required. Staging and production may be split later.
- One more project exists only for encrypted backups and recovery (owner, 2026-12-27): owzfenmgdeymqmgvzcud. It never replaces the official one, never
  gets a migration, a table, a user or readable data, and is never linked to this repository. Its key stays in the operator's own file, never in
  `.env.local`, the app, the connector or a host.
- Only reviewed, non-destructive migrations reach it. Never reset, truncate, `db push` or drop there.
  The earlier project is retired: never inspect, link or query it.
- Never expose credentials or secrets. Inspect `.env.local` only with `npm run env:check`; never grep, cat, cut or print its lines,
  and never display a complete connection string (P2G-R-S, docs/backend/security.md).
- Never use real financial records as test fixtures.
- No fake production authentication.
- No database or migration changes without authorization.
- No remote Supabase access during frontend-only phases.
- No real broker connections during frontend-only phases.
- No automatic trade execution.
- Synthetic demo data must remain distinguishable
  from production data.

## Backend Rules

Design: docs/backend/. These rules are permanent.

1. Preserve the approved frontend UI/UX. The backend supplies records; it does not redesign pages.
2. One source of financial truth: the shared ledger and the engine in `src/lib`. Never re-implement a metric in SQL or in an endpoint.
3. Authorize every read and write on the server, from the verified session. Browser checks are never enough.
4. Isolate users: a workspace check in the query, and RLS on every table. The app never connects with a role that bypasses RLS.
5. A new table ships with its policies and its User A / User B tests.
6. Keep secrets outside tracked files, logs and browser code.
7. Never fabricate financial or trading records.
8. Keep synthetic and production data separate. Fixtures never reach a real workspace.
9. Preserve precision: exact decimal storage, no floating-point columns (docs/backend/financial-precision.md).
10. Imports and transactions are idempotent through database constraints, not only through a preview. P2I MT5 CSV import: deal table,
    per-file column map, no layout claimed as verified; preview writes nothing; confirmation re-parses on the server and must match the
    reviewed digest (docs/backend/mt5-integration.md "P2I"). P2I-R: native MT5 HTML/XLSX reports read as saved (layout checked
    exactly, deals matched to positions only when unique, report only into its own login/server); real samples are never committed.
    P2I-R2: no destination choice; the server detects the one registered account of the file's login, server and currency inside
    the signed-in workspace, on preview and again on confirmation; missing, ambiguous or mismatched identities block the import
    (never the file name). A report's broker summary is kept as an `import` snapshot only when consistent.
11. Keep an audit history of corrections, imports and deletions.
12. Files stay private (P2H, hardened in P2H-R; docs/backend/security.md "Private file storage"): one private bucket `workspace-files`,
    random server-generated keys `{workspace}/{purpose}/{uuid}` never sent to the browser, Storage policies through
    `app_storage.object_access`, signed URLs of 5 minutes requested per view and never stored or logged, validation by content, no public
    URL, no base64 in rows, no uploaded file in Git. Strict token mode: never give the browser a Storage upload authorization (no signed
    upload URL: Storage checks it only when issued and writes as superuser). The browser sends bytes to `/api/files/{id}`; the server claims
    `validating` with a one-time write token, validates in memory, writes once without upsert, reads back and compares SHA-256, then marks
    `ready`. Only `ready` files are shown or signed. Storage calls use the user's own session; never the service role key at runtime.
    Objects are removed through the Storage API, never by SQL. Say "Saved" only after the server validated, verified and linked the file.
13. Never run destructive or automated tests against the official project: they use a local or CI database (`npm run test:db`).
    Synthetic records there live in a workspace with `is_test`, and cleanup targets only that named workspace.
14. Prisma Migrate is the only migration history.
15. MT5 integration is read-only. No trade function, no trading password.
16. No deployment and no production migration without explicit authorization.
17. Before each migration of the official project: read-only inspection, a backup, a green CI run and the checked address
    (docs/backend/operations.md). Server code reaches the database only through `withUser` in `src/server/db.ts`.
18. `main` on GitHub is the only source of truth. The old Manus server workspace and its commit `db1b2f3` are superseded by the owner:
    never try to recover them.

## Owner Automation Requirements (P2H, P2I, P2J)

Permanent owner requirements, recorded 2026-12-23. P2J was built 2026-12-24 (PR #41; migration applied 2026-12-24; owner guide:
docs/backend/mt5-connector-guide.md). Contract: docs/backend/mt5-integration.md ("Owner automation requirements", "P2J: implemented").

1. A connected MT5 account needs no manual trade entry. P2J syncs read-only: balance, equity, floating P&L, margin, free margin, open positions,
   orders where available, closed trades and deals, entry/exit prices, timestamps, direction, volume, commission, swap, execution costs,
   broker identifiers and source provenance. Floating P&L (clarified 2026-12-23): MT5-reported account and position profit first; never
   equity minus balance unconditionally (credits, swaps, fees per broker semantics); no authoritative or verified value = N/A; keep sync
   time and stale indicators. It creates or updates the trade and journal records and recalculates Overview, Accounts,
   Calendar, Analytics, Strategies and Reports. Trading P&L stays separate from the financial ledger.
2. Risk: keep the original stop loss and take profit when available. Original monetary risk and planned RR only from sufficient inputs.
   Realized R = net P&L / original monetary risk. Never infer an unknown initial risk.
3. Screenshots: P2H stores captured and uploaded trade screenshots privately. P2J evaluates automatic chart capture at entry and exit, only
   after checking ACG and broker compatibility; it keeps account ID, trade/deal ids, symbol, timeframe and capture time; never captures other
   desktop content or credentials; never fabricates a historical screenshot; records capture and upload failures as they happened.
4. Permanent owner decision (P2F-R, 2026-12-23), superseding every earlier manual-entry fallback: "TradeAxis does not support manual trade creation. Trading execution records originate from authorized broker synchronization or supported broker CSV imports. Journal annotations remain editable."
   No route, action or endpoint may create a trade by hand, and none may be added for tests (fixtures go straight into a disposable database).
   Historical manual records keep their ids, journal, strategy, risk, audit history and Manual source; never relabel them as MT5 records or
   delete them without a separately approved cleanup. Only P2I (CSV) and P2J (sync) ingest trades. A historical manual trade that later matches
   CSV or synced data is not duplicated, and its annotations are never silently overwritten.
   Duplicates (clarified 2026-12-23): broker identifiers scoped to account and broker server decide; deals, positions, partial closes and
   multiple executions stay distinct; matching symbol, direction, volume, prices and times is only a candidate; never merge or delete on
   similar details alone; ambiguous matches need owner confirmation; journal annotations and strategy attribution are kept.
5. Broker-sourced financial and execution fields are protected from ordinary edits; corrections only through audited overrides where
   supported. Strategy, journal notes, lessons, improvements, reviews, extra images and supported risk annotations stay editable through one
   Save Journal that writes them in one transaction and never an execution value. A sync never erases journal content.
6. Connection safety: read-only connector; no order placement, change or close; no broker master password in Supabase; no fake Connected
   status; show the real last sync time and offline, stale and failed states.
7. Connector (P2J): never a service-role key in the connector; device tokens hashed and revocable; owner approval before any sync; the
   source audit in tests/unit/connector.test.ts (no trade function, one WebRequest) must never be weakened.
8. Desktop connector (P2J-R, 2026-12-24, primary method; EA = fallback): `connector-desktop/` (Python, PyInstaller + Inno Setup,
   unsigned, per-user install). The MT5 Python API exposes trade functions: `readonly.py` neutralizes them and allow-lists reads, and
   tests/test_connector.py scans for trade calls; never weaken either, never call `login`, never launch or switch a terminal, one worker
   process per terminal, identity checked before and after every read. Authorization = browser approval + single-use PKCE-style claim
   (`/connector/authorize`, `/api/connector/v1/desktop/claim`); tokens DPAPI-protected on the PC. The built installer in
   `public/connector/` is git-ignored. Guide: docs/backend/desktop-connector.md.
9. Automatic screenshots (P2J-R1, migration `20261225000000_automatic_trade_screenshots`, owner-approved and applied 2026-12-25; real
   screenshot acceptance PENDING until a broker-approved account exists, never claim it earlier): optional, consent
   per account, all switches default OFF. Capture-only EA `connector-desktop/mql5/TradeAxisCapture.mq5` (source audit in
   tests/test_capture.py: no trade, network or DLL calls, never weaken). The connector never touches Storage: single-use 120 s ticket,
   bytes held in `trade_captures` (bounded), published by the owner's own session through `storeFile`. Never attach a capture to a
   trade not matched by its synced deal ticket. Never offer, enable or install it on an Alpha Capital Group Free Trial account or
   where MT5 reports Expert Advisors disabled; never bypass a broker restriction; never present a generated chart as an MT5 capture;
   publication only after authorization is re-checked (consent, side, eligibility, active device). Guide: docs/backend/automatic-screenshots.md.

10. Connection codes (P2J-R2, no migration): the main way to authorize TradeAxis Connector. Code = 12 characters, 10 minutes, one use, up to
   20 owner-selected accounts, stored only as SHA-256 per account row; a new code ends the previous one. One answer for wrong, expired,
   replaced and used codes; never log a code. The connector sends an account's first synchronization only after the owner clicks
   Sync This Account, and compares login, server and currency before and after every read. Screenshot settings exist only in the web app.
   Security: docs/backend/security.md, "Connection codes".
11. Motion and direction (P2J-R2): durations and rules only in `src/app/motion.css`, components in `src/components/ui/motion.tsx`; move
   opacity, transform and colours only, everything off under reduced motion, never delay or fake a result. Trading direction is always
   `SideBadge` (BUY green, SELL red, word and arrow, independent of P&L). Live figures come from `state/live-store.ts` alone: no second
   poll. Overview's Live MT5 Data stays directly below the Trading Calendar and never adds Real and Demo.
12. Live figures on several servers (P2K.7; `docs/backend/mt5-integration.md`): one overwritten, unlogged row per account, reached only through
   `app.live_*` and `src/server/live-shared.ts`. Never store a price movement as history, never keep live state in one process only, and never
   give the browser a Supabase key or channel for it.
13. Scheduled synchronization (P2L-PRIVATE-TESTING-R, in force; `docs/backend/mt5-integration.md`): the server takes an account's records once in 30 minutes, from every
   connector version. Only the server decides the interval, from the last complete synchronization it saved; never trust the connector for it. An early message stores and acknowledges
   nothing. Never call scheduled figures live, and keep connection and freshness apart. `TRADEAXIS_SYNC_SECONDS` is for local test stacks only.
   Adaptive synchronization (P2K.7-R), kept for a local stack and later plans: the connector reads MT5 every second on the PC and decides there what is
   worth a request. Prices wait for the cadence (2 s with a page open, 15 s without, 60 s with nothing open); a new, changed or closed position,
   order or deal never waits. A refusal never makes a connector ask more often: it backs off with jitter and keeps `Retry-After`. Connector work on
   the server goes through `inPlace` (`src/server/connector-load.ts`), so a start with many devices cannot fill the connection pool. Figures nobody
   confirmed for 20 s are never called Live.
14. Snapshots are not history of record: moving prices add one at most every 5 minutes, a balance or credit change at once. Never delete them
   outside the P2K.8 retention job, and never set `ops_settings.snapshot_deletion` without the owner's approval of `docs/backend/data-retention.md`.
15. Operations (P2K.8; `docs/backend/operations.md`, "Background jobs"): every job goes through `app.ops_begin` / `app.ops_end`, starts disabled and is
   switched on only by the owner. The app never gets the service role key, `pg_dump` or a backup key: backups and object cleanup are operator scripts in
   `scripts/ops`. A metric is a fixed name with a number: never an address, id, email, token, URL or private amount. Keep measured, estimated
   and billed costs apart. New private-file purposes and references must be added to the exclusions in `scripts/ops/cleanup.mjs`.
   The second copy (P2L.1-R; `scripts/ops/offsite.mjs`, `docs/backend/disaster-recovery.md`): encrypted files only, never a key; it has no command that
   overwrites or deletes, and none may be added without the owner's approval of retention. No schedule without approval.
16. Connector releases (P2K.9; `docs/backend/connector-distribution.md`): a connector trusts only the signed release statement, never a server, an address or a bare checksum. Never
   weaken a check in `update.py`, follow a redirect, allow a downgrade, or install without the user's click. Private release keys stay outside the repository and the
   server. Setup keeps the working version until the new one passed its self-test. No public installer, production key, certificate or host without the owner's approval; never
   call the installer trusted by Windows while it is unsigned.
17. Long histories (P2K.10): a calculation goes through the trades once; use `byDate`, never a filter of all trades per day. Trades are read by `tradesOf` as packed pages: a new column goes into
   `COLUMNS`. Launch gates and their state: `docs/backend/launch-readiness.md`; never call a gate or an owner acceptance done without evidence.

## Personal Authentication Rules

Flows and reasons: docs/backend/security.md. These rules are permanent.

1. Personal use only until P2L (see Public Deployment Policy): one owner account on the one official project. Registration and anonymous sign-in stay off in Supabase itself
   (`supabase/config.toml`), and the server accepts only `TRADEAXIS_OWNER_ID` and the approved `TRADEAXIS_TESTER_IDS`. Never use `shouldCreateUser: true`.
   P2K.5 built public registration behind `TRADEAXIS_REGISTRATION=open`. Never set it, or `enable_signup`, for the official project before P2L, and
   never mark a legal text approved (`src/lib/consent.ts`) without the owner. Rules: security.md, "Public accounts".
2. Email goes out through the owner's Gmail (custom SMTP set by the owner in the dashboard 2026-12-23, 10 messages an hour), with the
   GoTradeBuddies templates in `supabase/config.toml`; `[remotes.production]` there holds the hosted addresses. When no email arrives, first follow
   `docs/backend/security.md`, "When an email does not arrive": an address without an account never gets one while registration is closed. Never ask for, print or store the app password; never add `[auth.email.smtp]` to the
   config. Do not send test messages without need.
   State 2026-12-29 (P2L-AUTH-EMAIL): SMTP accepts, receipt is **not** confirmed. Record each stage apart (`security.md`, "Evidence by stage"); never change the email provider without the owner.
   P2L-AUTH-EMAIL-R: the owner approved **preparing** Resend, Free plan only (`security.md`, "Resend setup"). Not connected; sender domain, activation and mailbox tests are **deferred by the owner** (2026-12-29): do not start them without a new approval. Gmail stays until every test there has passed. No upgrade, no marketing email, no key outside Supabase's page.
3. Google OAuth is deferred. Public registration and onboarding are built (P2K.5) and opened in P2L. No purchase or subscription without the owner.
4. `NEXT_PUBLIC_APP_MODE=personal` is fixed at build time. Anything else is the demo. Run the browser suite on a demo build.
5. The app connects only as `tradeaxis_app` with `sslmode=verify-full`. `DIRECT_URL` is for authorized migrations and `npm run db:app-role`.
6. Every page, action and data function takes the user from `requireUser()` or `verifiedViewer()`, never from input and never from
   `getSession()`. RLS stays the second check.
7. A new password needs a recent emailed link or code, or the current password (Settings, Security). Answers never reveal whether an address has an account.
8. A personal workspace starts empty. No synthetic record, no fixture and no private record in browser storage.
   Saved records come only from the server (`src/server/dal/`); a failed or unfinished read is shown as such, never as an empty workspace,
   and never falls back to sample records. A form never claims to save what has no table yet.
12. A demo account's money is virtual: it holds no account-specific ledger entry. A real cost of testing is a general expense, which may
    link the demo account and stays a real expense.
9. Signing out loads the login page anew, so nothing private stays in memory. Never replace that with a client navigation.
   An open page asks `/api/session` at each navigation (`src/state/session-guard.ts`), because prefetched pages open without a request. Never remove that check or answer it in the browser.
10. Leave `appendPkceFlowIdToRedirects` off: Supabase checks a link against the account's latest request, even a refused one, so the shared
    verifier is the right one and a verifier per link fails (tested in CI).
    Never say that a message was sent or delivered: Supabase's answer proves neither. The real cause goes to the server log only.
11. Sign-in and registration tests (`npm run test:auth`, `npm run test:auth:public`) use a disposable local stack only, never the official project.

## Public Deployment Policy (permanent owner decision, 2026-12-24)

Full plan: `docs/backend/deployment.md`.

0. **Active (P2L-PRIVATE-TESTING-R, extended by the owner 2027-01-01 in R2): invitation-only private testing.** Visitors see the Coming Soon page; only the owner and testers the owner approved
   by name sign in, each to a workspace of their own, with every implemented function and no subscription. Public registration, billing, the marketing website and Phase 3 wait for the owner's word.
   This pauses rules 1 and 6 below; it does not cancel them. A tester is a Supabase user ID in `TRADEAXIS_TESTER_IDS` at the hosting provider (`docs/backend/deployment.md`, "Approved testers").
   Never mark an address as proved by hand, and never write the address or ID of the owner or a tester into the repository, a pull request or a CI log.
1. TradeAxis launches as a public multi-user application on Vercel. No separate private beta, no invitation-only registration and no email
   allowlist. Public registration never requires the owner to approve each user. Every new user gets their own workspace automatically.
2. During development, keep the existing phase sequence, the personal authentication settings below, the official Supabase project and the
   owner's Gmail SMTP credentials. Do not deploy early and do not start a later phase early.
3. P2K builds and tests public readiness without deploying it: registration, email verification, password recovery, configurable email
   limits and resend cooldown, automatic individual workspaces, anti-spam and registration abuse protection, multi-user isolation across all
   modules, and automated security and regression tests.
4. P2L deploys, and only with owner authorization. First rotate the exposed credentials before public access. Then configure production
   environment variables, Supabase production authentication URLs and Vercel, enable public email registration, set the approved SMTP rate
   limits, verify real email delivery, registration, login, password recovery, MT5 sync and workspace isolation, and run production
   acceptance tests.
5. No paid service without the owner's approval.
6. Public testing access (permanent owner decision, 2026-12-26): during P2L every registered tester gets every implemented function free, at
   the planned Pro level, up to the 8-account limit. The P2K.4 limits and all security rules stay on. Never add a payment, checkout, card
   request, feature lock, automatic charge or trial expiry. The later 14-day trial, Essential, Advanced and Pro belong to Phase 3 (on hold; no lifetime Free plan):
   `docs/ROADMAP.md`, "Subscription plans".
7. Profile and ranking visibility is private by default (permanent owner decision, 2026-12-26). Public profiles and leaderboards belong to
   Phase 3 (on hold).
8. Never open registration before every line of `docs/backend/deployment.md`, "Launch gates", is verified.
9. Browser and hosting protection (P2K.6; `docs/backend/security.md`): never loosen the policy in `src/lib/security-headers.ts` to silence a browser
   error, and add no inline script without the nonce. Every new route under `/api` checks who asks first; one that changes something is reached only
   from our own origin (`src/server/origin.ts`). Files go through a route with `readBody`, never through a server action. Never set the Turnstile keys
   for the official project without the owner, and never put `DIRECT_URL` or the service role key at the hosting provider.
10. Credential rotation (P2L.1; `docs/backend/security.md`, "Credential rotation"): only with the owner's explicit approval, in the written order, each old credential proved refused, never
   restored. The detailed plan is private: never commit it to a pushed branch. Never ask for a new secret in chat; the owner types it into `.env.local`.
11. Deployment destination (owner decision, 2026-12-27; `docs/backend/deployment.md`, "Deployment destination"): Vercel team `keion-cmds-projects`, project
   `gotradebuddies`, from this repository. The project exists since 2026-12-27 with a demo of synthetic data behind the Vercel login. Link or deploy nothing else before P2L.3, which starts only after P2L.1-R is complete. Then
   deploy with registration closed and verify before inviting testers. Automatic production deployment stays off until the owner approves it. Never put a credential of the
   backup project at the hosting provider, and buy neither Vercel Pro nor anything else without the owner.

## Development and Controlled Release Policy (permanent owner decision, 2026-12-27)

Runbook, pending deployment checklist and release log: `docs/backend/release-management.md`.

1. Local first: build and test every feature, UI change, bug fix and backend change on localhost. Vercel keeps one stable version. Never deploy each minor change.
2. Mandatory order: develop locally, dedicated feature branch, test functionality and security, verify financial accuracy, owner review, pull request, all required
   CI checks, consolidated release, deployment approval, deploy the approved release to Vercel, verify the actual hosted application. Keep a rollback and recovery procedure.
3. Collect approved updates in the pending deployment checklist: features, bug fixes, database changes, environment configuration, test results, security findings,
   release notes, rollback instructions. Never deploy an incomplete feature. A critical security fix may go out as an expedited release, with the same approvals and checks.
4. First priority after the first deployment, before public trader access: the legal and consent system. Documents: Terms of Service, Privacy Policy, Trading Risk
   Disclaimer, MT5 Connection Agreement, Screenshot Consent, Acceptable Use Policy, Cookie Policy, Data Retention Policy. Subscription and refund terms come before
   commercial billing.
5. That system needs versioned documents, registration checkboxes, enforcement on the server, acceptance timestamps, consent history, new acceptance after a material
   update, and the documents in Settings. Keep mandatory consent separate from optional marketing and screenshot permissions. Drafts need qualified review and the
   owner's approval before public launch.
   Drafts of every document exist since 2026-12-28 (P2L-LEGAL-DRAFT; `docs/legal/README.md`). Change a text in `src/lib/legal-texts.ts` with its version, then run
   `node scripts/legal-review.mjs`. A text says only what the app does. Never fill in the operator's legal name, a registration, licence, address or effective date, and never
   set a version `active`, without the owner. The operator is not confirmed and no business is registered.
   Consent versions (P2L-LEGAL-DRAFT-R): `draft` and `active` in `src/lib/consent.ts` are apart. Only `active` makes a document mandatory, and only the owner's approval sets it. The owner approved
   `20261231000000_disclaimer_consent`; it is applied to the official project since 2026-12-29 (released with PR #69), so `DISCLAIMER_RECORDED` is true. That puts no text in force. Never delete an acknowledgment to roll it back.
   `TRADEAXIS_REHEARSE_POLICIES` belongs to local tests only.
   Operator (P2L-LEGAL-FINALIZATION, 2026-12-29): GoTradeBuddies is the brand and "Gotradebuddies" only the owner's provisional operator name, never a legal name; the business
   registration is pending. Fill `OPERATOR.legalName` only with a name the owner confirmed. A changed legal text gets a new version (`docs/legal/versions.json`). Whoever refuses a
   version in force can always export and delete on the consent page. Launch state: `docs/backend/launch-readiness.md`, "Consolidated launch checklist".
   Released 2026-12-29 (PR #71, `26f4eaa`) with every text a draft and registration closed. Owner acceptance is pending, and a release is never an acceptance or a legal approval.
6. Safeguards: no automatic production deployment, unapproved paid service, unauthorized database migration, destructive operation, financial formula change without
   review, public registration before the launch gates pass, or commercial feature without the owner's approval. A migration and a deployment are approved separately.

## Temporary Public Repository (owner decision, 2026-12-24)

1. The GitHub repository is temporarily public during development, so that GitHub-hosted CI runs without a paid plan. Return it to private
   after development, subject to final owner approval.
2. Before going public a security preflight found no credential, backup, or user or financial record in any branch, commit, pull request,
   CI log or artifact. The owner accepted that commit author metadata shows personal email addresses. Never commit a secret: the repository
   is readable by anyone.
3. Actions: only GitHub-owned actions, workflow token read-only, approval required for every external contributor's pull request, no
   repository secrets. CI uses only the disposable database on the runner. Never expose production credentials to a pull request workflow.
   Secret scanning and push protection are on. Dependabot alerts and security updates are on (2026-12-24).
4. Phase 3 remains on hold. Local-first MT5 synchronization remains approved.
5. This change authorizes no production deployment, database change, migration, registration change, paid service or new phase.

## Brand (owner decision, 2026-12-27, P2L-AUTH-R)

GoTradeBuddies is the brand, gotradebuddies.com the official domain (not connected yet), TAKI the mascot. Names, logos, artwork, colours, the sign-in
layout and the internal names that must stay: `docs/design/brand.md`. Never show "TradeAxis" to a user, except for the Windows app TradeAxis
Connector until its own rebranding phase, and never rename an internal identifier without a compatibility review. Never change the originals in
`public/Images`, and never generate or redraw a logo or mascot. The sign-in panel is a layered composition
(P2L-AUTH-R2, 2026-12-28): never put a single poster picture back, and keep TAKI's hand clear of the form.

## Git and Release Rules

- Verify repository and Git status before editing.
- Preserve existing owner changes.
- Never discard unrelated work.
- Never use git reset --hard or git clean -fd.
- Stage only explicitly reviewed files.
- Commit verified phase changes locally.
- Update roadmap and progress status after every phase.
- The owner reviews a validated change before its pull request (2026-12-27, replaces merging
  authorized phases without asking again). Once accepted, push it and merge it through the
  pull request. A merge is never a deployment approval.
- Merge only when every check passed on the head commit. Branch protection on `main` (2026-12-24) requires a pull request and all 8
  CI checks, up to date with `main`, for administrators too; still verify the run (`.github/workflows/ci.yml`) with `gh pr checks`.
  Never merge a failed, cancelled or unfinished run, and never weaken the protection to get a merge through.
- CI holds no secret, never deploys and touches only its own disposable database. Keep one Playwright worker and no retries.
- Never push directly to main, force push or bypass a check.
- Never deploy without owner approval.
- A completed phase requires a clean working tree.
- If unfinished or unrelated changes prevent a clean
  working tree, report BLOCKED rather than discarding them.

## Final Report Format

Report only:
- Phase
- Completed work
- Changed files
- Validation results
- Remaining issues
- Commit SHA
- Git status
- Exact final status

Maximum 300 words.
Do not include unsolicited recommendations.
Stop after the final report.
