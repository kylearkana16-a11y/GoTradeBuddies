import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { emailedLink } from "@/lib/auth";

const DIR = "supabase/templates";
const read = (name: string) => readFileSync(`${DIR}/${name}.html`, "utf8");
const config = readFileSync("supabase/config.toml", "utf8").replaceAll("\r\n", "\n");

test("every email and subject carries the GoTradeBuddies name, not the old one", () => {
  const files = readdirSync(DIR);
  expect(files).toHaveLength(5);
  for (const file of files) {
    const html = readFileSync(`${DIR}/${file}`, "utf8");
    expect(html, file).toContain("GoTradeBuddies");
    expect(html, file).not.toContain("TradeAxis");
    expect(html, file).toContain('name="viewport"');
    // Nothing is loaded from elsewhere, so opening a message tells nobody.
    expect(html, file).not.toMatch(/<img|<script|<link/);
    expect(config, file).toContain(`templates/${file}"`);
  }
  const subjects = [...config.matchAll(/^subject = "(.+)"$/gm)].map((m) => m[1]);
  expect(subjects).toHaveLength(5);
  for (const subject of subjects) expect(subject).toMatch(/GoTradeBuddies/);
});

test("emailed links lead to our own pages with the one-time token", () => {
  for (const [name, path, type] of [["confirmation", "/auth/confirm", "signup"], ["magic_link", "/auth/confirm", "email"], ["recovery", "/auth/recovery", "recovery"]]) {
    const html = read(name).replaceAll("{{ .SiteURL }}", "https://gotradebuddies.vercel.app").replaceAll("{{ .TokenHash }}", "a".repeat(56));
    const url = new URL(html.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&"));
    expect(url.origin + url.pathname, name).toBe(`https://gotradebuddies.vercel.app${path}`);
    expect(emailedLink(url.searchParams.get("type"), url.searchParams.get("token_hash")), name).toEqual({ type, token: "a".repeat(56) });
  }
  for (const name of ["magic_link", "confirmation"]) expect(read(name).replace("{{ .Token }}", "123456"), name).toMatch(/>123456</);
});

test("the official project sends people to the hosted app, with registration still closed", () => {
  const remote = config.slice(config.indexOf("\n[remotes.production]\n"));
  expect(remote).toContain('site_url = "https://gotradebuddies.vercel.app"');
  expect(config).toMatch(/^enable_signup = false$/m);
  expect(remote).not.toContain("enable_signup");
});
