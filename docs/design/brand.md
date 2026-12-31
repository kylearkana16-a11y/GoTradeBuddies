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
| the same, whole, white ground removed | `src/assets/brand/logo-clear.webp` | Sign-in pages, on the pale brand panel |
| `TAKI, your personal trading buddy.png`, TAKI only | `src/assets/brand/taki-mascot.webp` (1134 x 1024, transparent) | Sign-in pages |
| `TAKI Mascot Poster with Updated Wolf Logo.png` | `src/assets/brand/taki-poster.webp` | Welcome window |

`taki-mascot.webp` is the one file the script does not make. TAKI was cut out of the original once (P2L-AUTH-R2, 2026-12-28): the outline from a
local segmentation model, the fur edge from closed-form matting, the rims of laptop and phone traced, the pale ground taken out of the edge colours.
Nothing was redrawn, and inside the outline every pixel is the original's. If the original changes, make a new cutout and check its edges at full
size on a dark and a strong colour before using it.

The images are imported, never linked by a path under `public/`: the proxy sends visitors without a session away from every other path. The charts
on TAKI's screens are illustrations, not results of a trader.

## Colours

Brand: signature navy `#08255F`, electric blue `#005BFF`, TAKI cyan `#1AC9EC`, midnight `#101C2C`, white, brand black `#080808`. Measured in the
artwork: navy `#012664`, blue `#0059FD`, cyan `#19C6FE`, visor `#0E1D33`.

The values in use are in `src/app/brand.css`, layered over the earlier palette of `v16.css`. GoTradeBuddies Connector keeps that earlier palette until
its own rebranding phase, and its tests compare it with `v16.css`, so until then the app and the web pages differ in colour on purpose. The measured pairs of text and ground reach a contrast of 4.5 to 1. Two approved values
missed that and were darkened:

| Use | Approved | In use | Contrast |
| --- | --- | --- | --- |
| Secondary text, light theme | `#64748B` | `#586880` | 4.27 to 5.08 on the tinted surface |
| Primary button, dark theme | `#3478FF` | `#2468F2` | 3.98 to 4.84 with white text |

Links, focus rings and chart lines in the dark theme use `#6B9DFF`. Functional colours stay: buy and profit green, sell and loss red, pending
amber, offline neutral, synchronizing blue, always with a word or sign beside the colour.

## Sign-in layout

One layout (`src/components/auth/auth-card.tsx`, `src/app/auth.css`) for sign-in, registration, verification, emailed codes, recovery and
consent. The legal documents have a reading layout of their own (`src/components/legal`, `src/app/legal.css`).

- From 1024 px: two halves over the full height. Left the brand panel (`src/components/auth/brand-panel.tsx`), right the form, at most 420 px
  wide, with the theme switch in the upper right corner. The panel stays while forms change or scroll, and looks the same in both themes.
- The panel is a composition, never one picture: a CSS ground, a grid, chart lines and candles (decoration, no figures), the letters TAKI, the logo,
  headline and message as text, and TAKI on the lower edge. Every size follows the panel itself (`cqw`, `cqh`), so it fills any screen ratio.
- TAKI's phone hand crosses the divider by `--reach` in `auth.css`: 64 px from 1480 px width, 45 px at 1366, 31 px at 1280, none at 1100 and
  below. It always ends before the form. The panel takes no pointer, so nothing under the hand is blocked.
- Below 1024 px, tablets held upright and phones: no panel, and TAKI is not downloaded; the icon and letters stand above the form.
- A long form scrolls with the page and is never cut off. Switching the theme keeps what was typed and every countdown.
- TAKI enters once, when the first of these pages opens, and not again between them. Motion follows `src/app/motion.css`, and reduced motion
  removes it.

## Coming Soon page

What a visitor sees at the address of the app during owner-only testing (`src/components/auth/coming-soon.tsx`, `src/app/coming-soon.css`).

- Approved text only: GoTradeBuddies, Coming Soon., Your Personal Trading Buddy., Track. Understand. Improve., Currently in Private Testing. One small link, Private Tester Access, opens the sign-in page.
- Logo, TAKI cutout and colours are those of the sign-in pages. TAKI stands beside the text, on a phone below it, always on the lower line. Both themes, from 320 px.
- No form, price, list of functions or figures. It is not the marketing website, which is a later phase.

## Names that stay

Renaming these would break saved data, sign-in or installed connectors. Each needs its own compatibility review:

- **GoTradeBuddies Connector**, the Windows app, has this visible name since 1.6.1 (owner decision, 2027-01-01): window, tray, Start menu, shortcut, list of apps and
  the installer `GoTradeBuddiesConnectorSetup.exe`. These keep the former name, or an update would lose the connected accounts or run twice: `TradeAxisConnector.exe`,
  the folders `TradeAxis Connector`, the startup entry, the protection of saved tokens, the signed text of a release, `tradeaxis-connector://` and `/api/connector/*`.
- TradeAxis Capture, the MT5 component, with its files and folders, and the Expert Advisor `TradeAxisConnector.mq5`.
- The repository, the folder, the package name, `TRADEAXIS_*` settings, the database role `tradeaxis_app`, cookies, `x-tradeaxis-*` headers,
  browser storage keys (`tradeaxis.*`) and the export format `tradeaxis-export-1`.
