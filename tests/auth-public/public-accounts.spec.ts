import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { CONSENTS } from "../../src/lib/consent";
import { open } from "../e2e/hydrated";
import { makePng } from "../auth/png";
import { fillRegistration } from "./registration";

/** P2K.5: two synthetic people register, are onboarded, stay apart and leave, against real Auth and Storage of the disposable stack. */
const MAIL = process.env.MAIL_URL ?? "http://127.0.0.1:54324";
const SHOTS = "artifacts/acceptance/p2k5-registration";
const RUN = Date.now().toString(36);
const ANA = { email: `ana-${RUN}@example.com`, password: "violet harbor 12 lamp" };
const BEN = { email: `ben-${RUN}@example.com`, password: "copper meadow 34 kite" };
const NEXT = "silver canyon 56 drum";

test.describe.configure({ mode: "serial", timeout: 120_000 });

let ana: Page;
let ben: Page;
let sql: Client;
const contexts: BrowserContext[] = [];
const ids = { workspace: "", user: "", account: randomUUID(), trade: randomUUID(), strategy: randomUUID(), file: "" };
const one = async (text: string, values: unknown[] = []) => (await sql.query(text, values)).rows[0];

test.beforeAll(async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  const url = process.env.LOCAL_URL ?? "";
  if (new URL(url).hostname !== "127.0.0.1") throw new Error("Synthetic fixtures need the disposable local stack (LOCAL_URL).");
  sql = new Client(url);
  await sql.connect();
  for (let i = 0; i < 2; i++) contexts.push(await browser.newContext());
  [ana, ben] = await Promise.all(contexts.map((c) => c.newPage()));
});
test.afterAll(async () => {
  await sql.end();
  await Promise.all(contexts.map((c) => c.close()));
});

