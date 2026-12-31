# TradeAxis Connector: distribution, updates and rollback (P2K.9)

Status 2026-12-27: built and released locally only. No installer is published, nothing is bought, no host exists. Signing with a certificate: `code-signing.md`.

## Design in short

| Part | Where | Why it can be trusted |
|---|---|---|
| Release statement (version, size, SHA-256, notes, address, validity) | `GET /api/connector/v1/release` | Signed with the release key, which no server holds |
| Installer | Local: `GET /api/connector/v1/installer` and the dashboard. Hosted: the https address in the statement | Size and SHA-256 come from the signed statement, never from the host |
| Public keys | Inside the app, `release_keys.json`, per channel | Part of the installed program |
| Private keys | Outside the repository, `C:\Users\<user>\TradeAxis-keys`, readable by one Windows user | The tool refuses a key inside the repository |

The host is only a place to fetch bytes from. Whoever controls it can stop an update, not forge one.

Signature: ECDSA P-256 with SHA-256 over a fixed text plus the exact statement, checked by Windows itself (CNG); the app adds no cryptography library.

### What the connector refuses, keeping the installed version

Wrong or unknown signature; a changed statement; another channel (`local` or `production`), product or platform; expired, dated in the future, or valid for more than
100 days; a lower sequence than one already seen, or the same sequence with other content (replay); an equal or lower version (downgrade); a version that is revoked or
below the minimum; an address that is neither https nor this PC; any redirect; another size or SHA-256. The file is held open against changes from the last check until Setup runs.

### Checks and notices

About once a day (20 to 28 hours, random; 4 to 8 hours after a failure), first 2 to 15 minutes after the first start. The time survives restarts. The request names the
connector version and nothing about the user. One line in the window and one tray notice per version; **Later** hides it for 7 days. Nothing is installed without a click.

Minimum version policy: `--minimum` or `--revoked` turns the notice into "required security update" without **Later**. Synchronization goes on. Refusing old connectors on the
server is not built and needs its own approval.

## Hosting

| Option | Traffic cost | For | Against |
|---|---|---|---|
| **Supabase Storage, public bucket of its own** (recommended for public testing) | 250 GB cached traffic a month within Pro, then $0.03/GB | Already a supplier, no redirect, nothing new to run | Shares the quota with screenshots; Free has 5 GB only |
| **Cloudflare R2** (later, or if the quota gets tight) | none; storage $0.015/GB | Cheapest at any size | New supplier; own address needs the domain's DNS there |
| GitHub Releases | none | No stated traffic limit | Redirects downloads, which the connector refuses; needs a public repository of its own |
| The Vercel app itself | counts as app traffic | Nothing to add | The file is not in Git, so a deployment does not contain it; most expensive |

Changing the host later needs one newly signed statement and no new connector. Creating the bucket, publishing a file and any purchase need the owner's approval.
Prices: `infrastructure-costs.md`, "Connector distribution".

## Local and production builds

| | Local (now) | Production (after approval) |
|---|---|---|
| Address | `http://localhost:3000`, changeable; https elsewhere after a confirmation | One https address fixed at build time; not changeable |
| Plain http | Only `localhost` and `127.0.0.1` | Never |
| Updates | Statements of channel `local` | Statements of channel `production` |
| Build | `build.ps1` | `build.ps1 -Channel production -Server https://<approved address>`: refuses without a production key and a valid, timestamped Authenticode signature |

A device token is used only with the server that issued it. After a move from local to production every account needs one new code; the old token is not sent.

Proposed for the final domain, **not decided**: the app on one https name under `gotradebuddies.com`, installers on a separate name such as `downloads.gotradebuddies.com`. No DNS was changed.

## Runbook: release a version

1. Raise the version in `tradeaxis_connector/__init__.py` and `build/version.txt`; add notes in `connector-desktop/release-notes.json`; merge with CI green.
2. `powershell -ExecutionPolicy Bypass -File connector-desktop\build\build.ps1`: pinned Python, tests, app, content check and SBOM, Setup.
3. `node scripts/release/connector.mjs sign --channel local --id local-2026a --key C:\Users\<user>\TradeAxis-keys\connector-release-local.pem`
4. `node scripts/release/connector.mjs verify`
5. Copy `GoTradeBuddiesConnectorSetup.*` and `release.json` from `public/connector` to the release folder, then restart TradeAxis (it lists public files at start).

**Before the statement expires (90 days):** repeat steps 3 to 5 with the same installer. An expired statement stops updates, never synchronization.

## Runbook: a bad release

- **It does not start:** Setup tests the new version before it lets go of the old one and puts the old one back. Nothing to do on the PCs.
- **It starts but misbehaves:** there is no downgrade. Build the good source again under a higher version, sign it with `--revoked <bad version>`, publish. This keeps one direction
  for every PC and never returns to a withdrawn version.
- **One PC, by hand:** uninstall (authorizations stay), then install another Setup. Never a revoked version.
- **Withdraw an offer at once:** remove `release.json`. Connectors then see no update.

## Runbook: keys

- Make: `connector.mjs keygen --channel <channel> --id <new id> --key <file outside the repository>`. Set `TRADEAXIS_RELEASE_PASSPHRASE` for a key with a passphrase; use one for production.
- Keep a second copy offline. A lost key means that installed connectors accept no further update and users must run a Setup by hand.
- Rotate: add the new public key, release a version signed with the **old** key, and only then sign with the new one. Remove the old key in a later version.
- Stolen: rotate at once and revoke nothing by statement alone, because the thief can sign statements too. Tell users to install by hand from the dashboard.
- The production key does not exist yet. Make it on the day the production release is approved, preferably in a hardware or cloud key store.

## Installation and recovery

| Event | What happens |
|---|---|
| Connector running | Asked to close; it saves and detaches from MT5. Only processes of the installed program file are ever ended |
| File in use | Nothing is changed; the old version opens again; "Restart Windows, then retry" |
| New version cannot start | `--self-test` fails; the old version, its entry in Windows and its accounts are put back |
| Windows restarts or Setup is ended | A one-time entry finishes the update at the next sign-in. Until then the connector does not run |
| Connection lost during download | Four tries, each going on where it stopped; what arrived is kept for the next click |
| Disk full | Checked before the download (Setup, two copies of the app and 50 MB) |
| Older Setup over a newer version | Refused by Setup from 1.5.0 on. Setups up to 1.4.0 do not know this check |

## Tests

- `connector-desktop/tests/test_release.py`: signatures, statement rules, download, recovery, environments. `tests/unit/connector-release.test.ts`: the server side.
- `tests/installer/isolated.py` and `acceptance.py`: real Setups under other names beside an installed connector, with a synthetic MT5 and a stand-in TradeAxis.
- `tests/installer/final.py`: the real names on a disposable Windows machine (CI job "Connector installer tests").
