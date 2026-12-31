# Infrastructure costs (P2K.7-R, 2026-12-26; plans of roadmap Version 18 since 2026-12-29)

Planning figures. No paid plan is bought and no customer is billed. **Actual bills so far: none recorded here.** The hosted app runs on Vercel Hobby and Supabase Free;
invoices are visible to the owner only, in the two dashboards. Every monthly amount on this page is an estimate.

| Kind | What it is |
|---|---|
| **Measured** | Requests, statements, rows and processor time of synthetic connectors on one PC: `implementation-plan.md`, "P2K.7-R" |
| **Extrapolated** | All monthly amounts below: the synchronization rules multiplied by assumed use and by list prices |
| **Untested** | Hosted latency and capacity, more than 1,000 connectors, real MT5 terminals in numbers, real user behaviour |

## Owner-only testing, every 30 minutes (P2L-PRIVATE-TESTING-R, 2026-12-31)

One account on one market day: connector on for 24 hours, positions open for 12, a page open for 2, 6 trades.

| Per account | Adaptive (before) | Every 30 minutes | Less | Kind |
|---|---|---|---|---|
| Requests a day | about 6,740 | about 290: 48 synchronizations, 240 signs of life | 96 % | Measured with the connector on a simulated clock; trade events estimated |
| Requests a month, 22 market and 8 weekend days | about 160,000 | about 8,700 | 95 % | Calculated |
| Processor time a day | about 26 s | about 3 s | 89 % | Calculated from the message costs below |
| Database log written a day (measure of writes) | about 1.6 MB | about 0.3 MB | 80 % | Calculated from the message costs below |
| Message bodies a day, both directions | about 5.8 MB | about 0.2 MB | 96 % | Calculated; request headers not counted |
| Account snapshots a day, at most | about 160 | 48 | 70 % | From the rules |
| Live streams | open as long as a page is | none | all | From the rules |

| One message, measured on the owner's PC with a local PostgreSQL | Processor | Database log |
|---|---|---|
| Before: live message | 1.2 ms | 40 bytes |
| Before: saved message, prices moved / nothing changed | 18.7 / 7.8 ms | 955 / 730 bytes |
| Now: synchronization with one new trade / without | 28.5 / 16.0 ms | 16,400 / 3,500 bytes |
| Now: sign of life | 8.2 ms | 310 bytes |
| Now: older connector that asks too early / live message refused | 2.3 / 1.2 ms | 130 / 60 bytes |

- **Measured** means synthetic messages, 40 of each kind, on one PC. The hosted database is farther away, so waiting time there is longer. No hosted use was read for this table.
- **Eight accounts:** about 1.28 million requests a month before, about 70,000 now, against the 1 million of Vercel Hobby.
- **First import:** one message per 1,000 deals, once. **Reconnecting** adds one or two messages, and one import after a new authorization. **An older connector** that does not know the schedule
  sends about 290 to 480 refused messages a day.
- **Memory** was not measured. A page stream kept a server function open for as long as the page was visible; now none stays open.
- **Growth:** at most 48 snapshots and 48 run records a day and account, estimated 25 KB a day or 9 MB a year, plus the trades themselves.
- **Monthly cost:** the app is on Vercel Hobby and Supabase Free, so the expected amount is $0 before and after. This is an **estimate from the plans, not an invoice**; no invoice was seen.
  The saving is room inside the free limits. Nothing was bought or upgraded.

## Email (P2L-AUTH-EMAIL-R, 2026-12-29)

| Item | A month | State |
|---|---|---|
| Gmail SMTP | $0 | In use |
| Resend Free: 100 messages a day, 3,000 a month | $0 | Prepared, not connected; activation deferred by the owner. Over the limit it refuses and charges nothing |
| Resend Pro: 50,000 messages | $20 | **Not approved.** Only by the owner's decision |

At the assumed 4 messages a user and month, 3,000 serve about 750 users. The tables below assume $0 to $35 a month for email.

## Assumptions

- Vercel Pro (region iad1) and Supabase Pro list prices, read 2026-12-26. Check them again before a decision.
- Processor time per request: 8 ms for a live message, 44 ms for a synchronization. Deliberately high.
- 22 market days and 8 weekend days a month; compressed uploads only for connector 1.4.0.
- **Not included:** taxes, support, marketing, email, domain, code-signing certificate, payment disputes, advertising income.

| | Public testing |
|---|---|
| Share of registered users active in a month | 60 % |
| Accounts per active user | 1.8 |
| Connector running, hours a day | 16 |
| Page open, hours a day | 1.5 |
| Time with open positions, and how many | 50 %, 6 |
| Synchronization | adaptive |

## Public testing: every tester has the Pro functions, no income

| Registered users | Before, a month | After, a month | Saved |
|---|---|---|---|
| 100 | $189 | $155 | 18 % |
| 500 | $805 | $434 | 46 % |
| 1,000 | $1,559 | $588 | 62 % |
| 5,000 | $7,739 | $2,472 | 68 % |
| 10,000 | $15,461 | $4,943 | 68 % |

At 5,000 users and more: about $0.82 per active user and $0.46 per active account. Small numbers save less because the fixed fees dominate.

## Commercial plans, roadmap Version 18 (P2L-LEGAL-FINALIZATION, 2026-12-29)

**The owner revised the synchronization targets on 2026-12-31:** Essential every 5 hours, Advanced every 3 hours, Pro every 30 minutes (Trial unchanged). The amounts below still use the
earlier intervals. The new ones send fewer messages, so for Essential, Advanced and above all Pro they are upper estimates. Calculate them again with hosted figures before a price is final.

