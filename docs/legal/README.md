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

## Owner decision needed: acknowledgment of the Trading Disclaimer

The plan has three mandatory answers at registration: Terms of Service, Privacy Policy, Trading Disclaimer. The first two are recorded. The third cannot be: `app.user_consents`
accepts only `terms`, `privacy`, `processing`, `mt5_sync`, `screenshots` and `marketing`. The document is public and linked from the sign-in, registration and consent pages, but nobody
is asked to acknowledge it, and saving the answer under another document's name would falsify the record.

Proposed migration, **not created and not applied**:

```sql
ALTER TABLE "app"."user_consents"
    DROP CONSTRAINT "user_consents_document_check",
    ADD CONSTRAINT "user_consents_document_check"
        CHECK (document IN ('terms', 'privacy', 'processing', 'disclaimer', 'mt5_sync', 'screenshots', 'marketing'));
```

It only allows one more value: no row, column, grant or policy changes, and the current app works with it. Rollback: the earlier list, possible while no `disclaimer` row exists.
With it, `consent.ts` gets a required `disclaimer` entry (the form, the consent page, the server's check and the export follow from that list), and `DISCLAIMER_RECORDED` becomes true.