interface Mail { ID: string; Subject: string; To: { Address: string }[] }
const inbox = async (to: string): Promise<Mail[]> => (await (await fetch(`${MAIL}/api/v1/messages`)).json()).messages.filter((m: Mail) => m.To[0].Address === to);
/** The newest message to an address, once it has more than `before`. */
async function mailTo(to: string, before = 0) {
  await expect.poll(async () => (await inbox(to)).length, { timeout: 15_000 }).toBeGreaterThan(before);
  const [{ ID, Subject }] = await inbox(to);
  const { HTML } = await (await fetch(`${MAIL}/api/v1/message/${ID}`)).json();
  return { subject: Subject, html: HTML as string, link: (HTML as string).match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&") };
}
async function register(page: Page, email: string) {
  await open(page, "/register");
  await fillRegistration(page, email);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Request received.")).toBeVisible();
}
async function choosePassword(page: Page, password: string, repeated = password) {
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Repeat password").fill(repeated);
  await page.getByRole("button", { name: "Create account" }).click();
}
async function signIn(page: Page, email: string, password: string) {
  await open(page, "/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
async function accept(page: Page) {
  for (const label of [/Terms of Service/, /Privacy Policy/, /Trading Disclaimer/, /stores and processes/]) await page.getByLabel(label).check();
  await page.getByRole("button", { name: "Accept and continue" }).click();
}
async function shot(page: Page, name: string) {
  // The layout eases when the window changes size, which a full-page picture does too.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !name.includes("welcome"), animations: "disabled" });
  await page.emulateMedia({ reducedMotion: null });
}
/** Dark, light and phone. */
async function shots(page: Page, name: string) {
  await shot(page, `${name}-dark`);
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await shot(page, `${name}-light`);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} fits a phone`).toBeLessThanOrEqual(390);
  await shot(page, `${name}-phone`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
}
const overview = (page: Page) => expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");

test("registration asks for no more than it needs, and answers a wrong or trapped form safely", async () => {
  await open(ana, "/login");
  await ana.getByRole("link", { name: "Create account" }).click();
  await expect(ana).toHaveURL("/register");
  await ana.waitForLoadState("networkidle");
  await shots(ana, "1-register");
  // The browser lets nothing incomplete through, and neither does the server when the browser is told to.
  await ana.getByRole("button", { name: "Create account" }).click();
  await expect(ana.getByLabel("Full name")).toBeFocused();
  await ana.locator("form").evaluate((form: HTMLFormElement) => (form.noValidate = true));
  const refused = async (reason: string) => {
    await ana.getByRole("button", { name: "Create account" }).click();
    await expect(ana.getByRole("alert").filter({ hasText: reason })).toBeVisible();
  };
  await refused("full name");
  await fillRegistration(ana, ANA.email, "password1234");
  await refused("easy to guess");
  await fillRegistration(ana, ANA.email, ANA.password, "something else 1");
  await refused("do not match");
  await fillRegistration(ana, ANA.email);
  await ana.getByLabel(/Terms of Service/).uncheck();
  await refused("Terms of Service must be accepted");
  // What was typed survives a refusal and another theme.
  await ana.getByRole("radio", { name: "Light mode" }).click();
  await expect(ana.getByLabel("Full name")).toHaveValue("Ana Maria Cruz");
  await expect(ana.getByLabel("Email address")).toHaveValue(ANA.email);
  await ana.getByRole("radio", { name: "Dark mode" }).click();
  expect(await inbox(ANA.email)).toHaveLength(0);
  await fillRegistration(ana, "someone@localhost");
  await ana.getByRole("button", { name: "Create account" }).click();
  await expect(ana.getByRole("alert").filter({ hasText: "complete email address" })).toBeVisible();
  // A program that fills in every field gets the usual answer and no message.
  const bot = `bot-${RUN}@example.com`;
  await ana.locator("input[name=website]").evaluate((e: HTMLInputElement) => (e.value = "https://spam.example"));
  await fillRegistration(ana, bot);
  await ana.getByRole("button", { name: "Create account" }).click();
  await expect(ana.getByText("Request received.")).toBeVisible();
  await ana.waitForTimeout(1_500);
  expect(await inbox(bot)).toHaveLength(0);
});

test("the emailed link changes nothing when opened; the button behind it creates the account once", async ({ request }) => {
  await register(ana, ANA.email);
  await expect(ana.getByRole("button", { name: /Send again in/ })).toBeDisabled();
  const mail = await mailTo(ANA.email);
  expect(mail.subject).toBe("Confirm your GoTradeBuddies email address");
  expect(new URL(mail.link).pathname).toBe("/auth/confirm");
  // A mail scanner opens it first, twice.
  for (let i = 0; i < 2; i++) expect((await request.get(mail.link)).status()).toBe(200);
  // Before that nobody can sign in, whatever they know.
  await signIn(ben, ANA.email, ANA.password);
  await expect(ben.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();

  await open(ana, mail.link);
  await expect(ana.getByRole("heading", { name: "Choose a password" })).toBeVisible();
  await shots(ana, "2-choose-password");
  await choosePassword(ana, "password1234");
  await expect(ana.getByRole("alert").filter({ hasText: "easy to guess" })).toBeVisible();
  await choosePassword(ana, ANA.password, "something else 1");
  await expect(ana.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  await choosePassword(ana, ANA.password);
  await expect(ana).toHaveURL("/login?notice=created");
  // The link is used up, and it signed nobody in.
  await open(ana, mail.link);
  await choosePassword(ana, ANA.password);
  await expect(ana).toHaveURL("/register?notice=link");
  await expect(ana.getByText("already used")).toBeVisible();
});

test("an address that has an account gets the same answer and no message", async () => {
  test.setTimeout(150_000);
  await ben.waitForTimeout(61_000);
  const before = (await inbox(ANA.email)).length;
  await register(ben, ANA.email);
  await ben.waitForTimeout(2_000);
  expect((await inbox(ANA.email)).filter((m) => m.Subject.startsWith("Confirm"))).toHaveLength(1);
  expect((await inbox(ANA.email)).length).toBe(before);
  // Another message within the minute is refused in the same words for every address.
  await register(ben, BEN.email);
  await open(ben, "/register");
  await fillRegistration(ben, BEN.email);
  await ben.getByRole("button", { name: "Create account" }).click();
  await expect(ben.getByRole("alert").filter({ hasText: "Too many attempts" })).toBeVisible();
  // Sending it again replaces the first link.
  const first = await mailTo(BEN.email);
  await ben.waitForTimeout(61_000);
  await register(ben, BEN.email);
  const second = await mailTo(BEN.email, 1);
  await open(ben, first.link);
  await choosePassword(ben, BEN.password);
  await expect(ben).toHaveURL("/register?notice=link");
  await open(ben, second.link);
  await choosePassword(ben, BEN.password);
  await expect(ben).toHaveURL("/login?notice=created");
});

test("the emailed code verifies the address and finishes the account in one place", async ({ browser }) => {
  const EVA = { email: `eva-${RUN}@example.com`, password: "amber willow 90 fern" };
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  contexts.push(context);
  const eva = await context.newPage();
  await open(eva, "/register");
  await fillRegistration(eva, EVA.email, EVA.password);
  await eva.getByRole("button", { name: "Create account" }).click();
  await expect(eva.getByRole("heading", { name: "Verify your email" })).toBeVisible();
  await expect(eva.getByText(EVA.email)).toBeVisible();
  await expect(eva.getByRole("button", { name: /Send again in/ })).toBeDisabled();
  await shots(eva, "1b-verify");
  const { html } = await mailTo(EVA.email);
  const code = html.match(/>(\d{6})</)![1];
  const field = eva.getByLabel("Verification code");
  await field.fill(code === "000000" ? "000001" : "000000");
  await eva.getByRole("button", { name: "Verify email" }).click();
  await expect(eva.getByRole("alert").filter({ hasText: "incorrect or has expired" })).toBeVisible();
  // Nothing exists for an address that is not proved.
  expect(Number((await one("SELECT count(*) AS n FROM app.user_profiles WHERE first_name = 'Ana Maria'")).n)).toBe(0);
  await field.fill(code);
  await eva.getByRole("button", { name: "Verify email" }).click();
  await expect(eva.getByRole("heading", { name: "Email verified" })).toBeVisible();
  await shots(eva, "1c-verified");
  // The code signed nobody in. The password from the form does, and the consents and the name are already saved.
  await eva.getByRole("link", { name: "Continue to sign in" }).click();
  await signIn(eva, EVA.email, EVA.password);
  await expect(eva.getByTestId("welcome")).toBeVisible();
  await expect(eva.getByTestId("welcome").getByLabel("First name")).toHaveValue("Ana Maria");
  await expect(eva.getByTestId("welcome").getByLabel("Last name")).toHaveValue("Cruz");
  const user = await one("SELECT p.id, (SELECT count(*)::int FROM app.workspaces w WHERE w.owner_id = p.id) AS workspaces, (SELECT array_agg(document || ':' || granted ORDER BY document) FROM app.user_consents c WHERE c.user_id = p.id) AS consents FROM app.user_profiles p WHERE p.first_name = 'Ana Maria'");
  expect(user).toMatchObject({ workspaces: 1, consents: ["disclaimer:true", "privacy:true", "processing:true", "terms:true"] });
  // The code is used up: the same form in another page cannot take the account over.
  await open(ben, "/login");
  await signIn(ben, EVA.email, "another password 77");
  await expect(ben.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test("the documents behind the sign-in pages are open to visitors and say that they are drafts", async ({ request }) => {
  for (const [path, title] of [["/terms", "Terms of Service"], ["/privacy", "Privacy Policy"]]) {
    const answer = await request.get(path, { maxRedirects: 0 });
    expect(answer.status(), path).toBe(200);
    const html = await answer.text();
    expect(html, path).toContain(title);
    expect(html, path).toContain("awaiting legal review");
  }
});

/** The controls of the page that a click at their middle does not reach. The hidden trap for bots is left out: nobody should reach it. */
const blocked = (page: Page) =>
  page.evaluate(() => {
    const controls = [...document.querySelectorAll<HTMLElement>(".auth-panel :is(a, button, input, label)")].filter((e) => e.getClientRects().length && !e.closest("[aria-hidden=true]"));
    return controls.flatMap((e) => {
      e.scrollIntoView({ block: "center", behavior: "instant" });
      const r = e.getClientRects()[0];
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit && (e.contains(hit) || hit.contains(e) || hit.closest("label")?.contains(e)) && !hit.closest(".auth-art") ? [] : [e.outerHTML.slice(0, 90)];
    });
  });

/** TAKI's entrance is over. */
const settled = (page: Page) => page.locator(".auth-art").evaluate(async (e) => { await Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)); });

test("the sign-in layout fits every screen, with TAKI whole on wide ones and never over the form", async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  // The last three are 1920x1080 at 80%, 125% and 150% zoom.
  for (const [width, height] of [[1920, 1080], [1600, 900], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 800], [2400, 1350], [1536, 864], [1024, 576]]) {
    await page.setViewportSize({ width, height });
    for (const path of ["/login", "/register", "/forgot-password", "/login/code"]) {
      await open(page, path);
      const at = `${path} ${width}x${height}`;
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
      const taki = page.locator(".auth-taki");
      const wide = width >= 1024;
      await expect(taki, at).toBeVisible({ visible: wide });
      await expect(page.locator(".auth-top .brand-wordmark"), at).toBeVisible({ visible: !wide });
      await expect(page.getByRole("radio", { name: "Light mode" }), at).toBeInViewport();
      if (wide) {
        await expect.poll(() => taki.evaluate((i: HTMLImageElement) => i.naturalWidth), at).toBe(1134);
        await settled(page);
        expect(await taki.evaluate((i) => getComputedStyle(i).objectFit), at).toBe("contain");
        // The picture inside its box: anchored to the lower right corner, never cropped, below the headline's text and off the form.
        const { panel, art, copy, form, viewport } = await page.evaluate(() => {
          const box = (q: string) => document.querySelector(q)!.getBoundingClientRect().toJSON() as DOMRect;
          const img = document.querySelector<HTMLImageElement>(".auth-taki")!;
          const b = img.getBoundingClientRect();
          const scale = Math.min(b.width / img.naturalWidth, b.height / img.naturalHeight);
          return {
            panel: box(".auth-art"), copy: box(".auth-tagline"), form: box(".auth-content"), viewport: document.documentElement.clientWidth,
            art: { left: b.right - img.naturalWidth * scale, right: b.right, top: b.bottom - img.naturalHeight * scale, bottom: b.bottom, height: img.naturalHeight * scale },
          };
        });
        expect(Math.abs(panel.width - viewport / 2), at).toBeLessThanOrEqual(1);
        expect(Math.abs(panel.height - height), at).toBeLessThanOrEqual(1);
        expect(art.left, at).toBeGreaterThanOrEqual(0);
        expect(Math.abs(art.bottom - height), at).toBeLessThanOrEqual(1);
        // Only the tip of the right ear (the upper 7% of the picture) may stand beside the tagline.
        expect(art.top + art.height * 0.07, at).toBeGreaterThanOrEqual(copy.bottom - 1);
        expect(art.right, at).toBeLessThan(form.left);
        const reach = art.right - panel.right;
        if (width >= 1366) expect(reach, at).toBeGreaterThanOrEqual(40);
        expect(reach, at).toBeLessThanOrEqual(70);
      }
      expect(await blocked(page), at).toEqual([]);
      const submit = page.locator("button[type=submit]").first();
      await submit.scrollIntoViewIfNeeded();
      // Whole, but for the fraction of a pixel a scroll position may round away.
      await expect(submit, at).toBeInViewport({ ratio: 0.98 });
    }
  }
});

test("logo, headline and TAKI are separate layers that look the same in both themes and stay while the forms change", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  contexts.push(context);
  const page = await context.newPage();
  await open(page, "/login");
  const panel = page.locator(".auth-art");
  await expect(panel.getByRole("img", { name: "GoTradeBuddies", exact: true })).toBeVisible();
  await expect(panel.locator(".auth-headline")).toHaveText("Your personal trading buddy.");
  await expect(panel.getByText("Track. Understand. Improve.")).toBeVisible();
  expect(await panel.locator(".auth-headline span").last().evaluate((e) => getComputedStyle(e).color)).toBe("rgb(0, 91, 255)");
  // The four corners of the mascot picture are clear: no rectangle around it.
  const corners = await panel.locator(".auth-taki").evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
    const paint = canvas.getContext("2d")!;
    paint.drawImage(img, 0, 0);
    const alpha = (x: number, y: number) => paint.getImageData(x, y, 1, 1).data[3];
    // Then the visor, the white forehead and the white belly, which must be solid.
    return [alpha(2, 2), alpha(1131, 2), alpha(2, 1021), alpha(1131, 1021), alpha(650, 450), alpha(600, 330), alpha(620, 980)];
  });
  expect(corners).toEqual([0, 0, 0, 0, 255, 255, 255]);
  await settled(page);
  // Clear of the divider: beyond it TAKI's hand lies on the form's half, whose colour does change.
  const clip = { x: 0, y: 0, width: 640, height: 900 };
  const dark = await page.screenshot({ clip });
  await panel.evaluate((e) => { (e as HTMLElement).dataset.same = "yes"; });
  await page.getByLabel("Email address").fill("ana@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not saved anywhere");
  await page.getByRole("radio", { name: "Light mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByLabel("Email address")).toHaveValue("ana@example.com");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("not saved anywhere");
  await page.waitForTimeout(400);
  expect((await page.screenshot({ clip })).equals(dark)).toBe(true);
  // Another page of the group changes only the right half: the same panel, and TAKI does not enter again.
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL("/forgot-password");
  await expect(panel).toHaveAttribute("data-same", "yes");
  expect(await panel.evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0);
});

test("reduced motion shows the sign-in page without any movement, and a phone never fetches TAKI", async ({ browser }) => {
  const still = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  contexts.push(still, phone);
  const page = await still.newPage();
  await page.goto("/login");
  await expect(page.locator(".auth-taki")).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  const small = await phone.newPage();
  const fetched: string[] = [];
  small.on("request", (r) => fetched.push(r.url()));
  await open(small, "/login");
  await small.waitForLoadState("networkidle");
  expect(fetched.filter((u) => u.includes("taki-mascot"))).toEqual([]);
});

test("nothing opens before the required documents are accepted, each on its own", async () => {
  await signIn(ana, ANA.email, ANA.password);
  await expect(ana.getByRole("heading", { name: "Before you start" })).toBeVisible();
  await expect(ana.locator("input[type=checkbox]:checked")).toHaveCount(0);
  await expect(ana.getByRole("button", { name: "Accept and continue" })).toBeDisabled();
  await open(ana, "/journal");
  await expect(ana.getByRole("heading", { name: "Before you start" })).toBeVisible();
  await expect(ana.locator("#sidebar")).toHaveCount(0);
  await shots(ana, "3-consent");
  // Whoever does not agree can take the records along. Nothing was accepted by that.
  const [download] = await Promise.all([ana.waitForEvent("download"), ana.getByRole("link", { name: "Download my data" }).click()]);
  expect(JSON.parse(readFileSync((await download.path())!, "utf8"))).toMatchObject({ email: ANA.email, consents: [] });
  await accept(ana);
  await expect(ana.locator("#sidebar")).toHaveCount(1);
  ids.user = (await one("SELECT id FROM auth.users WHERE email = $1", [ANA.email]).catch(() => one("SELECT user_id AS id FROM app.user_consents ORDER BY recorded_at DESC LIMIT 1"))).id;
  const { rows } = await sql.query("SELECT document, granted FROM app.user_consents WHERE user_id = $1 ORDER BY 1", [ids.user]);
  expect(rows).toEqual(["disclaimer", "privacy", "processing", "terms"].map((document) => ({ document, granted: true })));
  ids.workspace = (await one("SELECT id FROM app.workspaces WHERE owner_id = $1", [ids.user])).id;
});

test("a new version asks again, keeps every earlier answer, and whoever refuses can delete the account there", async ({ browser }) => {
  const LEO = { email: `leo-${RUN}@example.com`, password: "granite orchid 21 bell" };
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  contexts.push(context);
  const leo = await context.newPage();
  await open(leo, "/register");
  await fillRegistration(leo, LEO.email, LEO.password);
  await leo.getByRole("button", { name: "Create account" }).click();
  await leo.getByLabel("Verification code").fill((await mailTo(LEO.email)).html.match(/>(\d{6})</)![1]);
  await leo.getByRole("button", { name: "Verify email" }).click();
  await expect(leo.getByRole("heading", { name: "Email verified" })).toBeVisible();
  const { id } = await one("SELECT user_id AS id FROM app.user_consents ORDER BY recorded_at DESC LIMIT 1");
  // His answer to the Terms becomes one to an earlier version, as after an update.
  await sql.query("UPDATE app.user_consents SET version = 'earlier' WHERE user_id = $1 AND document = 'terms'", [id]);
  await signIn(leo, LEO.email, LEO.password);
  await expect(leo.getByRole("heading", { name: "Our documents have changed" })).toBeVisible();
  await expect(leo.getByText("New version: Terms of Service.")).toBeVisible();
  await expect(leo.locator("#sidebar")).toHaveCount(0);
  await shots(leo, "3b-changed");
  await accept(leo);
  await expect(leo.locator("#sidebar")).toHaveCount(1);
  const { rows } = await sql.query("SELECT version FROM app.user_consents WHERE user_id = $1 AND document = 'terms' ORDER BY recorded_at", [id]);
  expect(rows.map((r) => r.version)).toEqual(["earlier", CONSENTS.terms.version]);
  // The next update is refused.
  await sql.query("UPDATE app.user_consents SET version = 'earlier-2' WHERE user_id = $1 AND document = 'privacy'", [id]);
  await open(leo, "/");
  await expect(leo.getByRole("heading", { name: "Our documents have changed" })).toBeVisible();
  await leo.getByRole("button", { name: "Delete my account" }).click();
  const dialog = leo.getByRole("alertdialog");
  await dialog.getByLabel("Your password").fill(LEO.password);
  await dialog.getByLabel("Enter this text exactly to confirm").fill("DELETE MY ACCOUNT");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(leo).toHaveURL("/login?notice=deleted", { timeout: 60_000 });
  expect(Number((await one("SELECT (SELECT count(*) FROM auth.users WHERE id = $1) + (SELECT count(*) FROM app.user_consents WHERE user_id = $1) AS n", [id])).n)).toBe(0);
});

test("codes and links are refused once they are expired, replaced or used", async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  contexts.push(context);
  const mia = await context.newPage();
  const MIA = `mia-${RUN}@example.com`;
  const codeOf = async (before: number) => (await mailTo(MIA, before)).html.match(/>(\d{6})</)![1];
  const refused = async (code: string) => {
    await mia.getByLabel("Verification code").fill(code);
    await mia.getByRole("button", { name: "Verify email" }).click();
    await expect(mia.getByRole("alert").filter({ hasText: "incorrect or has expired" })).toBeVisible();
  };
  await open(mia, "/register");
  await fillRegistration(mia, MIA);
  await mia.getByRole("button", { name: "Create account" }).click();
  await expect(mia.getByLabel("Verification code")).toBeVisible();
  const first = await codeOf(0);
  // Expired: Supabase counts the hour from this time.
  const shift = (by: string) => sql.query(`UPDATE auth.users SET confirmation_sent_at = confirmation_sent_at ${by} interval '2 hours' WHERE email = $1`, [MIA]);
  await shift("-");
  await refused(first);
  expect((await one("SELECT email_confirmed_at FROM auth.users WHERE email = $1", [MIA])).email_confirmed_at).toBeNull();
  await shift("+");
  // Replaced: the newest message counts alone.
  await mia.waitForTimeout(61_000);
  await mia.getByRole("button", { name: "Send again", exact: true }).click();
  const second = await codeOf(1);
  if (first !== second) await refused(first);
  await mia.getByLabel("Verification code").fill(second);
  await mia.getByRole("button", { name: "Verify email" }).click();
  await expect(mia.getByRole("heading", { name: "Email verified" })).toBeVisible();
  // Used: the same code opens nothing a second time.
  const again = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/verify`, {
    method: "POST", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, "content-type": "application/json" }, body: JSON.stringify({ type: "signup", email: MIA, token: second }),
  });
  expect(again.status).toBeGreaterThanOrEqual(400);

  // The same for a sign-in code and a password link of the finished account. The waiting time between messages is tested elsewhere, so it is skipped here.
  const rewind = (by: string) => sql.query("UPDATE auth.users SET recovery_sent_at = recovery_sent_at - $2::interval, confirmation_sent_at = confirmation_sent_at - $2::interval WHERE email = $1", [MIA, by]);
  const skipWait = async () => { await sql.query("DELETE FROM app.rate_limits"); await rewind("2 minutes"); };
  await skipWait();
  let before = (await inbox(MIA)).length;
  await open(mia, "/login/code");
  await mia.getByLabel("Email address").fill(MIA);
  await mia.getByRole("button", { name: "Send message" }).click();
  const signInCode = await codeOf(before);
  await rewind("2 hours");
  await mia.getByLabel("Verification code").fill(signInCode);
  await mia.getByRole("button", { name: "Verify code" }).click();
  await expect(mia.getByRole("alert").filter({ hasText: "incorrect or has expired" })).toBeVisible();

  const resetLink = async () => {
    await skipWait();
    before = (await inbox(MIA)).length;
    await open(mia, "/forgot-password");
    await mia.getByLabel("Email address").fill(MIA);
    await mia.getByRole("button", { name: "Send reset link" }).click();
    return (await mailTo(MIA, before)).link;
  };
  const follow = async (link: string) => {
    await open(mia, link);
    await mia.locator("form").getByRole("button").first().click();
  };
  const expired = await resetLink();
  await rewind("2 hours");
  await follow(expired);
  await expect(mia).toHaveURL("/forgot-password?notice=link");
  const replaced = await resetLink();
  const newest = await resetLink();
  await follow(replaced);
  await expect(mia).toHaveURL("/forgot-password?notice=link");
  await follow(newest);
  await expect(mia).toHaveURL("/reset-password");
  await follow(newest);
  await expect(mia).toHaveURL("/forgot-password?notice=link");
});