A 14-day trial and three paid plans, **no permanent free plan**. Commercial planning targets of Phase 3, on hold: nothing is built, offered, billed or enforced, and prices are provisional.
These figures replace the earlier ones for a Free plan, $14.99 and $29.99 (Git history).

| Kind | Here |
|---|---|
| **Actual bills** | None. No figure below comes from an invoice |
| **Published prices** | Vercel Pro $20 with $20 of use included; Supabase Pro $25 with 8 GB of disk and 250 GB of traffic, then $0.09 per GB (looked up again 2026-12-29); smaller unit prices as read 2026-12-26 |
| **Assumed** | Everything in the next table; the mix of plans; 8 % of paying users leave each month and trials replace them; 1 in 10 trials becomes a paying user; payment fees |
| **Projected** | Every amount |

| Assumed for a typical user | Trial, 14 days | Essential | Advanced | Pro |
|---|---|---|---|---|
| Price a month | $0 | $21 | $49 | $109 |
| Synchronization | every 8 hours | every 4 hours | every 15 minutes | adaptive, near real-time |
| MT5 accounts used (allowed) | 1 (1) | 2 (3) | 3 (5) | 5 (8) |
| Connector running / page open, hours a day | 8 / 0.7 | 14 / 1 | 16 / 1.5 | 24 / 2.5 |
| Trades in the history | 300 | 1,000 | 2,000 | 3,000 |
| Files | 3 MB | 30 MB | 100 MB | 300 MB |

### One user

Added hosting and database cost, on top of the fixed cost below. "Card" is 2.9 % and $0.30 a payment. "Merchant of record" is 5 % and $0.50; such a provider usually also handles sales taxes.
No provider is chosen, and whether each accepts a seller in the Philippines, and at which rate for foreign cards, must be checked first.

| | Trial, whole 14 days | Essential | Advanced | Pro |
|---|---|---|---|---|
| Typical user | $0.01 | $0.05 | $0.11 | $3.57 |
| Heaviest allowed use | $0.01 | $0.06 | $0.22 | $16.68 |
| Payment fee, card | none | $0.91 | $1.72 | $3.46 |
| Payment fee, merchant of record | none | $1.55 | $2.95 | $5.95 |
| Left after the higher fee and typical use | none | $19.40 | $45.94 | $99.48 |
| Left after the higher fee and heaviest use | none | $19.39 | $45.83 | $86.37 |

- For Essential and Advanced the payment fee costs far more than the infrastructure. For Pro both matter.
- **Only a limit on the server makes this true.** Without it, heaviest use would cost $0.26 for a trial, $3.55 for Essential and $7.88 for Advanced. The plan intervals are not built: today every
  account synchronizes adaptively.
- With 4 or 8 hours between messages an account looks offline today (180 s without a message). That limit has to follow the plan first. A connector that reports "still here" more often than it
  synchronizes adds requests that are not counted here.

### Trials

| Trials that become paying users | Trials for one new payer | Their cost |
|---|---|---|
| 5 % | 20 | $0.14 |
| 10 % | 10 | $0.07 |
| 20 % | 5 | $0.04 |

A thousand trials cost about $7 to $8 in added infrastructure. Emails, support and repeated trials by one person cost more than the hosting. One trial for each person needs protection that is not built.

### All paying users together

Assumed mix: 60 % Essential, 30 % Advanced, 10 % Pro, an average of $38.20. The direct cost includes hosting, database, reading of histories, trials, email, $20 monitoring and $15 signing certificate.

| Paying users | New trials a month | Income | Fees: card / merchant of record | Direct cost | Left: card / merchant of record |
|---|---|---|---|---|---|
| 10 | 8 | $382 | $14 / $24 | $80 | $288 / $278 |
| 50 | 40 | $1,910 | $70 / $120 | $101 | $1,738 / $1,688 |
| 100 | 80 | $3,820 | $141 / $241 | $107 | $3,572 / $3,472 |
| 500 | 400 | $19,100 | $704 / $1,205 | $307 | $18,089 / $17,588 |
| 1,000 | 800 | $38,200 | $1,408 / $2,410 | $681 | $36,112 / $35,109 |
| 5,000 | 4,000 | $191,000 | $7,039 / $12,050 | $2,505 | $181,456 / $176,445 |

"Left" is income minus fees and direct cost. It is **not profit**: taxes (including VAT or percentage tax), wages, support, marketing, legal work, business registration, domain, refunds, disputed
payments, currency conversion and a second backup place are missing. With 80 % Essential, 15 % Advanced and 5 % Pro, 100 paying users bring in $2,960 and leave about $2,660 to $2,742.

### Break-even

| To cover | 60 / 30 / 10 | 80 / 15 / 5 | Essential only |
|---|---|---|---|
| Fixed direct cost, about $80 a month | 3 paying users | 3 | 4, or 5 with the higher fee |
| The same and $500 a month of other costs (an example, not a budget) | 17 | 21 | 29 to 30 |

About $80 a month is due before the first customer: Vercel Pro $20, Supabase Pro $25, monitoring $20, certificate $15. Vercel's current plan is for personal, non-commercial use, so
Vercel Pro is needed for paid plans at the latest. At 1 in 10, three paying users need about 30 trials.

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
| **Assumed** | 20 full reads a day and active user; 1,000 trades in public testing; 4 emails a user and month; $20 monitoring, $15 signing certificate, $0 to $35 email a month (to be checked before buying) |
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

With paid plans: "Commercial plans, roadmap Version 18" above. Without income, public testing with 1,000 users costs about as much as 19 paying users of the assumed mix would bring in.
