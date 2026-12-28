import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { LEGAL_DOCUMENTS, OPERATOR } from "../../src/lib/legal";
import { open } from "../e2e/hydrated";
import { fillRegistration } from "./registration";

/** P2L-LEGAL-DRAFT: the legal documents as a visitor meets them, and the registration form that asks for them. Sends no message. */
const SHOTS = "artifacts/acceptance/p2l-legal";
test.beforeAll(() => { mkdirSync(SHOTS, { recursive: true }); });

const shot = (page: Page, name: string, fullPage = false) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage, animations: "disabled" });
const theme = (page: Page, name: "Light mode" | "Dark mode") => page.getByRole("radio", { name }).click();
/** Contrast of an element's text with the nearest painted ground behind it. */
const contrast = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((e) => {
    // Drawn on a canvas, so any colour notation ends as plain numbers.
    const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (color: string) => { c.clearRect(0, 0, 1, 1); c.fillStyle = color; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
    const light = (color: string) => { const [r, g, b] = rgba(color).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let ground: Element | null = e;
    while (ground && rgba(getComputedStyle(ground).backgroundColor)[3] < 255) ground = ground.parentElement;
    const [a, b] = [light(getComputedStyle(e).color), light(ground ? getComputedStyle(ground).backgroundColor : "#fff")].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });

test("every document opens for a visitor, says that it is a draft and names the real contact", async ({ page }) => {
  for (const d of LEGAL_DOCUMENTS) {
    await open(page, d.path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(d.title);
    await expect(page.getByRole("note")).toContainText("draft awaiting legal review");
    const facts = page.locator(".legal-facts");
    for (const text of [/draft, not in force/i, d.version, "None yet", "To be confirmed, Philippines"]) await expect(facts).toContainText(text);
    await expect(facts.getByRole("link")).toHaveAttribute("href", `mailto:${OPERATOR.email}`);
    await expect(page.getByRole("navigation", { name: "Legal documents" }).locator("[aria-current=page]")).toHaveText(d.title);
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
  }
  const missing = await page.request.get("/legal/other", { maxRedirects: 0 });
  expect(missing.status()).toBe(307);
});

test("both themes and every width stay readable, and paper is black on white", async ({ page }) => {
  await open(page, "/privacy");
  for (const mode of ["Dark mode", "Light mode"] as const) {
    await theme(page, mode);
    await expect(page.locator("html")).toHaveAttribute("data-theme", mode === "Dark mode" ? "dark" : "light");
    // Colours ease from one theme to the other.
    for (const part of [".legal-text section p", ".legal-summary", ".legal-draft", ".legal-notice", ".legal-text td", ".legal-text th", ".legal-facts a", ".legal-nav [aria-current]"]) {
      await expect.poll(() => contrast(page, part), { message: `${mode} ${part}` }).toBeGreaterThanOrEqual(4.5);
    }
  }
  for (const [width, height] of [[320, 640], [390, 844], [820, 1180], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const d of LEGAL_DOCUMENTS) {
      await page.goto(d.path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${d.path} at ${width}`).toBeLessThanOrEqual(width);
      expect(await page.locator(".legal-text section p").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), d.path).toBeGreaterThanOrEqual(15);
    }
  }
  await open(page, "/privacy");
  await theme(page, "Dark mode");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "Legal documents" })).toBeHidden();
  await expect(page.getByRole("note")).toBeVisible();
  expect(await page.locator(".legal-text").evaluate((e) => getComputedStyle(e).color)).toBe("rgb(0, 0, 0)");
  expect(await page.locator("body").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(255, 255, 255)");
});

test("the sign-in pages lead to the documents and back, and contents jump to a section", async ({ page }) => {
  await open(page, "/login");
  for (const title of ["Terms of Service", "Privacy Policy", "Trading Disclaimer"]) {
    await page.locator(".auth-links").getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await page.getByText("Contents", { exact: true }).click();
    await page.locator(".legal-contents a").nth(2).click();
    await expect(page.locator("#section-3")).toBeInViewport();
    await page.getByRole("link", { name: "Back to GoTradeBuddies" }).click();
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("registration asks for each required document alone, leaves the optional one free, and links the drafts", async ({ page }) => {
  await open(page, "/register");
  const boxes = page.getByRole("checkbox");
  for (const box of await boxes.all()) await expect(box).not.toBeChecked();
  const required = page.getByRole("group", { name: "Required" }).getByRole("checkbox");
  const optional = page.getByRole("group", { name: "Optional" }).getByRole("checkbox");
  for (const box of await required.all()) await expect(box).toHaveAttribute("required", "");
  await expect(optional).toHaveCount(1);
  await expect(optional).not.toHaveAttribute("required", "");
  for (const path of ["/terms", "/privacy", "/legal/trading-disclaimer"]) await expect(page.locator(`form a[href="${path}"]`)).toHaveAttribute("target", "_blank");
  for (const mode of ["Light mode", "Dark mode"] as const) {
    await theme(page, mode);
    await expect.poll(() => contrast(page, "form a[href='/terms']"), { message: mode }).toBeGreaterThanOrEqual(4.5);
  }
  // The server decides, not the browser: one missing box is refused even when the page no longer insists.
  await fillRegistration(page, "legal-check@example.com");
  await required.first().uncheck();
  await page.locator("form").first().evaluate((f) => ((f as HTMLFormElement).noValidate = true));
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "must be accepted" })).toBeVisible();
});

test("pictures for the owner's review", async ({ page }) => {
  await open(page, "/terms");
  await theme(page, "Light mode");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  for (const [name, path] of [["1-terms", "/terms"], ["2-privacy", "/privacy"], ["3-disclaimer", "/legal/trading-disclaimer"]]) {
    await open(page, path);
    await shot(page, name);
  }
  await open(page, "/register");
  await page.getByRole("group", { name: "Required" }).scrollIntoViewIfNeeded();
  await shot(page, "4-registration-consent", true);
  await open(page, "/legal/cookies");
  await page.getByText("Contents", { exact: true }).click();
  await page.waitForTimeout(600);
  await shot(page, "5-navigation");
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/privacy");
  await shot(page, "6-mobile", true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/legal/data-retention");
  await theme(page, "Dark mode");
  await page.waitForTimeout(500);
  await shot(page, "7-dark");
});