test("once the day's registrations are used up nobody new gets a message, and a password reset still arrives", async ({ browser }) => {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  const [known, first, late] = ["mia", "zoe", "kim"].map((name) => `${name}-${RUN}@example.com`);
  await sql.query("DELETE FROM app.rate_limits");
  await sql.query("UPDATE auth.users SET recovery_sent_at = recovery_sent_at - interval '2 minutes' WHERE email = $1", [known]);
  await register(page, first);
  await mailTo(first);
  // One count for everybody. It is filled up here, in a window that ends soon: the server remembers a refusal until then.
  const filled = await sql.query("UPDATE app.rate_limits SET used = 50, expires_at = now() + interval '25 seconds' WHERE key LIKE 'registerDay:%' AND used = 1");
  expect(filled.rowCount).toBe(1);
  const ends = Date.now() + 26_000;
  await open(page, "/register");
  await fillRegistration(page, late);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Too many people registered today" })).toBeVisible();
  const before = (await inbox(known)).length;
  await open(page, "/forgot-password");
  await page.getByLabel("Email address").fill(known);
  await page.getByRole("button", { name: "Send reset link" }).click();
  expect((await mailTo(known, before)).subject).toBe("Reset your GoTradeBuddies password");
  expect(await inbox(late)).toHaveLength(0);
  expect((await sql.query("SELECT 1 FROM auth.users WHERE email = $1", [late])).rowCount).toBe(0);
  // The next window takes registrations again.
  await page.waitForTimeout(Math.max(0, ends - Date.now()));
  await register(page, first.replace("zoe", "pia"));
  await mailTo(first.replace("zoe", "pia"));
});

