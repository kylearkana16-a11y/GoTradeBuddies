/** The parts of the legal review package that are not policy text (scripts/legal-review.mjs). Facts and open points only, no legal conclusion. */
const DPA = "https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html";
const NPC = "https://privacy.gov.ph/wp-content/uploads/";

/** Source, address, requirement, meaning here, how it was read, for the reviewer. */
export const SOURCES = [
  ["Republic Act 10173, Data Privacy Act of 2012, sections 11, 12 and 13", DPA, "Transparency, legitimate purpose and proportionality; a lawful basis for every processing; stricter rules for sensitive personal information; no longer storage than needed", "The Privacy Policy lists data, purposes and a proposed basis for each. Nothing is deleted automatically today", "Full text", "Confirm each basis and whether keeping all history is proportionate"],
  ["Republic Act 10173, sections 16 and 18", DPA, "People must be told what is processed, why, who receives it, how long it is stored, who the controller is and how to reach it, and which rights they have; right to an electronic copy", "Policy, export and deletion exist. The controller's name and a backup period are missing", "Full text", "The policy cannot be complete without the controller's identity"],
  ["Republic Act 10173, sections 14, 20 and 21", DPA, "Safeguards and responsibility also when others process the data, in the country or abroad; notification of certain breaches; a named accountable person", "Supabase, Vercel, Google and Cloudflare process data, with storage in Ireland", "Full text", "Agreements with providers, breach procedure, accountable person"],
  ["National Privacy Commission, Circular 2023-04, Guidelines on Consent", `${NPC}2023/11/NPC-Circular-No.-2023-04_Guidelines-on-Consent_07Nov2023.pdf`, "Vague or blanket consent is invalid; consent is separate for each purpose, never presumed from silence, and explained at the moment it is asked", "One box for each document, none ticked beforehand, marketing optional, MT5 and screenshots asked apart", "Excerpt", "Whether acknowledgments and consents are worded and separated correctly"],
  ["National Privacy Commission, Circular 2023-07, Guidelines on Legitimate Interest", `${NPC}2024/01/NPC-Circular-No.-2023-07_Guidelines-on-Legitimate-Interest_13-December-2023.pdf`, "Purpose, necessity and balancing must be assessed and documented; not available for sensitive personal information", "Proposed for security, abuse prevention and backups. No assessment has been written", "Excerpt", "Prepare the assessment or choose another basis"],
  ["National Privacy Commission, Circular 2022-04, registration of processing systems and data protection officers", `${NPC}2023/05/Circular-2022-04-1.pdf`, "Registration from 250 employees, or sensitive personal information of 1,000 people, or where processing is likely to pose a risk; otherwise a sworn declaration", "Below the numbers today. Whether trading and financial records pose such a risk is open", "Excerpt", "Registration or declaration, and when"],
  ["Republic Act 11967, Internet Transactions Act of 2023, sections 3, 4, 23 and 24", "https://lawphil.net/statutes/repacts/ra2023/ra_11967_2023.html", "Who sells services online to consumers for a fee publishes name, address, telephone number and email, shows prices, issues receipts, protects data and offers a way to complain", "The definition of an online consumer speaks of a fee, and the service is free today. It becomes relevant with paid plans", "Full text", "Whether free testing is covered already; what the DTI requires before sales"],
  ["Republic Act 7394, Consumer Act, articles 50, 52 and 81", "https://lawphil.net/statutes/repacts/ra1992/ra_7394_1992.html", "No deceptive or unconscionable sales practice, including a claimed approval or quality that does not exist; prices must be shown", "No licence, registration, approval or guaranteed result is claimed, and planned plans are marked as plans", "Full text (articles 50 and 52); article 81 through RA 11967", "Liability clause, refund rules, wording of plans"],
  ["Republic Act 8792, Electronic Commerce Act of 2000, sections 6, 7 and 16", "https://lawphil.net/statutes/repacts/ra2000/ra_8792_2000.html", "Electronic documents and contracts are not refused only because they are electronic; they must stay intact and usable for later reference", "Consent records hold document, version, answer and time. Earlier versions of a text are kept in the project's version history only", "Full text (sections 6 and 7); section 16 by title", "Whether users must be able to open the version they accepted"],
  ["Republic Act 11765, Financial Products and Services Consumer Protection Act, section 7", "https://lawphil.net/statutes/repacts/ra2022/ra_11765_2022.html", "An investment adviser advises others for compensation on the value of investment products or on buying and selling them, or regularly issues analyses of them for compensation", "The service analyzes the user's own past records and recommends nothing", "Full text", "Whether any paid function could fall under this definition"],
  ["Department of Trade and Industry, Business Name Registration, frequently asked questions", "https://bnrs.dti.gov.ph/faq", "Who does business under a name other than their own true name registers it; the registration is not a permit to operate", "GoTradeBuddies is not registered, and the drafts say so", "Excerpt", "Form of business, local permits, tax registration"],
];

