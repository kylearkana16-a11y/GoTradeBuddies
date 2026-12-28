/**
 * P2L-LEGAL-DRAFT: writes the review package for the owner and a qualified reviewer (docs/legal/review-package.html) from the texts that the app
 * shows (src/lib/legal-texts.ts), so both always say the same. `--check` only compares.
 * It also keeps docs/legal/versions.json: the fingerprint of every published version, so a text cannot change under the same version.
 *   node scripts/legal-review.mjs [--check]
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

// The app's modules leave out the file extension, which Node itself needs.
registerHooks({
  resolve: (name, context, next) => {
    if (!/^\.\.?\//.test(name) || /\.\w+$/.test(name)) return next(name, context);
    const file = new URL(`${name}.ts`, context.parentURL);
    return next(existsSync(file) ? file.href : name, context);
  },
});
const { LEGAL_DOCUMENTS, legalGaps, OPERATOR, operatorConfirmed } = await import("../src/lib/legal.ts");
const { LEGAL_TEXTS } = await import("../src/lib/legal-texts.ts");
const { CONSENTS } = await import("../src/lib/consent.ts");
const { SOURCES, DECISIONS, RETENTION, PLANS, EXCLUDED, CHECKLIST, VERSIONS, MIGRATION } = await import("./legal-review-data.mjs");
const { CONSENT_DOCUMENTS } = await import("../src/lib/consent.ts");

const REGISTER = fileURLToPath(new URL("../docs/legal/versions.json", import.meta.url));
const register = JSON.parse(readFileSync(REGISTER, "utf8"));
/** Title and text as a reader sees them, without the questions for the reviewer. */
const fingerprint = (d) => createHash("sha256").update(JSON.stringify([d.title, LEGAL_TEXTS[d.id].map((s) => [s.heading, s.body])])).digest("hex");
const unregistered = [];
for (const d of LEGAL_DOCUMENTS) {
  const known = (register[d.id] ??= []).find((v) => v.version === d.version);
  const sha256 = fingerprint(d);
  if (known && known.sha256 !== sha256) {
    console.error(`${d.title}: the text changed but its version is still ${d.version}. Give it a new version (docs/legal/README.md).`);
    process.exit(1);
  }
  if (known) continue;
  unregistered.push(d.title);
  register[d.id].push({ version: d.version, sha256, text: "src/lib/legal-texts.ts in the commit that adds this line" });
}

const OUT = fileURLToPath(new URL("../docs/legal/review-package.html", import.meta.url));
const esc = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const list = (items, tag = "ul") => `<${tag}>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</${tag}>`;
const table = (head, rows) =>
  `<div class="wide"><table><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${/^https:\/\/\S+$/.test(c) ? `<a href="${esc(c)}">${esc(c)}</a>` : esc(c)}</td>`).join("")}</tr>`).join("\n")}</tbody></table></div>`;
const block = (b) => (typeof b === "string" ? `<p>${esc(b)}</p>` : "list" in b ? list(b.list) : table(b.head, b.rows));