test("the welcome window saves what is given; closing asks again, skipping does not", async () => {
  await open(ana, "/");
  const welcome = ana.getByTestId("welcome");
  await expect(welcome).toBeVisible();
  await shots(ana, "4-welcome");
  await ana.keyboard.press("Escape");
  await expect(welcome).toHaveCount(0);
  await open(ana, "/");
  await welcome.getByLabel("First name").fill("Ana");
  await welcome.getByLabel("Last name").fill("Cruz");
  await welcome.getByLabel("Username").fill("a");
  await welcome.getByLabel("Reporting currency").selectOption("PHP");
  await welcome.getByLabel("Time zone").selectOption("Europe/London");
  await welcome.getByLabel("How did you hear").selectOption("friend");
  await welcome.getByRole("button", { name: "Save and continue" }).click();
  await expect(welcome.getByRole("alert")).toContainText("3 to 20");
  await expect(welcome.getByLabel("First name")).toHaveValue("Ana");
  await welcome.getByLabel("Username").fill(`ana_${RUN}`);
  await welcome.getByRole("button", { name: "Save and continue" }).click();
  await expect(welcome).toHaveCount(0);
  await expect(ana.locator("#sidebar")).toContainText("Ana Cruz");
  await open(ana, "/settings");
  await expect(welcome).toHaveCount(0);
  await expect(ana.getByLabel("Username")).toHaveValue(`ana_${RUN}`);
  await expect(ana.getByLabel("Time zone")).toHaveValue("Europe/London");
  await ana.getByLabel("Trading style").fill("Swing trading");
  await ana.getByRole("button", { name: "Save changes" }).click();
  await expect(ana.getByText("Profile saved.")).toBeVisible();
  await open(ana, "/settings");
  await expect(ana.getByLabel("Trading style")).toHaveValue("Swing trading");
  await shots(ana, "5-profile");

  await signIn(ben, BEN.email, BEN.password);
  await accept(ben);
  await ben.getByTestId("welcome").getByRole("button", { name: "Skip" }).click();
  await expect(ben.getByTestId("welcome")).toHaveCount(0);
  await open(ben, "/");
  await overview(ben);
  await expect(ben.getByTestId("welcome")).toHaveCount(0);
});

