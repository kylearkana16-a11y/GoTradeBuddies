# Legal documents (P2L-LEGAL-DRAFT, 2026-12-28)

**Every text is a draft. Nobody qualified has reviewed one, none is in force, and public registration stays closed.**

- **For the owner and a reviewer:** open `review-package.html` in a browser (it prints well). It holds every draft, the sources, open questions, decisions and the approval checklist.
- **Texts:** `src/lib/legal-texts.ts`. **State, version, addresses, operator:** `src/lib/legal.ts`. **Consents:** `src/lib/consent.ts`.
- **After any change:** `node scripts/legal-review.mjs` writes the package again; `tests/unit/legal.test.ts` fails when it is out of date. Package parts that are not policy text: `scripts/legal-review-data.mjs`.
- A change to what the app collects, keeps or shares changes the text and its version in the same pull request.

| Document | Address | State |
| --- | --- | --- |
| Terms of Service | `/terms` | Draft |
| Privacy Policy | `/privacy` | Draft |
| Trading Disclaimer | `/legal/trading-disclaimer` | Draft |
| MT5 Connector Terms (with automatic screenshots) | `/legal/mt5-connector` | Draft |
| Acceptable Use Policy | `/legal/acceptable-use` | Draft |
| Cookie Policy | `/legal/cookies` | Draft |
| Data Retention and Deletion Policy | `/legal/data-retention` | Draft |
| Future Subscription Terms | `/legal/subscription-terms` | Future draft; nothing is sold |

## Provisional operator information (owner, 2026-12-28)

Platform GoTradeBuddies, domain gotradebuddies.com (not connected), contact gotradebuddieshelp@gmail.com, Philippines. The legal operator is **not confirmed** and no business
is registered. Never write a name, registration number, address, licence or effective date that the owner has not confirmed.

## What keeps registration closed

`legalGaps()` lists what is missing; `src/server/env.ts` refuses `TRADEAXIS_REGISTRATION=open` on the official project while it lists anything: a draft consent or document, a missing
effective date, an unconfirmed operator, or the missing acknowledgment below. This comes on top of the gates in `docs/backend/deployment.md`.

## Trading Disclaimer acknowledgment (P2L-LEGAL-DRAFT-R)

Built like the other required documents: its own box on the registration form and the consent page, checked by the server, one line in `app.user_consents` with version and database time.
The official database cannot hold that line yet. The migration `20261231000000_disclaimer_consent` is prepared and rehearsed, **not applied**: `docs/backend/operations.md`,
"Disclaimer consent migration". After the owner had it applied, and not before, `DISCLAIMER_RECORDED` in `src/lib/legal.ts` becomes true.

## Draft and active versions

`src/lib/consent.ts` keeps two versions for each document. `draft` names the newest text. `active` names the one in force and is `null` for every document today.

- A draft is never mandatory. A public account must accept only what is `required` and has an `active` version; the layout, the registration action and every workspace query on the server check it.
- While a version is active, a new draft changes `draft` only: nobody is asked again and earlier answers stay valid. Changing `active` asks everybody once.
- Without the mandatory answers three things stay possible on the server: answering, exporting the data and deleting the account.
- **To put a text in force** (owner's approval only): replace the text in `legal-texts.ts`, enter its version as `draft` and `active`, set `effective` in `legal.ts`, update the tests that say
  "nothing is approved", and write the review package again. The page shows one text: keep the next draft on a branch until it replaces the active one.
- **Rehearsal:** `TRADEAXIS_REHEARSE_POLICIES=1` treats the drafts as if they were in force. `src/server/env.ts` refuses it anywhere but on a local Supabase stack. The registration tests use it.
- The separate data processing agreement stays required until the qualified review decides about it.
