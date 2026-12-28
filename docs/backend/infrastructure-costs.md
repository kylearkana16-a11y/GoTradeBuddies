# Infrastructure costs (P2K.7-R, 2026-12-26)

Planning figures. Nothing here is bought, deployed or billed.

| Kind | What it is |
|---|---|
| **Measured** | Requests, statements, rows and processor time of synthetic connectors on one PC: `implementation-plan.md`, "P2K.7-R" |
| **Extrapolated** | All monthly amounts below: the synchronization rules multiplied by assumed use and by list prices |
| **Untested** | Hosted latency and capacity, more than 1,000 connectors, real MT5 terminals in numbers, real user behaviour |

## Assumptions

- Vercel Pro (region iad1) and Supabase Pro list prices, read 2026-12-26. Check them again before a decision.
- Processor time per request: 8 ms for a live message, 44 ms for a synchronization. Deliberately high.
- 22 market days and 8 weekend days a month; compressed uploads only for connector 1.4.0.
- **Not included:** taxes, support, marketing, email, domain, code-signing certificate, payment disputes, advertising income.

| | Public testing | Free | Essential | Pro |
|---|---|---|---|---|
| Share of registered users | 100 % | 80 % | 14 % | 6 % |
| Active in a month | 60 % | 35 % | 70 % | 80 % |
| Accounts per active user | 1.8 | 1 | 2 | 4 |
| Connector running, hours a day | 16 | 8 | 14 | 24 |
| Page open, hours a day | 1.5 | 0.4 | 1 | 2.5 |
| Time with open positions, and how many | 50 %, 6 | 40 %, 3 | 50 %, 5 | 60 %, 8 |
| Synchronization | adaptive | every 10 min | adaptive | adaptive |

## Public testing: every tester has the Pro functions, no income

| Registered users | Before, a month | After, a month | Saved |
|---|---|---|---|
| 100 | $189 | $155 | 18 % |
| 500 | $805 | $434 | 46 % |
| 1,000 | $1,559 | $588 | 62 % |
| 5,000 | $7,739 | $2,472 | 68 % |
| 10,000 | $15,461 | $4,943 | 68 % |

At 5,000 users and more: about $0.82 per active user and $0.46 per active account. Small numbers save less because the fixed fees dominate.

## Future plans: 80 % Free, 14 % Essential, 6 % Pro

**Out of date since roadmap Version 18 (2026-12-28):** a 14-day trial, no Free plan, and Essential $21, Advanced $49, Pro $109 (`docs/ROADMAP.md`). Every figure for plans on this page uses
the earlier plans and prices. Calculate them again before a commercial decision.

| Registered users | Before | After, with plans | Saved | Income after card fees | Gross margin (infrastructure only) |
|---|---|---|---|---|---|
| 100 | $165 | $67 | 59 % | $372 | 82 % |
| 500 | $487 | $179 | 63 % | $1,862 | 90 % |
| 1,000 | $911 | $228 | 75 % | $3,725 | 94 % |
| 5,000 | $4,353 | $1,146 | 74 % | $18,625 | 94 % |
| 10,000 | $8,689 | $2,290 | 74 % | $37,250 | 94 % |

Card fees: 2.9 % and $0.30 per payment. "With plans" also assumes that detailed snapshots are kept for about a week (planned, not active).
The paying shares are guesses: at 5,000 users the infrastructure is covered as long as paid income is above about $1,150, or some 60 paying users.

| At 5,000 users | Added cost per active user | Per registered user | Margin on the price after card fees |
|---|---|---|---|
| Free | $0.02 | $0.01 | no income |
| Essential | $0.71 | $0.50 | 97 % |
| Pro | $2.47 | $1.98 | 93 % |

| Heaviest use by one user, a month | Cost |
|---|---|
| Free, 24 h, every 10 minutes | $0.04 |
| Free, 24 h, adaptive (as in public testing) | $1.50 |
| Essential, 3 accounts, 24 h | $3.98 |
| Pro, 8 accounts, 24 h, page open 8 h | $16.81 (before: $44.71) |

## Free plan: what decides whether it pays

- With synchronization every 5-15 minutes it costs almost nothing; with adaptive synchronization it costs up to about 40 times more. The interval must therefore be enforced
  by the server, not only by the connector.
- It earns nothing by itself. No advertising income is assumed; it pays only through users who upgrade.
- Abuse to design against before Phase 3: several free workspaces per person, one MT5 account in several workspaces, repeated Pro trials, scripts that keep pages open.
- Today an account counts as offline after 180 s without a message. That limit must follow the plan's interval first, or every Free account looks offline.

## What to measure on the real host

Processor time per message, requests per account and day, database size and compute, bandwidth, and the share of refused requests. Replace the assumptions above with those
figures before prices or limits are decided.

## Operations (P2K.8, 2026-12-27)