test("the getting-started guide follows saved records, hides and comes back", async () => {
  await open(ana, "/");
  const guide = ana.getByTestId("getting-started");
  await expect(guide).toContainText("1 of 6 done");
  await shots(ana, "6-overview-guide");
  await guide.getByRole("link", { name: "Explore Journal and Analytics" }).click();
  await expect(ana).toHaveURL("/analytics");
  await open(ana, "/");
  await expect(guide).toContainText("2 of 6 done");
  // The screen changes at once; a full page load right after would cut the save off.
  const saved = (hidden: boolean) => expect.poll(async () => (await one("SELECT guide_hidden FROM app.user_profiles WHERE id = $1", [ids.user])).guide_hidden).toBe(hidden);
  await guide.getByRole("button", { name: "Hide getting started" }).click();
  await expect(guide).toHaveCount(0);
  await saved(true);
  await open(ana, "/settings?tab=workspace");
  await ana.getByLabel("Show getting started").check();
  await saved(false);
  await open(ana, "/");
  await expect(guide).toBeVisible();
});

test("a tester has every feature and the full capacity, free of charge", async () => {
  for (const [path, title] of [["/accounts", "Accounts"], ["/analytics", "Analytics"], ["/calendar", "Calendar"], ["/certificates", "Certificates"], ["/finances", "Finances"], ["/imports", "Import"], ["/journal", "Trade journal"], ["/reports", "Reports"], ["/strategies", "Strategies"]] as const) {
    await open(ana, path);
    await expect(ana.getByRole("heading", { level: 1 }), path).toContainText(title);
    await expect(ana.locator("main"), path).not.toContainText(/upgrade|subscri|free trial|payment method|\$14\.99|\$29\.99/i);
  }
  await open(ana, "/settings?tab=workspace");
  await expect(ana.getByText("8 accounts, 8 free")).toBeVisible();
  await expect(ana.getByText("of 100 MB")).toBeVisible();
});

