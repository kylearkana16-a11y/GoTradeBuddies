# GoTradeBuddies brand

Approved by the owner on 2026-12-27 (P2L-AUTH-R). This file decides names, logos and colours. `TradeAxis_UI_Preview_V16.html` still decides the
layout of the dashboard.

| Item | Value |
| --- | --- |
| Brand name | GoTradeBuddies |
| Official domain | gotradebuddies.com (not connected yet; the app runs at gotradebuddies.vercel.app) |
| Mascot | TAKI, the white robotic wolf, the trader's personal companion |
| Tagline | Your personal trading buddy. |
| Message | Track. Understand. Improve. |

## Images

The owner's originals are in `public/Images` and are never changed. `node scripts/brand-assets.mjs` prepares everything below from them.
Never redraw, recolour, stretch or generate a logo or a mascot.

| Original | Prepared file | Use |
| --- | --- | --- |
| `TAKI wolf icon trio.png`, right icon | `src/assets/brand/icon-light.webp` | Primary icon: sidebar and phone header in the light theme |
| the same | `src/app/icon.png`, `src/app/apple-icon.png` | Browser tab and Apple touch icon, in both themes |
| the same, left icon | `src/assets/brand/icon-dark.webp` | Sidebar and phone header in the dark theme |
| the same, centre icon | none | Promotional use only |
| `GoTradeBuddies Flat Wolf Logo.png` | `src/assets/brand/logo-light.webp` | Horizontal logo on white |
| the same, letters only | `src/assets/brand/wordmark.webp` | Stencil that takes the theme's text colour, next to the icon |
| the letters in white with the left icon | `src/assets/brand/logo-dark.webp` | Horizontal logo on dark |
| `TAKI, your personal trading buddy.png` | `src/assets/brand/auth-artwork.webp` | Sign-in pages only |
| `TAKI Mascot Poster with Updated Wolf Logo.png` | `src/assets/brand/taki-poster.webp` | Welcome window |

The images are imported, never linked by a path under `public/`: the proxy sends visitors without a session away from every other path. The charts
on TAKI's screens are illustrations, not results of a trader.

## Colours

Brand: signature navy `#08255F`, electric blue `#005BFF`, TAKI cyan `#1AC9EC`, midnight `#101C2C`, white, brand black `#080808`. Measured in the
artwork: navy `#012664`, blue `#0059FD`, cyan `#19C6FE`, visor `#0E1D33`.

The values in use are in `src/app/brand.css`, layered over the earlier palette of `v16.css`. TradeAxis Connector keeps that earlier palette until
its own rebranding phase, and its tests compare it with `v16.css`, so until then the app and the web pages differ in colour on purpose. The measured pairs of text and ground reach a contrast of 4.5 to 1. Two approved values
missed that and were darkened:

| Use | Approved | In use | Contrast |
| --- | --- | --- | --- |
| Secondary text, light theme | `#64748B` | `#586880` | 4.27 to 5.08 on the tinted surface |
| Primary button, dark theme | `#3478FF` | `#2468F2` | 3.98 to 4.84 with white text |

Links, focus rings and chart lines in the dark theme use `#6B9DFF`. Functional colours stay: buy and profit green, sell and loss red, pending
amber, offline neutral, synchronizing blue, always with a word or sign beside the colour.

## Sign-in layout

One layout (`src/components/auth/auth-card.tsx`, `src/app/auth.css`) for sign-in, registration, verification, emailed codes, recovery, consent and
the legal summaries.

- From 1024 px: two halves. Left the artwork, complete (`object-fit: contain`), centred, without text or logo over it, the same in both
  themes. It stays while forms change or scroll. Right the form, at most 420 px wide, with the theme switch in the upper right corner.
- Below 1024 px: no artwork (it is not downloaded either); the icon and letters stand above the form.
- A long form scrolls with the page and is never cut off. Switching the theme keeps what was typed and every countdown.
- Motion follows `src/app/motion.css`, and reduced motion removes it.

## Names that stay

Renaming these would break saved data, sign-in or installed connectors. Each needs its own compatibility review:

- **TradeAxis Connector**, the Windows app, and TradeAxis Capture: names, installer, files, keys, folders, `/api/connector/*` and its messages,
  which the installed app shows. Its rebranding is a later phase. Pages that mention the app use its present name, because that is what the user
  finds in the Windows Start menu.
- The repository, the folder, the package name, `TRADEAXIS_*` settings, the database role `tradeaxis_app`, cookies, `x-tradeaxis-*` headers,
  browser storage keys (`tradeaxis.*`) and the export format `tradeaxis-export-1`.
