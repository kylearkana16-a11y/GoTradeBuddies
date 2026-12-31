import { CONSENTS, type ConsentDocument, LAUNCH_CONSENTS } from "./consent";

/**
 * P2L-LEGAL-DRAFT: the legal documents, their addresses and their state. The texts are in `legal-texts.ts`, the review package for the owner and a
 * qualified reviewer in docs/legal. Nobody qualified has reviewed them. `approved` and `effective` change only after that review and the owner's
 * approval, together with a new `version`; tests/unit/legal.test.ts holds the rules.
 */
export const OPERATOR = {
  platform: "GoTradeBuddies",
  domain: "gotradebuddies.com",
  website: "https://gotradebuddies.vercel.app",
  email: "gotradebuddieshelp@gmail.com",
  country: "Philippines",
  /** The owner's working name (2026-12-29): the brand again. No person and no registered business; the registration is pending. */
  provisionalName: "Gotradebuddies",
  /** The legal name of the person or registered business. Never filled in without the owner. */
  legalName: "",
};

/** A brand cannot be the operator: only the name of a person or of a registered business counts. */
const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
export const operatorConfirmed = (name: string = OPERATOR.legalName) =>
  plain(name) !== "" && ![OPERATOR.platform, OPERATOR.provisionalName, OPERATOR.domain].some((brand) => plain(brand) === plain(name));

export type LegalId = "terms" | "privacy" | "disclaimer" | "connector" | "acceptable-use" | "cookies" | "retention" | "subscription";
export interface LegalDocument {
  id: LegalId;
  path: string;
  title: string;
  summary: string;
  version: string;
  approved: boolean;
  /** ISO date from which an approved text applies. A draft has none. */
  effective: string | null;
  /** A text for something that does not exist yet. It never blocks registration. */
  future?: true;
}

const DRAFT = { version: "draft-2026-12-28", approved: false, effective: null };

export const LEGAL_DOCUMENTS: readonly LegalDocument[] = [
  { ...DRAFT, id: "terms", path: "/terms", title: "Terms of Service", summary: "The rules for using GoTradeBuddies.", version: CONSENTS.terms.version, approved: CONSENTS.terms.approved },
  { ...DRAFT, id: "privacy", path: "/privacy", title: "Privacy Policy", summary: "What is collected, why, who handles it, and your rights.", version: CONSENTS.privacy.version, approved: CONSENTS.privacy.approved },
  { ...DRAFT, id: "disclaimer", path: "/legal/trading-disclaimer", title: "Trading Disclaimer", summary: "What the figures are, and what they are not.", version: CONSENTS.disclaimer.version, approved: CONSENTS.disclaimer.approved },
  { ...DRAFT, version: "draft-2027-01-01", id: "connector", path: "/legal/mt5-connector", title: "MT5 Connector Terms", summary: "Read-only synchronization and automatic screenshots." },
  { ...DRAFT, id: "acceptable-use", path: "/legal/acceptable-use", title: "Acceptable Use Policy", summary: "What is not allowed, and what happens then." },
  { ...DRAFT, id: "cookies", path: "/legal/cookies", title: "Cookie Policy", summary: "Every cookie and browser setting in use." },
  { ...DRAFT, id: "retention", path: "/legal/data-retention", title: "Data Retention and Deletion Policy", summary: "How long records stay, and how to remove them." },
  { ...DRAFT, version: "draft-2026-12-29", id: "subscription", path: "/legal/subscription-terms", title: "Future Subscription Terms", summary: "Plans that do not exist yet. Nothing is sold today.", future: true },
];

export const legalDocument = (id: LegalId) => LEGAL_DOCUMENTS.find((d) => d.id === id)!;
export const isLegalPath = (path: string) => LEGAL_DOCUMENTS.some((d) => d.path === path);

/** Where the full text behind each consent is. */
export const CONSENT_TEXT: Record<ConsentDocument, LegalId> = {
  terms: "terms", privacy: "privacy", disclaimer: "disclaimer", processing: "privacy", mt5_sync: "connector", screenshots: "connector", marketing: "privacy",
};

/**
 * Whether the official database accepts an acknowledgment of the Trading Disclaimer. The app and the migration `20261231000000_disclaimer_consent`
 * are ready, and that migration was applied to the official project on 2026-12-29 (docs/backend/operations.md). It opens nothing by itself.
 */
export const DISCLAIMER_RECORDED = true;

/** What still keeps public registration closed, as far as legal texts go. `src/server/env.ts` refuses to open it while this lists anything. */
export function legalGaps(): string[] {
  return [
    ...LAUNCH_CONSENTS.filter((d) => !CONSENTS[d].approved).map((d) => `consent "${d}" is a draft`),
    ...LEGAL_DOCUMENTS.filter((d) => !d.future && (!d.approved || !d.effective)).map((d) => `${d.title} is a draft`),
    ...(operatorConfirmed() ? [] : ["the legal operator is not confirmed"]),
    ...(DISCLAIMER_RECORDED ? [] : ["the migration for the Trading Disclaimer acknowledgment is not applied to the official project"]),
  ];
}
