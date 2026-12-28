import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { isPublicPath } from "@/lib/auth";
import { CONSENT_DOCUMENTS, CONSENTS, LAUNCH_CONSENTS, REQUIRED_CONSENTS } from "@/lib/consent";
import { CONSENT_TEXT, DISCLAIMER_RECORDED, LEGAL_DOCUMENTS, legalDocument, legalGaps, OPERATOR, operatorConfirmed } from "@/lib/legal";
import { LEGAL_TEXTS, OPERATOR_PENDING } from "@/lib/legal-texts";
import { readServerEnv } from "@/server/env";

/* P2L-LEGAL-DRAFT: what the legal documents may and may not say, and that a draft opens nothing. */

const textOf = (id: keyof typeof LEGAL_TEXTS) => JSON.stringify(LEGAL_TEXTS[id].map((s) => [s.heading, s.body]));
const every = LEGAL_DOCUMENTS.map((d) => textOf(d.id)).join("\n");

test("every document has a text, a version and an address that a visitor can open", () => {
  expect(LEGAL_DOCUMENTS.map((d) => d.id).sort()).toEqual(Object.keys(LEGAL_TEXTS).sort());
  for (const d of LEGAL_DOCUMENTS) {
    expect(LEGAL_TEXTS[d.id].length, d.id).toBeGreaterThan(3);
    expect(d.version, d.id).toMatch(/^.{1,40}$/);
    expect(isPublicPath(d.path), d.path).toBe(true);
  }
  for (const path of ["/legal", "/legal/other", "/legal/cookies/", "/terms/x"]) expect(isPublicPath(path), path).toBe(false);
});

test("the operator is described as it is: provisional contact, no legal name, no invented registration", () => {
  expect(OPERATOR).toEqual({ platform: "GoTradeBuddies", domain: "gotradebuddies.com", website: "https://gotradebuddies.vercel.app", email: "gotradebuddieshelp@gmail.com", country: "Philippines", provisionalName: "Gotradebuddies", legalName: "" });
  for (const id of ["terms", "privacy"] as const) expect(textOf(id)).toContain(OPERATOR_PENDING);
  for (const d of LEGAL_DOCUMENTS) expect(textOf(d.id), d.id).toContain(OPERATOR.email);
  expect(every.match(/[\w.+-]+@[\w.-]+/g)!.every((e) => e.startsWith(OPERATOR.email))).toBe(true);
  expect(every).not.toMatch(/\b(Inc\.|Corp\.|LLC|Ltd|OPC|SEC registration|DTI registration|registration (no|number)|certified|fully compliant|compliant with)\b/i);
});

test("the brand and its provisional spelling never count as the legal operator", () => {
  for (const name of ["", " ", "Gotradebuddies", "GoTradeBuddies", "GO TRADE BUDDIES", "gotradebuddies.com", "GoTradeBuddies.", OPERATOR.legalName]) expect(operatorConfirmed(name), name).toBe(false);
  for (const name of ["Juan Dela Cruz", "GoTradeBuddies OPC"]) expect(operatorConfirmed(name), name).toBe(true);
  for (const id of ["terms", "privacy"] as const) expect(textOf(id)).toMatch(/is a brand.*neither a person nor a registered business.*registration is pending/);
});

test("the plans are a 14-day trial and paid plans only, and refusing a new version leaves export and deletion", () => {
  expect(textOf("terms")).toMatch(/not a permanent free plan.*trial of 14 days/);
  expect(textOf("subscription")).toMatch(/No permanent free plan is planned/);
  expect(textOf("subscription")).toMatch(/free trial of 14 days is planned, once for each person/);
  expect(every).not.toMatch(/lifetime|free forever|always free/i);
  for (const id of ["terms", "privacy"] as const) expect(textOf(id)).toMatch(/If you refuse.*download your records and delete your account/);
});

test("no document promises results, erased backups or a cleanup that is switched off", () => {
  expect(every).not.toMatch(/guaranteed (profit|return|result)|immediately (erased|deleted) from (all|every) backup/i);
  expect(textOf("retention")).toMatch(/Built, switched off/);
  expect(textOf("privacy")).toMatch(/Encrypted backups made before a deletion still contain/);
  expect(textOf("connector")).toMatch(/not affiliated with, endorsed by or sponsored by MetaQuotes/);
  expect(textOf("subscription")).toMatch(/no subscription, no payment function and no trial/);
  // Planned amounts are for the reviewer, never an offer on a public page.
  expect(every).not.toContain("$");
});

