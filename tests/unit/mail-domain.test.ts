import { afterEach, expect, test, vi } from "vitest";
import { judgeMailDomain, mailNames } from "../../scripts/ops/mail-domain.mjs";
import { RULES, ruleOf } from "@/server/rate-limit";

afterEach(() => vi.unstubAllEnvs());

const good = {
  mx: [{ exchange: "feedback-smtp.eu-west-1.amazonses.com", priority: 10 }],
  spf: ["v=spf1 include:amazonses.com ~all"],
  dkim: [`p=${"A".repeat(216)}`],
  dmarc: ["v=DMARC1; p=none;"],
};
const missing = (change: object) => judgeMailDomain({ ...good, ...change }).filter((r: { ok: boolean }) => !r.ok).map((r: { name: string }) => r.name);

test("the sender domain passes only with every record, and a doubled or foreign one fails", () => {
  expect(mailNames("example.com")).toEqual({ bounce: "send.example.com", dkim: "resend._domainkey.example.com", dmarc: "_dmarc.example.com" });
  expect(missing({})).toEqual([]);
  expect(missing({ mx: [], spf: [], dkim: [], dmarc: [] })).toEqual(["Bounce MX", "SPF", "DKIM", "DMARC"]);
  expect(missing({ mx: [{ exchange: "mail.example.net", priority: 10 }] })).toEqual(["Bounce MX"]);
  expect(missing({ spf: [good.spf[0], "v=spf1 -all"] })).toEqual(["SPF"]);
  expect(missing({ spf: ["v=spf1 include:example.net ~all"] })).toEqual(["SPF"]);
  expect(missing({ dkim: ["p="] })).toEqual(["DKIM"]); // an empty key is a revoked one
  expect(missing({ dmarc: ["v=DMARC1; rua=mailto:a@example.com"] })).toEqual(["DMARC"]);
});

test("registrations of all visitors together leave half of the free plan's 100 messages a day for sign-in and recovery", () => {
  expect(RULES.registerDay).toEqual({ limit: 50, seconds: 86_400 });
  vi.stubEnv("TRADEAXIS_RATE_LIMITS", '{"registerDay": 500}');
  expect(ruleOf("registerDay").limit).toBe(500);
});
