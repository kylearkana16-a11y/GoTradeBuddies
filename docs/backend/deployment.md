# Deployment plan

Permanent owner decision, 2026-12-24. The real application is not deployed yet; only a demo with synthetic data is, behind the Vercel login. P2L is the only phase that deploys, and it starts only when the owner
authorizes it.

## Decision

TradeAxis launches as a **public multi-user application on Vercel**.

- There will be no separate private beta, invitation-only registration or email allowlist.
- Anyone can register with email. No user waits for manual owner approval.
- Each new user gets their own individual workspace automatically. Workspaces are isolated in every module.
- Paid services need the owner's approval first. That includes Vercel, Supabase, email and rate-source plans.

## Controlled releases (permanent owner decision, 2026-12-27)

- Changes are built and tested on localhost first. Vercel keeps one stable version, and minor changes wait for the next consolidated release.
- Each deployment needs the owner's approval of the exact commit and batch. A database migration needs its own. A merge approves neither.
- After deploying, verify the hosted application itself. Keep the previous deployment ready for a rollback.
- The first work after the first real deployment is the legal and consent system. Public trader access waits for it and for every launch gate below.
- A critical security fix may go out as an expedited release, with the same approvals.

Steps, pending deployment checklist, hosted verification, rollback and release log: `release-management.md`.

## Deployment destination (owner decision, 2026-12-27)

The project exists since 2026-12-27. It holds only a demo with synthetic data behind the Vercel login: no environment variables, no Git link, no custom domain.

| Item | Value |
| --- | --- |
| Vercel team | `keion-cmds-projects`, https://vercel.com/keion-cmds-projects |
| Project name | `gotradebuddies` |
| Source repository | https://github.com/kylearkana16-a11y/TradeAxis |
| Main Supabase project | `srrkstlurqsajqsikcwm` |
| Dedicated backup project | `owzfenmgdeymqmgvzcud`: encrypted backup copies only, never used by the running app |
| Future domain | `gotradebuddies.com`, not configured |

The web app carries the brand since P2L-AUTH-R (`docs/design/brand.md`). The custom domain is a later step.

### P2L.3 steps

P2L.3 starts only after the P2L.1-R requirements are complete and the owner says so. The rules under "P2L: production deployment" below apply too, credential rotation first.

1. Check which account the Vercel CLI is signed in with. If it cannot open the team above, the owner runs `vercel login`.
2. Confirm the team's identity and its billing plan. If the plan does not allow this use, stop and ask: Vercel Pro and any other service need the owner's approval.
3. Use the existing project in that team, with the code of the repository above and no other.
4. Set only the environment variables listed in "P2L: production deployment", step 3, straight at Vercel: never in chat, GitHub or a log.
5. Keep the restricted database access: the app connects only as `tradeaxis_app`. `DIRECT_URL` and the service role key never go to Vercel.
6. Keep every credential of the backup project, and the backup key, outside the app and outside Vercel.
7. Keep `deploymentEnabled: false` in `vercel.json` until the owner approves automatic production deployment.
8. Deploy with registration closed, in Supabase and in the app.
9. Verify the deployment before inviting any tester.

## Until P2K and P2L

- Finish the existing phases in order (P2G-R accepted 2026-12-24): P2H, P2I, P2J, P2K and P2L. Start each one only when the owner authorizes it.
  No phase starts early.
- Keep the current personal authentication settings: registration closed in Supabase and only `TRADEAXIS_OWNER_ID` accepted
  (`CLAUDE.md`, "Personal Authentication Rules").
- Keep the official Supabase project `srrkstlurqsajqsikcwm` and the owner's Gmail SMTP credentials.
- Do not deploy, create a Vercel project or open registration ahead of P2L.
- P2J's connector posts to the owner's local TradeAxis (`http://127.0.0.1:3000`). A deployed app would need `https://` only, a shared
  rate-limit store instead of in-memory buckets, and the connector's `ServerUrl` changed; the optional VPS plan (a terminal running
  24/7) stays optional and unpurchased.

## P2K: public readiness (built and tested, not deployed)