test("the Cookie Policy names every entry that the browser keeps", () => {
  const files = ["src/state/ui-store.ts", "src/components/accounts/mt5-connect.tsx", "src/components/layout/app-shell.tsx", "src/server/auth-client.ts", "src/server/actions/auth.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
  const names = [...new Set(files.match(/"(?:tradeaxis[.-][a-z.-]+|__Host-tradeaxis)"/g)!.map((n) => n.slice(1, -1)))].filter((n) => n !== "tradeaxis.demo-signed-out");
  expect(names.length).toBeGreaterThanOrEqual(8);
  for (const name of names) expect(textOf("cookies"), name).toContain(name);
});

describe("consent", () => {
  test("mandatory and optional documents are apart, and each leads to its full text", () => {
    expect(REQUIRED_CONSENTS).toEqual(expect.arrayContaining(["terms", "privacy", "disclaimer"]));
    for (const optional of ["marketing", "screenshots", "mt5_sync"] as const) expect(CONSENTS[optional].required).toBe(false);
    for (const d of CONSENT_DOCUMENTS) expect(legalDocument(CONSENT_TEXT[d])).toBeTruthy();
    for (const id of ["terms", "privacy", "disclaimer"] as const) expect(legalDocument(id)).toMatchObject({ version: CONSENTS[id].version, approved: CONSENTS[id].approved });
  });
  test("the newest migration accepts every document, and the official database holds an acknowledgment of the disclaimer since 2026-12-29", () => {
    const defined = readdirSync("prisma/migrations").sort().filter((m) => m.startsWith("2")).map((m) => readFileSync(`prisma/migrations/${m}/migration.sql`, "utf8")).filter((s) => s.includes('ADD CONSTRAINT "user_consents_document_check"'));
    const allowed = defined.at(-1)!.match(/user_consents_document_check" CHECK \(document IN \(([^)]+)\)/)![1];
    expect(CONSENT_DOCUMENTS.every((d) => allowed.includes(`'${d}'`))).toBe(true);
    // Changes only together with the migration log in docs/backend/operations.md.
    expect(DISCLAIMER_RECORDED).toBe(true);
  });
});

describe("a draft opens nothing", () => {
  test("no document is approved or dated, and the gaps say what is missing", () => {
    for (const d of LEGAL_DOCUMENTS) expect([d.approved, d.effective], d.id).toEqual([false, null]);
    const gaps = legalGaps().join("\n");
    for (const d of LAUNCH_CONSENTS) expect(gaps).toContain(`"${d}"`);
    for (const d of LEGAL_DOCUMENTS) expect(gaps.includes(`${d.title} is a draft`), d.id).toBe(!d.future);
    expect(gaps).toContain("operator is not confirmed");
    expect(gaps).not.toContain("Trading Disclaimer acknowledgment");
  });
  test("registration stays shut on a hosted project that is otherwise ready", () => {
    const ready = {
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", DATABASE_URL: "postgresql://tradeaxis_app.abc:pw@pooler.supabase.com:6543/postgres?sslmode=verify-full", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      APP_URL: "https://gotradebuddies.example", VERCEL: "1", VERCEL_ENV: "production", TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret", TRADEAXIS_REGISTRATION: "open",
    };
    for (const [name, value] of Object.entries(ready)) vi.stubEnv(name, value);
    expect(() => readServerEnv()).toThrow(/approved legal texts/);
    vi.unstubAllEnvs();
  });
});

test("the version register knows every text, and the earlier drafts stay listed", () => {
  const register = JSON.parse(readFileSync("docs/legal/versions.json", "utf8")) as Record<string, { version: string; sha256: string }[]>;
  expect(Object.keys(register).sort()).toEqual(LEGAL_DOCUMENTS.map((d) => d.id).sort());
  for (const d of LEGAL_DOCUMENTS) {
    expect(register[d.id].at(-1)!.version, d.id).toBe(d.version);
    expect(new Set(register[d.id].map((v) => v.version)).size, d.id).toBe(register[d.id].length);
    expect(new Set(register[d.id].map((v) => v.sha256)).size, d.id).toBe(register[d.id].length);
  }
  expect(register.terms.map((v) => v.version)).toEqual(expect.arrayContaining(["draft-2026-12-28", "draft-2026-12-29"]));
});

test("the review package holds exactly the texts of the app", () => {
  expect(() => execFileSync(process.execPath, ["scripts/legal-review.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  const html = readFileSync("docs/legal/review-package.html", "utf8");
  for (const d of LEGAL_DOCUMENTS) expect(html).toContain(`<section id="${d.id}" class="policy">`);
  expect(html).toContain("DRAFT for the owner");
});
