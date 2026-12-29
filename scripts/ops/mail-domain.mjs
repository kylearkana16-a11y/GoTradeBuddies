// P2L-AUTH-EMAIL-R: does the sender domain carry the public DNS records the email provider needs? Reads public DNS only: no account, key or
// message. A pass shows the records, not delivery. Usage: node scripts/ops/mail-domain.mjs [domain]   Guide: docs/backend/security.md, "Resend setup".
import { Resolver } from "node:dns/promises";
import { pathToFileURL } from "node:url";

/** The records Resend asks for. The bounce address lives on `send.`, so the domain's own mail settings stay untouched. */
export const mailNames = (domain) => ({ bounce: `send.${domain}`, dkim: `resend._domainkey.${domain}`, dmarc: `_dmarc.${domain}` });

/** `found`: { mx: [{exchange, priority}], spf, dkim, dmarc: string[] }, text records already joined. */
export function judgeMailDomain(found) {
  const spf = found.spf.filter((v) => /^v=spf1(\s|$)/i.test(v));
  const dmarc = found.dmarc.filter((v) => /^v=DMARC1\s*(;|$)/i.test(v));
  return [
    { name: "Bounce MX", ok: found.mx.length > 0 && found.mx.every((r) => /^feedback-smtp\.[a-z0-9-]+\.amazonses\.com\.?$/i.test(r.exchange)) },
    // Two SPF records on one name make every check fail (RFC 7208), and so do two DMARC records (RFC 7489).
    { name: "SPF", ok: spf.length === 1 && /\sinclude:amazonses\.com(\s|$)/i.test(spf[0]) },
    { name: "DKIM", ok: found.dkim.length === 1 && /(^|;)\s*p=[A-Za-z0-9+/=]{100,}/.test(found.dkim[0].replaceAll(/"\s*"/g, "")) },
    { name: "DMARC", ok: dmarc.length === 1 && /;\s*p=(none|quarantine|reject)\s*(;|$)/i.test(dmarc[0]) },
  ];
}

async function main() {
  const domain = (process.argv[2] ?? "gotradebuddies.com").toLowerCase();
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) throw new Error("Not a domain name.");
  const dns = new Resolver({ timeout: 5000, tries: 2 });
  dns.setServers(["1.1.1.1", "8.8.8.8"]);
  // Only "no such name or record" means missing. A resolver that does not answer proves nothing and ends the run.
  const ask = (work) => work.catch((e) => { if (e.code === "ENOTFOUND" || e.code === "ENODATA") return []; throw e; });
  const txt = async (name) => (await ask(dns.resolveTxt(name))).map((parts) => parts.join(""));
  const at = mailNames(domain);
  const [mx, spf, dkim, dmarc] = await Promise.all([ask(dns.resolveMx(at.bounce)), txt(at.bounce), txt(at.dkim), txt(at.dmarc)]);
  const results = judgeMailDomain({ mx, spf, dkim, dmarc });
  for (const r of results) console.log(`${r.ok ? "ok     " : "MISSING"} ${r.name}`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`DNS not checked: ${e.code ?? e.message}`); process.exitCode = 2; });
}