| Item | Done when |
| --- | --- |
| Public registration (built in P2K.5, closed) | Users can register by email in the app. The server no longer accepts only `TRADEAXIS_OWNER_ID`; any verified user reaches only their own workspace |
| Email verification (built in P2K.5) | Users can't open a workspace until their address is confirmed. Responses never reveal whether an address has an account |
| Password recovery (built in P2K.5) | The existing flow works for every user. Before a public address, a confirmation button sits between the emailed link and its use, so mail scanners can't consume the link (`security.md`, Email) |
| Email limits (built in P2K.5) | Hourly project limit and per-address resend cooldown can be configured (Supabase rate limits plus an app-side cooldown that tells the user when to retry). Values are set in P2L |
| Automatic workspace (built in P2K.5) | First verified visit creates the profile and workspace in one transaction that can safely repeat, tested with concurrent first visits |
| Abuse protection (P2K.5: limits and a hidden field; P2K.6: bot check, off) | Registration abuse protection: rate limits per IP and per address on sign-up, sign-in, resend and recovery, a bot check, no enumeration of addresses. Use only free options unless the owner approves a purchase |
| Multi-user isolation | A/B tests across every module (accounts, prop firms, connections, ledger, settlements, trades, journal, strategies, analytics, reports, currency, files, imports, sync) at the database and server layers, plus a browser test with two users |
| Grant review | Done in P2K.3 (every table, `security.md` "Database permissions"; migration applied 2026-12-26) |
| Private files: mandatory public-launch items (owner, P2H-R.1, 2026-12-24) | All eight are required before public access: (1) per-user storage quotas (P2K.4, applied 2026-12-26); (2) file upload rate limiting (same); (3) public-user abuse prevention for uploads (same); (4) a scheduled cleanup worker; (5) malware scanning and a file-serving security review; (6) Storage consumption monitoring; (7) workspace isolation regression for files; (8) production hosting request-size verification |
| Private files (P2H, P2H-R) details | Per-user storage quotas decided (Supabase Free: 1 GB of Storage per project, shared by every user; 50 MB per file globally, the app caps at 3 MB); malware scanning reviewed (none today; files are never executed or rendered by the server); upload abuse protection (rate limit per user and IP on `/api/files/{id}` and on reservations; uploads pass through the app server, so each one costs a function invocation and up to 3 MB of request body, under Vercel's 4.5 MB limit); a scheduled cleanup worker for workspaces whose owner never returns (P2H-R cleanup runs only on use today); the two-user Storage policy tests (`tests/auth/storage-policies.spec.ts`) pass against the public configuration; the file backup routine (`operations.md`, "Private files") has a schedule |
| Security and regression | Automated security tests (secrets in the bundle, headers, auth bypass, RLS catalog) and the full unit, database and browser suites pass in CI |

## Launch gates (owner, 2026-12-26)

Every line must be verified before public registration is enabled. State on 2026-12-26, after P2K.6: none is complete.

| Gate | State |
| --- | --- |
| Bot and registration spam protection | Limits per address and per email and a hidden field are built. Cloudflare Turnstile is built and off (P2K.6): the owner approves it and creates the free widget. Not tested with Cloudflare or on a public address |
| Authentication and email delivery limits | Built in the app. The Supabase and SMTP values for launch are not chosen; Gmail SMTP is set to 10 messages an hour; at most 50 registrations a day for all visitors together (P2L-AUTH-EMAIL-R); cost and capacity: `security.md`, "Email capacity and cost" |
| Real registration and password recovery email | Supabase hands messages to Gmail without an error (2026-12-27). No receipt is confirmed at all, inside or outside the organization (`security.md`, "Evidence by stage", 2026-12-29), and registration email cannot be tested while registration is closed |
| Legal and consent system (extended by the owner, 2026-12-27) | Full drafts of every document (P2L-LEGAL-DRAFT, 2026-12-28): `docs/legal/README.md`. Needs the operator, qualified review and the owner's approval |
| Two-factor authentication | Prepared only: no enrolment, question at sign-in or recovery codes (`security.md`, "Two-factor readiness"). P2K.6 reviewed it and changed nothing. The owner accepts the remaining risk or has it built |
| Account deletion and private file cleanup | Built and tested in CI against Supabase's own Auth and Storage. Cleanup and backup tools are built and off (P2K.8); a schedule and the retention period of backups need approval |
| Credential rotation and production security | Browser, API and hosting settings are built (P2K.6). Rotation is planned (P2L.1), not done: first step of P2L below |

Full matrix with severity, evidence and the order of work (P2K.10): `launch-readiness.md`.

## P2L: production deployment (owner authorization required)

1. **Rotate exposed credentials before public access.** That means the `postgres` password, the secret/service role key, the `tradeaxis_app`
   password, and any other credential exposed in a transcript (`security.md`, "Incident record"). The owner declined rotation during
   development. It is required before the app gets a public address. Order and rules: `security.md`, "Credential rotation"; the plan itself is private and awaits the owner (P2L.1).
2. Since P2H-R, file bytes go from the browser to the app's own `POST /api/files/{id}` (raw body, no multipart or base64 overhead, at most
   3 MB read), never to Storage with an upload URL, so every upload is a function invocation and counts against Vercel's 4.5 MB request
   body limit: 3 MB plus headers stays under it. Verify the limit on the real host before public access (P2K). Previews and downloads use
   short-lived signed read URLs straight from Supabase, which must stay reachable from browsers. The service role key is not needed at
   runtime.