**Measured** (synthetic, local PostgreSQL on the owner's PC): a snapshot takes 283 bytes and a summary 428, indexes included. **Estimated:** everything below. Public testing as above, after
12 months, 2 MB of other records and 20 MB of files per active user, backups compressed to a quarter, list prices.

| Registered users | Base, a month | Snapshots, all kept | With retention | Saved, a month | Backup traffic, a month | Its cost at most |
|---|---|---|---|---|---|---|
| 100 | $155 | 0.9 GB | 0.1 GB | $0 | 2 GB | $0.16 |
| 500 | $434 | 4.4 GB | 0.5 GB | $0 | 9 GB | $0.79 |
| 1,000 | $588 | 8.9 GB | 1.0 GB | $0.26 | 18 GB | $1.58 |
| 5,000 | $2,472 | 44 GB | 5.0 GB | $4.91 | 88 GB | $7.90 |
| 10,000 | $4,943 | 89 GB | 10 GB | $9.82 | 176 GB | $15.79 |

- **Retention saves little money.** Adaptive synchronization already removed most snapshots; retention mainly keeps the table, its backups and recovery small. In the first month hourly
  summaries take about as much room as the details they replace, so there is no hurry to delete anything.
- A scheduler call every 15 minutes is 2,880 requests a month, below $0.10. Counting costs one short statement per busy server process and minute.
- Backup traffic fits the 250 GB included in the plan unless other traffic uses it up.
- Not included: point-in-time recovery, a second backup location, an alerting service.
- Budget alerts use the invoice amount when the owner entered one for the month, otherwise the estimate. The estimate counts API requests only, not pages or signed file downloads.

## Connector distribution (P2K.9)

Extrapolated. Setup counted as 21.5 MB. Assumed: 1.2 first downloads per user in the first month, 60 % active, two updates a month for each active user, 1 check a day.

| Users | First downloads | Updates, a month | Checks, a month | Supabase Pro, quota free | Supabase, quota already used | Cloudflare R2 |
|---|---|---|---|---|---|---|
| 100 | 2.6 GB | 2.6 GB | 1,800 | $0 | $0.15 | $0 |
| 500 | 12.9 GB | 12.9 GB | 9,000 | $0 | $0.77 | $0 |
| 1,000 | 26 GB | 26 GB | 18,000 | $0 | $1.55 | $0 |
| 5,000 | 129 GB | 129 GB | 90,000 | $0.24 | $7.74 | $0 |
| 10,000 | 258 GB | 258 GB | 180,000 | $7.98 | $15.48 | $0 |

- Supabase: 250 GB of cached traffic included, then $0.03 per GB; traffic that misses the cache has its own 250 GB, then $0.09. R2: no traffic charge; storage and requests stay inside its free amounts.
- Checks are answered from a file, without the database: about 3 KB each, 0.5 GB a month at 10,000 users.
- Separate from hosting: a code-signing certificate, about $120 to $300 a year (`code-signing.md`).

## Launch scenarios (P2K.10, 2026-12-27)

Extends the tables above; their assumptions still hold. Billing is not built, public testing stays free.

| Kind | New here |
|---|---|
| **Measured** (synthetic) | 0.66 KB database traffic a trade at every full read of a workspace. Earlier tables left this out |
| **Published prices** | As above |
| **Assumed** | 20 full reads a day and active user; 300 / 1,000 / 3,000 trades (Free / Essential / Pro), 1,000 in public testing; 4 emails a user and month; $20 monitoring, $15 signing certificate, $0 to $35 email a month (to be checked before buying) |
| **Projected** | Every amount below |
| **Untested** | The real host, real users, real conversion |

Not included: taxes, wages, support, marketing, domain, legal review, a second backup place, connector downloads (at most $16, above).

**Public testing, no income**

| Users | Hosting and database | Reading histories | Email, monitoring, certificate | Total a month |
|---|---|---|---|---|
| 100 | $155 | $0 | $35 | $190 |
| 500 | $434 | $10 | $35 | $479 |
| 1,000 | $588 | $21 | $55 | $665 |
| 5,000 | $2,472 | $107 | $55 | $2,634 |
| 10,000 | $4,943 | $214 | $55 | $5,212 |

**With plans:** Free $0, Essential $14.99, Pro $29.99. Of the paying users 70 % Essential and 30 % Pro (as before), $18.62 a paying user after card fees. "Left over" is income after card fees minus the
costs above: an estimated infrastructure margin, **not** the company's net profit.

| Users | 5 % paid: cost / left over | 10 % paid | 20 % paid |
|---|---|---|---|
| 100 | $97 / -$4 | $99 / $87 | $102 / $271 |
| 500 | $105 / $361 | $193 / $739 | $214 / $1,649 |
| 1,000 | $214 / $717 | $235 / $1,627 | $292 / $3,433 |
| 5,000 | $588 / $4,068 | $734 / $8,578 | $1,259 / $17,366 |
| 10,000 | $769 / $8,544 | $1,325 / $17,300 | $2,461 / $34,789 |

**Break-even of infrastructure:** about 6 paying users at the start, which is about 105 registered users at 5 %, 55 at 10 % and 30 at 20 %. These figures need Free accounts to be held to one synchronization every
10 minutes by the server, which is not built. Without income, public testing with 1,000 users costs about as much as 36 paying users would bring in.
