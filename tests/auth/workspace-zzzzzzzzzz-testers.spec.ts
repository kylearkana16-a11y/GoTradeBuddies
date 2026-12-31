import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { open } from "../e2e/hydrated";

/**
 * P2L-PRIVATE-TESTING-R2 on the disposable local stack: an approved tester proves the address through the emailed link and gets a workspace of
 * their own; an account that is not on the list gets nothing, whatever it proves. Runs last and removes its accounts, so CI's count is unchanged.
 */
const TESTER = "7e57e700-0000-4000-8000-000000000001"; // playwright.auth.config.ts
const MAIL = "http://127.0.0.1:54324";
const ADDRESS = { tester: "tester@example.com", stranger: "stranger@example.com" };
const PASSWORD = "tester words of my own";
const OWNER_PASSWORD = "second long password 2";
const { auth } = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

test.describe.configure({ mode: "serial", timeout: 120_000 });

async function sql(text: string, values: unknown[] = []) {
  const url = process.env.LOCAL_URL;
  if (!url || !/@(127\.0\.0\.1|localhost):54322\//.test(url)) throw new Error("Synthetic accounts need the disposable local stack (LOCAL_URL).");
  const db = new Client(url);
  await db.connect();
  try {
    return (await db.query(text, values)).rows;
  } finally {
    await db.end();
  }
}
const workspaces = (user: string) => sql("SELECT id FROM app.workspaces WHERE owner_id = $1", [user]);
const idOf = async (email: string): Promise<string | undefined> => (await sql("SELECT id FROM auth.users WHERE email = $1", [email]))[0]?.id;

async function signIn(page: Page, email: string, password: string) {
  await open(page, "/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const refused = async (page: Page) => {
  await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
  expect((await page.request.get("/accounts", { maxRedirects: 0 })).status()).toBe(307);
};

/** Asks for the message as anyone can, and opens its link. */
async function openEmailedLink(page: Page, email: string) {
  const inbox = async (): Promise<{ ID: string; To: { Address: string }[] }[]> => (await (await fetch(`${MAIL}/api/v1/messages`)).json()).messages;
  await open(page, "/forgot-password");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If this address has an account")).toBeVisible();
  const mine = async () => (await inbox()).find((m) => m.To.some((to) => to.Address === email));
  await expect.poll(mine, { timeout: 15_000 }).toBeTruthy();
  const { HTML } = await (await fetch(`${MAIL}/api/v1/message/${(await mine())!.ID}`)).json();
  await open(page, HTML.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&"));
  await page.getByRole("button", { name: "Continue" }).click();
}

async function remove() {
  for (const email of Object.values(ADDRESS)) {
    const id = await idOf(email);
    if (!id) continue;
    await sql("DELETE FROM app.audit_events WHERE workspace_id IN (SELECT id FROM app.workspaces WHERE owner_id = $1)", [id]);
    await sql("DELETE FROM app.workspaces WHERE owner_id = $1", [id]);
    await sql("DELETE FROM app.user_profiles WHERE id = $1", [id]);
    await auth.admin.deleteUser(id);
  }
}
test.beforeAll(remove);
test.afterAll(remove);

test("an approved tester proves the address, chooses a password and gets an empty workspace apart from the owner's", async ({ browser }) => {
  // The same unconfirmed account as `npm run tester:create` makes, under the ID the server was started with.
  expect((await auth.admin.createUser({ id: TESTER, email: ADDRESS.tester, email_confirm: false })).error).toBeNull();
  const page = await (await browser.newContext()).newPage();
  await signIn(page, ADDRESS.tester, PASSWORD);
  await refused(page);

  await openEmailedLink(page, ADDRESS.tester);
  await expect(page).toHaveURL("/reset-password");
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat new password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL("/login?notice=password");
  expect((await sql("SELECT email_confirmed_at IS NOT NULL AS proved FROM auth.users WHERE id = $1", [TESTER]))[0].proved).toBe(true);

  await signIn(page, ADDRESS.tester, PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
  expect(await workspaces(TESTER)).toHaveLength(1);

  // The strategies that earlier specs left in the owner's workspace: the owner sees them, the tester sees none and cannot open one by its address.
  const owner = (await idOf("owner@example.com"))!;
  const names: string[] = (await sql("SELECT s.name FROM app.strategies s JOIN app.workspaces w ON w.id = s.workspace_id WHERE w.owner_id = $1", [owner])).map((r) => r.name);
  expect(names.length).toBeGreaterThan(0);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, "owner@example.com", OWNER_PASSWORD);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Overview");
  await open(other, "/strategies");
  await expect(other.getByRole("main")).toContainText(names[0]);
  const addresses = await other.locator('main a[href^="/strategies/"]').evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
  for (const path of ["/", "/accounts", "/finances", "/journal", "/reports", "/strategies", ...addresses.slice(0, 1)]) {
    const html = await (await page.request.get(path)).text();
    for (const name of names) expect(html, `${path}: ${name}`).not.toContain(name);
    expect(html, path).not.toContain("owner@example.com");
  }
  expect((await workspaces(owner)).map((w) => w.id)).not.toContain((await workspaces(TESTER))[0].id);
  await page.context().close();
  await other.context().close();
});

test("an account that is not on the list is refused, even with a proved address and the right password", async ({ browser }) => {
  const create = () => execFileSync(process.execPath, ["scripts/create-tester.mjs", ADDRESS.stranger], { encoding: "utf8" });
  const said = create();
  const id = (await idOf(ADDRESS.stranger))!;
  expect(said).toContain(`address not proved yet. User ID: ${id}`);
  expect(create()).toContain(`already there, address not proved yet. User ID: ${id}`);

  const page = await (await browser.newContext()).newPage();
  await openEmailedLink(page, ADDRESS.stranger);
  await expect(page).toHaveURL(/\/forgot-password\?notice=link/);
  const password = randomBytes(18).toString("base64url");
  expect((await auth.admin.updateUserById(id, { password, email_confirm: true })).error).toBeNull();
  await signIn(page, ADDRESS.stranger, password);
  await refused(page);
  expect(await workspaces(id)).toHaveLength(0);
  await page.context().close();
});