3. Set the production environment variables in Vercel. Only the Supabase URL and publishable key may be public. Database URLs and secret
   keys stay server-only, and `.env.local` never leaves this computer. Exactly these, for the Production environment only: `NEXT_PUBLIC_APP_MODE=personal`,
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `APP_URL` (https), `DATABASE_URL`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` and
   `TRADEAXIS_REGISTRATION`. The build fails with `DIRECT_URL` or `SUPABASE_SERVICE_ROLE_KEY` there, and a preview deployment refuses to run.
4. Point the Supabase authentication URLs (site URL and redirect allow list) at the production domain instead of `localhost`: `[remotes.production]` in
   `supabase/config.toml`, applied with `supabase config push --project-ref srrkstlurqsajqsikcwm`. The push also sends the email templates.
5. Configure the Vercel deployment: project, production branch and the app mode for a multi-user build. `vercel.json` sets the region next to the
   database (Dublin) and keeps pushes from deploying (`deploymentEnabled: false`), so P2L deploys deliberately. Set Vercel's own firewall and spend limit too.
6. Open registration (P2K.5). First, in this order: legal texts approved by the owner after qualified review, their full text published and
   `active` set in `src/lib/consent.ts` to the approved version; the new email templates pushed (`supabase config push`: confirmation, sign-in and
   recovery links lead to `/auth/confirm`); then `enable_signup` in Supabase with email confirmation required, and
   `TRADEAXIS_REGISTRATION=open` in Vercel. Anonymous sign-in stays off. `TRADEAXIS_OWNER_ID` is then no longer needed.
7. Turn on the bot check if approved: create a free Turnstile widget for the production host only, set both keys, and name Cloudflare in the Privacy Policy.
   Set the SMTP rate limits the owner approves, plus the resend cooldown.
8. Verify real email delivery to an address outside the Supabase organization.
9. Verify registration, email confirmation, sign-in, sign-out and password recovery on the production URL.
10. Verify MT5 synchronization and workspace isolation in production, using two separate users.
11. Run the production acceptance test, then the owner accepts it.

### What still keeps registration closed (2026-12-28)

Built and tested locally: the form, the emailed code, consents, workspace, bot check. Missing, in this order:

1. Legal texts (drafts since 2026-12-28, `docs/legal/README.md`): the operator's legal name, qualified review and the owner's approval (the migration for the disclaimer
   acknowledgment is applied, `operations.md`); then the version in force (`active`) and an effective date in `src/lib/consent.ts` and `src/lib/legal.ts`. The app refuses to start with registration open before that.
2. Receipt of an email in a real mailbox, confirmed by the person who opens it, and one to an address outside the Supabase organization. Then the move to
   Resend with our own domain, prepared and not connected (`security.md`, "Resend setup"), and the same tests again.
3. The owner's decision on the Vercel plan (Hobby is for personal, non-commercial use) and on the hourly email limit.
4. Then the switches: `enable_signup` for the official project, `TRADEAXIS_REGISTRATION=open` in Vercel, a new deployment, and step 9 to 11 above.

## Open questions for the owner before P2L (no purchase without approval)

- **Vercel plan:** Vercel's Hobby plan is for personal, non-commercial use. A public multi-user app may need Pro. Check the terms that
  apply when P2L starts.
- **Report size on Vercel:** solved in P2K.6. Vercel refuses request bodies above 4.5 MB. Reports now travel packed with gzip: a 10 MB HTML report takes
  0.74 MB, and the longest importable history (5,000 positions) 0.53 MB as HTML, 0.47 MB as XML and 0.81 MB as XLSX. Only a workbook above about 4 MB
  that holds pictures would still be refused; the page then asks for the HTML report. Verify on the real host in P2L.
- **Request volume:** a connected account sends up to 80 requests a minute (`implementation-plan.md`, "P2K.4"). Compare with the plan's included calls.
- **File storage:** Supabase Free includes 1 GB of files and 5 GB of downloads a month (https://supabase.com/pricing, read 2026-12-26): about 10 workspaces at 100 MB each.
- **Email capacity:** a free Gmail account has a daily sending cap, and the project is currently limited to 10 messages an hour. Public
  registration may need a higher limit or a transactional email provider, which may be paid.
- **Supabase plan:** the free plan pauses projects that sit inactive and has no daily backups (`operations.md`). Real public users may need
  a paid plan.
- **MT5 sync host:** a long-running read-only connector can't run inside Vercel's serverless functions. P2J decides where it runs, and P2L
  deploys it.

## Automatic screenshots (P2J-R1, for P2K/P2L)

Before public use: per-workspace screenshot quota and usage display, a measured per-image size (projections in
`automatic-screenshots.md`), a held-capture size check against the database plan, a Storage capacity test at the expected number of trades,
and the EA distributed inside the signed installer.

## Desktop connector distribution (P2J-R, for P2K/P2L)

Design, runbooks and key rules: `connector-distribution.md`; certificate: `code-signing.md` (P2K.9). The installer is git-ignored, so a deployment does not contain it.

Before a public release, each with the owner's approval: the app's final https address, the certificate and its publisher name, the installer's host, a production release key, and a
production build of the connector. None of these exists yet. Never publish an unsigned installer.

## Hosting limits (P2K.6)

Vercel's figures as read for P2K.1 and P2K.4 on 2026-12-26; verify on the real host in P2L.

| Limit | TradeAxis |
| --- | --- |
| Request body 4.5 MB | Files 3 MB, connector messages 1 MB, screenshots 3 MB, reports packed (above), forms 1 MB |
| Function time 300 s | Routes that wait for a slow sender declare 300 s. The live stream ends after 285 s and the page reconnects |
| Several server processes | Limits, quotas and sessions are shared in PostgreSQL; live figures too (P2K.7) |
| Function calls | Connectors cause most of them. Monthly estimate by usage pattern, and the capacity tests: `infrastructure-costs.md` and `implementation-plan.md`, "P2K.7-R". Measure on the real host in P2L |
| Caching between users | Personal pages and API answers are `no-store`; only files without user data are cached |

## Scheduled jobs and backups (P2K.8, for P2L)

- Set `CRON_SECRET` (32 random characters or more) at the hosting provider and add one call of `/api/ops/run` every 15 minutes: Vercel Cron, which needs the Pro plan for more than one run
  a day. `vercel.json` has no schedule on purpose; adding it is part of P2L.
- Point an uptime check at `/api/health`.
- Backups and stored-file cleanup need a computer that is on every day, or an approved service. Decide where, and where the second copy lives.
- Still missing: a message to a person when an alert opens, a rehearsed recovery into a Supabase project, and an approved retention policy.

## Owner-only private testing (P2L-PRIVATE-TESTING-R)

- **Settings:** none to add. `TRADEAXIS_REGISTRATION` stays unset, and that also shows the Coming Soon page. `TRADEAXIS_OWNER_ID` must be the ID of the owner's account in the official
  project. `TRADEAXIS_SYNC_SECONDS` must not be set: the app refuses to start with it on a real project.
- **Approved testers** (owner decision, 2027-01-01): `TRADEAXIS_TESTER_IDS` holds the Supabase user IDs, separated by commas, that may sign in besides the owner, each to a workspace of
  their own. Registration stays closed. To add one:
  1. `npm run tester:create` asks for the address, creates the account without a password and with the address **not proved**, and prints the user ID. It sends nothing. In the dashboard:
     Authentication > Users > Add user, with "Auto Confirm User" **off**.
  2. Add the ID to `TRADEAXIS_TESTER_IDS` at the hosting provider (Production, secret) and deploy the same commit again: a running deployment keeps its values.
  3. The tester opens "Forgot password" on the sign-in page. The emailed link proves the address and leads to the page where they choose their password.
  To remove one: take the ID out, deploy, and delete the account or end its sessions in Supabase. Revoke the tester's connectors first: a connector has its own token and does not ask this list.
- **Order:** deploy the web app first, then install connector 1.6.1. An older connector works with the new server in the meantime.
- **After deploying, without signing in:** `/` answers 200 with "Coming Soon."; `/register`, `/accounts`, `/journal`, `/settings`, `/api/live` and `/api/session` lead to `/login`; `/api/connector/v1/sync`
  without a token answers 401; `/api/health` answers as before.
- **Rollback:** the previous deployment. There is no migration, and connector 1.6.1 works with the previous server. A deployment made before `TRADEAXIS_TESTER_IDS` was set lets the owner in alone.