test("MT5 asks for its own consent before the first connection", async () => {
  await sql.query("INSERT INTO app.accounts (id, workspace_id, provider_name, label, type, status, login, server, server_key) VALUES ($1, $2, 'Synthetic', 'Ana Live', 'Personal Live', 'Active', '7101', 'Synthetic-Live', 'synthetic-live')", [ids.account, ids.workspace]);
  await sql.query("INSERT INTO app.trades (id, workspace_id, account_id, trading_day, symbol, direction, recorded_net) VALUES ($1, $2, $3, '2026-12-01', 'ANAUSD', 'Buy', 12.34)", [ids.trade, ids.workspace, ids.account]);
  await sql.query("INSERT INTO app.strategies (id, workspace_id, name, name_key) VALUES ($1, $2, 'Ana Plan', 'ana plan')", [ids.strategy, ids.workspace]);
  await open(ana, "/accounts/connections");
  await ana.getByRole("button", { name: "Connect MT5" }).first().click();
  const panel = ana.getByTestId("mt5-connect-panel");
  await expect(panel.getByTestId("sync-consent")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Generate Connection Code" })).toHaveCount(0);
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Agree and continue" }).click();
  await expect(panel.getByText("Which accounts do you want to connect?")).toBeVisible();
});

test("two users never reach each other's records, files or actions", async () => {
  await open(ana, "/settings");
  await ana.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: makePng(5, 64, 64) });
  await expect(ana.getByText("Profile photo saved.")).toBeVisible({ timeout: 30_000 });
  ids.file = (await one("SELECT id FROM app.files WHERE workspace_id = $1 AND status = 'ready'", [ids.workspace])).id;

  // Direct addresses.
  for (const path of [`/accounts/${ids.account}`, `/journal/${ids.trade}`, `/strategies/${ids.strategy}`, "/accounts", "/journal", "/finances", "/reports", "/certificates", "/settings"]) {
    await open(ben, path);
    await expect(ben.locator("body"), path).not.toContainText(/Ana Live|ANAUSD|Ana Plan|Ana Cruz/);
    expect(await ben.content(), path).not.toMatch(/Ana Live|ANAUSD|Ana Plan|Ana Cruz/);
  }
  // The export holds the user's own records only.
  const text = async (page: Page) => (await page.request.get("/api/account/export")).text();
  expect(await text(ana)).toContain("ANAUSD");
  expect(await text(ben)).not.toMatch(/ANAUSD|Ana Live|Ana Plan/);

  // Ben sends Ana's own requests with his session: the same action, the same record ids.
  const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
  ana.on("request", (r) => r.headers()["next-action"] && sent.push({ url: r.url(), headers: r.headers(), body: r.postData() ?? "" }));
  const requestWith = async (...parts: string[]) => {
    await expect.poll(() => sent.some((r) => parts.every((p) => r.body.includes(p)))).toBe(true);
    return sent.find((r) => parts.every((p) => r.body.includes(p)))!;
  };
  const send = async (page: Page, r: (typeof sent)[number], body = r.body) =>
    (await page.request.post(r.url, { headers: { "next-action": r.headers["next-action"], "content-type": r.headers["content-type"], accept: "text/x-component", origin: new URL(r.url).origin }, data: body })).text();

  // A private file: its owner gets a short-lived address, the other user none, and no upload into it.
  await open(ana, "/settings");
  const view = await requestWith(ids.file);
  expect(await send(ana, view)).toContain("token=");
  expect(await send(ben, view)).not.toContain("token=");
  expect((await ben.request.post(`/api/files/${ids.file}`, { headers: { origin: new URL(ben.url()).origin, "x-tradeaxis-upload": "1" }, data: makePng(6, 64, 64) })).status()).toBeGreaterThanOrEqual(400);

  // A write into Ana's journal.
  await open(ana, `/journal/${ids.trade}`);
  await ana.getByPlaceholder("What was your setup and trade rationale?").fill("a private note");
  await ana.getByRole("button", { name: "Save journal" }).click();
  await expect.poll(async () => Number((await one("SELECT count(*) AS n FROM app.journal_entries WHERE trade_id = $1", [ids.trade])).n)).toBe(1);
  const save = await requestWith(ids.trade, "a private note");
  const before = await one("SELECT to_jsonb(j)::text AS row FROM app.journal_entries j WHERE trade_id = $1", [ids.trade]);
  expect(await send(ben, save, save.body.replace("a private note", "changed by Ben"))).not.toContain('"ok":true');
  expect(await one("SELECT to_jsonb(j)::text AS row FROM app.journal_entries j WHERE trade_id = $1", [ids.trade])).toEqual(before);
  // The same request works for Ana, so it was the user that was refused.
  expect(await send(ana, save)).toContain('"ok":');
});