export const DECISIONS = [
  ["Legal name and form of the operator", "Owner", "No document can take effect without it"],
  ["Address and telephone number for publication", "Owner, reviewer", "Probably needed before a fee is charged"],
  ["Person accountable for data protection", "Owner", "Required to be named on request"],
  ["Approval of the migration for the Trading Disclaimer acknowledgment", "Owner", "Prepared and rehearsed on a disposable database. Until it is applied, no acknowledgment can be recorded in the official one"],
  ["Whether the separate data processing agreement stays mandatory", "Reviewer, owner", "It stays as it is until the review decides whether it is needed beside the Terms and the Privacy Policy"],
  ["Export and deletion for someone who refuses a new version", "Owner, reviewer", "The drafts promise both. The server allows both, but the consent page has no button for them yet"],
  ["Minimum age and countries served", "Owner, reviewer", "The drafts propose 18 and name no country"],
  ["Period for which backups are kept", "Owner, reviewer", "The Privacy Policy has to state it"],
  ["Agreements with Supabase, Vercel, Google and Cloudflare", "Owner", "Responsibility for processors"],
  ["Hosting plan", "Owner", "The present Vercel plan is for personal, non-commercial use"],
  ["Ownership of name, logo and TAKI", "Owner, reviewer", "Basis of the intellectual property section"],
  ["Refund policy, prices with taxes, payment provider", "Owner, reviewer", "Before any sale, not before free testing"],
  ["Real delivery of account emails", "Owner", "Users could not confirm an address or reset a password otherwise"],
];

/** How a draft becomes an agreement (src/lib/consent.ts). */
export const VERSIONS = [
  "Every document that is asked for has the version of its newest draft and, separately, the version in force. Today none is in force.",
  "A draft is never mandatory for anyone. Changing a draft asks nobody again and leaves every recorded answer valid.",
  "A document becomes mandatory only when the owner enters an approved version as the one in force. Everybody with a public account is then asked once for that version, and reaches no record before accepting it.",
  "An answer given to a draft, for example in a test, never counts for the approved version.",
  "Tests treat the drafts as if they were in force. That setting works only with a disposable local database and is refused everywhere else.",
  "News by email and automatic screenshots stay optional and separate, whatever happens to the other documents.",
];

export const MIGRATION = [
  ["What it does", "Allows one more document name, \"disclaimer\", in the consent records. No row, column, permission or other rule changes"],
  ["File", "prisma/migrations/20261231000000_disclaimer_consent/migration.sql"],
  ["Tested", "On a disposable local database: existing answers unchanged, unknown names still refused, users still separated"],
  ["Taking it back", "Possible while no acknowledgment exists. After that it stops and deletes nothing, because the acknowledgments are consent history"],
  ["Official database", "NOT APPLIED. Needs the owner's separate, explicit approval, a fresh backup and a passed test run"],
];

export const RETENTION = [
  ["Trading, financial and journal records, files", "Until the user deletes them or the account", "Whether unlimited storage is acceptable"],
  ["Detailed snapshots", "All kept. Summaries and deletion are built and switched off (owner, 2026-12-27)", "Whether and when to start, after the policy says so"],
  ["Unfinished uploads and objects without a record", "Cleanup job built and switched off", "When to switch it on"],
  ["Encrypted backups", "Made by hand, never removed on a schedule", "Proposal: 7 daily, 5 weekly, 12 monthly"],
  ["Entry after an account deletion", "Scrambled identifier, three counts, time", "Whether it is enough as evidence, and how long it stays"],
  ["Consent and activity records", "Deleted with the account", "Whether some must be kept to defend claims"],
];

export const PLANS = [
  ["Planned price a month", "$0", "$14.99", "$29.99"], ["MT5 accounts", "1", "3", "8"], ["Synchronization", "Every 5 to 15 minutes", "Enhanced", "Near real-time"], ["Analytics", "Basic", "Advanced", "Full"],
  ["Portfolio folders", "1", "5", "Multiple"], ["Storage", "10 MB", "100 MB", "500 MB"], ["Automatic screenshots", "No", "Limited", "Yes, with broker permission and consent"], ["Advertising", "Yes", "No", "No"], ["Trial", "", "", "14 days, no automatic charge"],
];
export const EXCLUDED = ["Payments, checkout and invoices", "Creator marketplace and payouts", "Copy trading", "Paid badges", "Public profiles and rankings"];

export const CHECKLIST = [
  "The owner has read every draft and corrected what does not match the plans.",
  "The legal operator is confirmed and entered (src/lib/legal.ts), and the business is registered as the reviewer requires.",
  "A qualified person has reviewed every document. Name, date and result are recorded.",
  "Every question in this package is answered or accepted in writing by the owner.",
  "The original texts of the National Privacy Commission's circulars were opened and compared.",
  "The backup period is decided and stated in the Privacy Policy and the Data Retention and Deletion Policy.",
  "The migration for the Trading Disclaimer acknowledgment is approved by the owner, applied to the official database and checked there.",
  "Final texts have a new version without \"draft\", an effective date and the approval of the owner.",
  "The final texts again match what the app does on the day of approval.",
  "Email delivery to real mailboxes is confirmed.",
  "The other launch gates have passed (docs/backend/launch-readiness.md). Only then may public registration open.",
];
