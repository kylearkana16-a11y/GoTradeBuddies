interface ConsentText {
  draft: string;
  active: string | null;
  required: boolean;
  title: string;
  label: string;
  summary: string;
}

/**
 * P2K.5: what a user agrees to, one document each, never bundled. These are short plain summaries; the full texts are in `legal-texts.ts`.
 * P2L-LEGAL-DRAFT-R: `draft` names the newest text, `active` the one in force, and nothing is in force until the owner has approved a reviewed
 * text and enters its version here. From then on a new draft changes `draft` only: nobody is asked again, and every earlier answer keeps
 * counting, until `active` changes. How to do that: docs/legal/README.md, "Draft and active versions".
 */
const DOCUMENTS = {
  terms: { draft: "draft-2026-12-29", active: null, required: true, title: "Terms of Service", label: "I accept the Terms of Service.", summary: "GoTradeBuddies is a journal and analytics tool in public testing. It gives no trading or tax advice and never places a trade." },
  privacy: { draft: "draft-2027-01-01", active: null, required: true, title: "Privacy Policy", label: "I have read the Privacy Policy.", summary: "Your email address, your profile and the records you add are used to run your workspace. They are not sold." },
  disclaimer: { draft: "draft-2026-12-28", active: null, required: true, title: "Trading Disclaimer", label: "I have read the Trading Disclaimer.", summary: "Trading can lose all the money you put in. The figures describe your past records. They are no advice and promise no result." },
  processing: { draft: "draft-2026-12-27", active: null, required: true, title: "Data processing", label: "I agree that GoTradeBuddies stores and processes these records for me.", summary: "Records and files are stored with Supabase. Only you can open your workspace. You can export your data or delete your account in Settings." },
  mt5_sync: { draft: "draft-2027-01-01", active: null, required: false, title: "Read-only MT5 synchronization", label: "I agree that GoTradeBuddies Connector reads the MT5 accounts I connect and sends their data to my workspace.", summary: "It reads the balance, equity, open positions, orders and deal history. It never trades and never asks for a password. You can disconnect at any time." },
  screenshots: { draft: "capture-2026-12-25", active: null, required: false, title: "Automatic screenshots", label: "Asked for each MT5 account before screenshots are switched on.", summary: "Off until you switch it on for an account whose broker permits it." },
  marketing: { draft: "draft-2026-12-26", active: null, required: false, title: "News by email", label: "Send me product news by email. Optional.", summary: "Off unless you choose it. No news is sent during public testing." },
} as const satisfies Record<string, ConsentText>;

export type ConsentDocument = keyof typeof DOCUMENTS;
export const CONSENT_DOCUMENTS = Object.keys(DOCUMENTS) as ConsentDocument[];

export interface Consent extends ConsentText {
  /** The version that is shown, asked and recorded: the one in force, else the draft. */
  version: string;
  approved: boolean;
}
export const inUse = (text: ConsentText): Consent => ({ ...text, version: text.active ?? text.draft, approved: text.active !== null });
export const CONSENTS = Object.fromEntries(CONSENT_DOCUMENTS.map((d) => [d, inUse(DOCUMENTS[d])])) as Record<ConsentDocument, Consent>;
/** Mandatory once in force. */
export const REQUIRED_CONSENTS = CONSENT_DOCUMENTS.filter((d) => CONSENTS[d].required);
/**
 * What a public account must have accepted now. A draft is never mandatory. Only a rehearsal on a disposable local stack treats the drafts as if
 * they were in force (`TRADEAXIS_REHEARSE_POLICIES`, src/server/env.ts).
 */
export const mandatoryConsents = (rehearsal: boolean, consents: Record<ConsentDocument, Consent> = CONSENTS) =>
  CONSENT_DOCUMENTS.filter((d) => consents[d].required && (consents[d].approved || rehearsal));
/** Texts that must be approved before anyone outside a test can register. */
export const LAUNCH_CONSENTS: ConsentDocument[] = [...REQUIRED_CONSENTS, "mt5_sync", "screenshots"];

export interface ConsentRecord { document: ConsentDocument; version: string; granted: boolean; recordedAt: string }

/** The newest answer to the version of a document that is in use. An answer to another version does not count. */
export const isGranted = (records: readonly ConsentRecord[], document: ConsentDocument, version = CONSENTS[document].version) =>
  records.find((r) => r.document === document && r.version === version)?.granted === true;