test("sessions are listed and end at once, and the password changes only with the old one", async ({ browser }) => {
  const other = await browser.newContext();
  contexts.push(other);
  const elsewhere = await other.newPage();
  await signIn(elsewhere, ANA.email, ANA.password);
  await overview(elsewhere);
  // Outside the workspace: an open workspace page leaves by itself (auth.spec.ts), and this asks the server's own guard.
  await elsewhere.goto("/terms");
  await open(ana, "/settings?tab=security");
  await expect(ana.getByTestId("session")).toHaveCount(2);
  await shots(ana, "7-security");
  await ana.getByRole("button", { name: /^End the session on/ }).click();
  await expect(ana.getByTestId("session")).toHaveCount(1);
  await elsewhere.goto("/journal");
  await expect(elsewhere).toHaveURL("/login?notice=ended");

  const change = async (current: string, password: string) => {
    await ana.getByLabel("Current password").fill(current);
    await ana.getByLabel("New password", { exact: true }).fill(password);
    await ana.getByLabel("Repeat new password").fill(password);
    await ana.getByRole("button", { name: "Change password" }).click();
  };
  await change("not the password 1", NEXT);
  await expect(ana.getByRole("alert").filter({ hasText: "current password is incorrect" })).toBeVisible();
  await change(ANA.password, NEXT);
  await expect(ana).toHaveURL("/login?notice=password");
  // The address can change a moment before the browser loads the page behind it, and that load would interrupt the next one.
  await expect(() => open(ana, "/login")).toPass({ timeout: 15_000 });
  await signIn(ana, ANA.email, ANA.password);
  await expect(ana.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
  await signIn(ana, ANA.email, NEXT);
  await overview(ana);
  ANA.password = NEXT;
});

test("a forgotten password is reset through the button behind the link", async ({ browser }) => {
  const before = (await inbox(ANA.email)).length;
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await open(page, "/forgot-password");
  await page.getByLabel("Email address").fill(ANA.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  const { link, subject } = await mailTo(ANA.email, before);
  expect(subject).toBe("Reset your GoTradeBuddies password");
  // Works in the browser that opens the mail, and only once.
  await open(ben, "/journal");
  await open(page, link);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/reset-password");
  await page.getByLabel("New password", { exact: true }).fill("golden thunder 78 moss");
  await page.getByLabel("Repeat new password").fill("golden thunder 78 moss");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL("/login?notice=password");
  ANA.password = "golden thunder 78 moss";
  // Every session ended, Ana's open one included; Ben's did not.
  await ana.goto("/journal");
  await expect(ana).toHaveURL(/\/login/);
  await ben.goto("/journal");
  await expect(ben).toHaveURL("/journal");
});

test("a sign-in link works only in the browser that asked for it", async ({ browser }) => {
  test.setTimeout(150_000);
  await ana.waitForTimeout(61_000);
  const before = (await inbox(ANA.email)).length;
  await open(ana, "/login/code");
  await ana.getByLabel("Email address").fill(ANA.email);
  await ana.getByRole("button", { name: "Send message" }).click();
  const { link } = await mailTo(ANA.email, before);
  const stranger = await browser.newContext();
  contexts.push(stranger);
  const page = await stranger.newPage();
  await open(page, link);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/login?notice=browser");
  await open(ana, link);
  await ana.getByRole("button", { name: "Sign in", exact: true }).click();
  await overview(ana);
});

test("deleting an account needs the password and the phrase, and removes everything of that user only", async () => {
  await open(ana, "/settings?tab=privacy");
  await shots(ana, "8-privacy");
  const start = async (password: string) => {
    await ana.getByRole("button", { name: "Delete my account" }).first().click();
    const dialog = ana.getByRole("alertdialog");
    await dialog.getByLabel("Your password").fill(password);
    await expect(dialog.getByRole("button", { name: "Delete my account" })).toBeDisabled();
    await dialog.getByLabel("Enter this text exactly to confirm").fill("DELETE MY ACCOUNT");
    return dialog;
  };
  const refused = await start("not the password 1");
  await refused.getByRole("button", { name: "Delete my account" }).click();
  await expect(refused.getByRole("alert")).toContainText("Nothing was deleted");
  await shot(ana, "9-delete-refused");
  await refused.getByRole("button", { name: "Cancel" }).click();
  await expect(refused).toHaveCount(0);
  const dialog = await start(ANA.password);
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(ana).toHaveURL("/login?notice=deleted", { timeout: 60_000 });

  const { n } = await one("SELECT (SELECT count(*) FROM app.user_profiles WHERE id = $1) + (SELECT count(*) FROM auth.users WHERE id = $1) + (SELECT count(*) FROM app.workspaces WHERE id = $2) + (SELECT count(*) FROM app.trades WHERE workspace_id = $2) + (SELECT count(*) FROM app.files WHERE workspace_id = $2) AS n", [ids.user, ids.workspace]);
  expect(Number(n)).toBe(0);
  if ((await one("SELECT to_regclass('storage.objects') IS NOT NULL AS there")).there) expect(Number((await one("SELECT count(*) AS n FROM storage.objects WHERE name LIKE $1", [`${ids.workspace}/%`])).n)).toBe(0);
  await signIn(ana, ANA.email, ANA.password);
  await expect(ana.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
  await open(ben, "/");
  await overview(ben);
});