const policies = LEGAL_DOCUMENTS.map((d) => `<section id="${d.id}" class="policy">
<h2>${esc(d.title)}</h2>
<p class="draft">${d.future ? "FUTURE DRAFT" : "DRAFT"}, not in force. Version ${esc(d.version)}. Address in the app: ${esc(d.path)}</p>
${LEGAL_TEXTS[d.id].map((s, i) => `<h3>${i + 1}. ${esc(s.heading)}</h3>
${s.body.map(block).join("\n")}${s.review ? `\n<aside><strong>For the reviewer</strong>${list(s.review)}</aside>` : ""}`).join("\n")}
</section>`);
const questions = LEGAL_DOCUMENTS.flatMap((d) => LEGAL_TEXTS[d.id].flatMap((s, i) => (s.review ?? []).map((q) => [`${d.title}, ${i + 1}`, q])));
const consents = [
  ["Terms of Service", "Mandatory", "Built. Own box, checked by the server, stored with version and time"],
  ["Privacy Policy", "Mandatory (acknowledgment, not consent to everything in it)", "Built, as above"],
  ["Trading Disclaimer", "Mandatory (acknowledgment)", "Built and tested. Own box, checked by the server, stored with version and time. The official database accepts it since 2026-12-29. Not asked while the text is a draft and registration is closed"],
  [CONSENTS.processing.title, "Mandatory today", "Built earlier. Whether it is needed beside the contract is a question for the reviewer"],
  [CONSENTS.marketing.title, "Optional", "Built. Never ticked beforehand; can be withdrawn in Settings without losing access"],
  [CONSENTS.mt5_sync.title, "Asked before the first connection", "Built. Withdrawing it disconnects every connector"],
  [CONSENTS.screenshots.title, "Optional, for each MT5 account", "Built. Never part of registration"],
];
const parts = [
  ["operator", "Platform and operator", table(["Item", "State"], [
    ["Platform", OPERATOR.platform], ["Domain", `${OPERATOR.domain} (not connected yet)`], ["Current website", OPERATOR.website], ["Contact", OPERATOR.email], ["Country", OPERATOR.country],
    ["Operator name given by the owner", `"${OPERATOR.provisionalName}" (2026-12-29). Provisional: the brand again, not a person and not a registered business`],
    ["Legal operator", operatorConfirmed() ? OPERATOR.legalName : "NOT CONFIRMED: the name of an individual or of a registered business. The app does not accept the brand as this name"], ["Business registration", "PENDING. The project is not registered as a business today"],
    ["Financial licence", "None, and none is claimed"], ["Public registration", "Closed"], ["Billing", "Not built, not active"], ["Email delivery to real mailboxes", "Not verified"],
  ])],
  ["decisions", "Unresolved business information and decisions", table(["Decision", "Who", "Why it matters"], DECISIONS)],
  ["consents", "Proposed consent requirements", table(["Document", "Kind", "State"], consents)],
  ["versions", "Draft and active versions", `${list(VERSIONS)}${table(["Document", "Newest draft", "Version in force"], CONSENT_DOCUMENTS.map((d) => [CONSENTS[d].title, CONSENTS[d].draft, CONSENTS[d].active ?? "None"]))}<h3>Versions so far</h3>${table(["Document", "Version", "SHA-256 of the text", "Where the text is"], LEGAL_DOCUMENTS.flatMap((d) => register[d.id].map((v) => [d.title, v.version, v.sha256, v.text])))}`],
  ["migration", "Database change behind the Trading Disclaimer acknowledgment", table(["Point", "State"], MIGRATION)],
  ["retention-decisions", "Data retention decisions", table(["Subject", "Today", "To decide"], RETENTION)],
  ["plans", "Future subscriptions: planned figures and exclusions", `<p>Recorded owner strategy (docs/ROADMAP.md). Not built, not offered, not shown on the public page.</p>${table(["", "Trial", "Essential", "Advanced", "Pro"], PLANS)}<p>Not part of these drafts:</p>${list(EXCLUDED)}`],
  ["sources", "Sources", `<p>Checked on 2026-12-28. "Full text" was read at the address given. "Excerpt" means that the Commission's site refused automated reading, so only passages shown by a search of that site were read: the reviewer has to open the original.</p>${table(["Source", "Address", "Requirement", "Meaning for GoTradeBuddies", "Read", "For the reviewer"], SOURCES)}`],
  ["questions", "Unresolved legal questions", table(["Where", "Question"], questions)],
  ["checklist", "Approval checklist", `<ol class="check">${CHECKLIST.map((c) => `<li><span aria-hidden="true">☐</span> ${esc(c)}</li>`).join("")}</ol><p>What the app itself still reports as missing before registration can open:</p>${list(legalGaps())}`],
];
const html = `<!DOCTYPE html>
<!-- Generated by scripts/legal-review.mjs. Do not edit: change src/lib/legal-texts.ts or scripts/legal-review-data.mjs and run it again. -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>DRAFT: GoTradeBuddies legal review package</title>
<style>
:root{color-scheme:light dark;--line:#8886;--note:#a16207}
body{max-width:62rem;margin:0 auto;padding:1.5rem 1.25rem 4rem;font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
h1{line-height:1.2}h2{margin-top:3rem;padding-top:1rem;border-top:2px solid var(--line)}h3{margin:1.6rem 0 .4rem}
p,li{max-width:46rem}.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.88rem;margin:.6rem 0 1.2rem}
th,td{border:1px solid var(--line);padding:.45rem .6rem;text-align:left;vertical-align:top;min-width:6rem}
.draft,.banner{font-weight:600;color:var(--note)}@media(prefers-color-scheme:dark){:root{--note:#fbbf24}}.banner{border:2px solid;border-radius:8px;padding:.8rem 1rem;max-width:none}
aside{border-left:4px solid var(--note);padding:.1rem 1rem;margin:.8rem 0}.check{list-style:none;padding:0}
@media print{body{font-size:10.5pt;max-width:none;padding:0}.policy{break-before:page}h2,h3{break-after:avoid}tr,aside{break-inside:avoid}}
</style></head><body>
<h1>GoTradeBuddies: legal review package</h1>
<p class="banner">DRAFT for the owner and a qualified legal reviewer. Nothing here is approved, in force or legal advice, and it is no statement that the platform complies with any law.</p>
<nav aria-label="Contents"><h2>Contents</h2><ol>${[...parts.map(([id, title]) => [id, title]), ...LEGAL_DOCUMENTS.map((d) => [d.id, `Draft: ${d.title}`])].map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join("")}</ol></nav>
<main>
${parts.map(([id, title, body]) => `<section id="${id}"><h2>${esc(title)}</h2>\n${body}</section>`).join("\n")}
${policies.join("\n")}
</main></body></html>
`;
if (process.argv.includes("--check")) {
  if (unregistered.length) console.error(`Not in docs/legal/versions.json: ${unregistered.join(", ")}.`);
  const same = !unregistered.length && existsSync(OUT) && readFileSync(OUT, "utf8").replaceAll("\r\n", "\n") === html;
  if (!same) console.error("docs/legal/review-package.html is out of date. Run: node scripts/legal-review.mjs");
  process.exitCode = same ? 0 : 1;
} else {
  writeFileSync(REGISTER, `${JSON.stringify(register, null, 2)}\n`);
  writeFileSync(OUT, html);
  console.log(`Written: ${OUT}`);
}
