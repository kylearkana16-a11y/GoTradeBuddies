import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { open } from "../e2e/hydrated";

/**
 * P2L-PRIVATE-TESTING-R on the disposable local stack (CI only): the 30-minute schedule every real account gets, on a second server with the same
 * build and database (playwright.auth.config.ts). Time passes by moving the saved time of the last synchronization back. Synthetic values; the
 * account and firm are deleted through the app at the end, so CI's count check is unchanged.
 */
const APP = "http://localhost:3002";
const FIRM = "Schedule Test Broker";
const LABEL = "Schedule Demo 50K";
const LOGIN = "7007777";
const SERVER = "Synthetic-Schedule";
const SHOTS = "artifacts/acceptance/p2l-private-testing-r/sync";

test.use({ baseURL: APP });
test.describe.configure({ mode: "serial", timeout: 300_000 });

let page: Page;
let api: APIRequestContext;
let token = "";
let seq = 0;
const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

async function sql(text: string, values: unknown[] = []) {
  const url = process.env.LOCAL_URL;
  if (!url || !/@(127\.0\.0\.1|localhost):54322\//.test(url)) throw new Error("Synthetic fixtures need the disposable local stack (LOCAL_URL).");
  const db = new Client(url);
  await db.connect();
  try {
    return (await db.query(text, values)).rows;
  } finally {
    await db.end();
  }
}
const count = async (text: string, values: unknown[] = []) => Number((await sql(text, values))[0].n);
/** As if the last synchronization had been this many minutes ago. */
const synchronizedAgo = async (minutes: number) => {
  await sql("UPDATE app.account_connections SET last_success_at = now() - $2 * interval '1 minute' WHERE account_id = (SELECT id FROM app.accounts WHERE login = $1)", [LOGIN, minutes]);
  await sql("UPDATE app.connector_devices SET last_success_at = now() - $2 * interval '1 minute' WHERE account_id = (SELECT id FROM app.accounts WHERE login = $1)", [LOGIN, minutes]);
};

const identity = { login: LOGIN, server: SERVER, company: "Synthetic Broker Ltd", currency: "USD", tradeMode: "demo", marginMode: "hedging" };
const terminal = { build: 5000, connected: true, offsetMinutes: 0 };
const deal = (o: Record<string, unknown>) => ({
  order: null, symbol: "NZDCAD", volume: "1.00", price: "0.80000", profit: "0.00", commission: "-3.00", swap: "0.00", fee: "0.00", sl: null, tp: null,
  reason: "client", riskMoney: null, rewardMoney: null, ...o,
});
const trade = (n: number, profit: string) => [
  deal({ ticket: `${n}1`, position: `${n}`, time: "2026.12.10 09:00:00", type: "buy", entry: "in" }),
  deal({ ticket: `${n}2`, position: `${n}`, time: "2026.12.10 11:00:00", type: "sell", entry: "out", price: "0.80600", profit }),
];
const figures = (balance: string, equity: string) => ({ balance, equity, profit: "15.00", margin: "40.00", freeMargin: "50000.00", marginLevel: "125780.00", credit: "0.00" });
const send = (over: Record<string, unknown> = {}, route = "sync") =>
  api.post(`/api/connector/v1/${route}`, {
    headers: { authorization: `Bearer ${token}` },
    data: {
      v: 1, batchId: randomUUID(), seq: ++seq, sentAt: new Date().toISOString(), identity, terminal, account: figures("50297.00", "50312.00"),
      positions: [{ ticket: "71009", symbol: "NZDCAD", type: "sell", volume: "0.50", priceOpen: "0.80500", time: "2026.12.20 08:00:00", priceCurrent: "0.80470", sl: "0.80700", tp: null, profit: "15.00", swap: "0.00" }],
      orders: [], deals: trade(71001, "303.00"), history: { from: "1970.01.01 00:00:00", to: "2026.12.20 09:00:00", complete: true }, ...over,
    },
  });
const beat = () => send({ account: null, positions: null, orders: null, deals: [], history: undefined });
const card = () => page.locator(".connection-card").filter({ hasText: LABEL });

test.beforeAll(async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  page = await (await browser.newContext({ baseURL: APP, viewport: { width: 1440, height: 900 } })).newPage();
  api = await request.newContext({ baseURL: APP });
  await open(page, "/login");
  await page.getByLabel("Email address").fill("owner@example.com");
  await page.getByLabel("Password", { exact: true }).fill("second long password 2");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
});
test.afterAll(async () => {
  await api.dispose();
  await page.context().close();
});

test("the first synchronization is immediate; the server refuses the next one for 30 minutes", async () => {
  await open(page, "/accounts/connections");
  await page.getByRole("button", { name: "Add connection" }).click();
  await page.getByLabel("Prop firm or broker name").fill(FIRM);
  await page.getByLabel("Account name / plan").fill(LABEL);
  await page.getByLabel("MT5 account number").fill(LOGIN);
  await page.getByLabel("Exact broker server").fill(SERVER);
  await page.getByLabel("Nominal account size (USD)").fill("50000");
  await page.getByLabel("Prop account stage").selectOption("Free Trial");
  await page.getByLabel("Environment", { exact: true }).selectOption("demo");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByRole("status").filter({ hasText: "manual / not connected" })).toBeVisible();
  await card().getByRole("button", { name: `Connect MT5: ${LABEL}` }).click();
  await page.getByText("Advanced connection options").click();
  await page.getByRole("button", { name: "Create pairing code" }).click();
  const code = (await page.getByTestId("pairing-code").textContent())!.trim();
  token = (await (await api.post("/api/connector/v1/pair", { data: { v: 1, code, identity, terminal } })).json()).token;
  const pending = page.getByTestId("pending-connector");
  await expect(pending).toContainText(`Matches ${LABEL}`, { timeout: 20_000 });
  await pending.getByRole("button", { name: "Approve and start sync" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Approved." })).toBeVisible();

  const first = await send();
  expect([first.status(), await first.json()]).toMatchObject([200, { ok: true, interval: 1800, nextIn: 1800, backfillDone: true }]);
  const early = await send({ account: figures("1.00", "1.00"), deals: trade(71002, "999.00") });
  expect([early.status(), early.headers()["retry-after"]]).toEqual([429, "300"]);
  expect(await early.json()).toMatchObject({ ok: false, code: "interval", interval: 1800 });
  expect((await send({}, "live")).status()).toBe(429);
  const life = await beat();
  expect([life.status(), (await life.json()).nextIn > 1700]).toEqual([200, true]);
  expect(await count("SELECT count(*) AS n FROM app.trades t JOIN app.accounts a ON a.id = t.account_id WHERE a.login = $1", [LOGIN])).toBe(1);
});

test("the pages show connection, last and next synchronization and the interval, and never call the figures live", async () => {
  await open(page, "/accounts/connections");
  await expect(card()).toContainText("Connected");
  await expect(card().getByTestId("sync-schedule")).toContainText(/Synchronizes every 30 minutes · Next: /);
  await expect(card()).not.toContainText("Stale data");
  await shot("connections");
  await card().getByRole("button", { name: "Overview" }).click();
  const section = page.getByTestId("live-broker");
  await expect(section).toContainText("71009");
  await expect(section.getByRole("heading", { name: "MT5 data" })).toBeVisible();
  await expect(section).toContainText("Synchronizes every 30 minutes");
  await expect(section).not.toContainText(/\blive\b/i);
  await shot("account");
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => (t === "light" ? localStorage.setItem("tradeaxis.theme", "light") : localStorage.removeItem("tradeaxis.theme")), theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(section).toContainText("Synchronizes every 30 minutes");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(`account-phone-${theme}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("overdue figures are called stale while the connector is still there, and a silent connector offline", async () => {
  await synchronizedAgo(45);
  expect((await beat()).status()).toBe(200);
  await open(page, "/accounts/connections");
  await expect(card()).toContainText("Connected");
  await expect(card()).toContainText("Stale data");
  await shot("stale");
  await sql("UPDATE app.connector_devices SET last_seen_at = now() - interval '20 minutes' WHERE account_id = (SELECT id FROM app.accounts WHERE login = $1)", [LOGIN]);
  await open(page, "/accounts/connections");
  await expect(card()).toContainText("Offline");
  await expect(card()).toContainText("Stale data");
  await shot("offline");
});

test("after the outage one synchronization brings the missed trade once, and Journal and calendar follow", async () => {
  // The server remembers the early message of the first test for up to 50 seconds without asking the database, whose clock was moved here.
  await expect.poll(async () => {
    const back = await send({ account: figures("50394.00", "50409.00"), deals: [...trade(71001, "303.00"), ...trade(71002, "103.00")] });
    return [back.status(), (await back.json()).nextIn === 1800];
  }, { timeout: 70_000, intervals: [5_000] }).toEqual([200, true]);
  expect(await count("SELECT count(*) AS n FROM app.trade_deals d JOIN app.accounts a ON a.id = d.account_id WHERE a.login = $1", [LOGIN])).toBe(4);
  await open(page, "/accounts/connections");
  await expect(card()).toContainText("Connected");
  await expect(card()).not.toContainText("Stale data");
  await open(page, "/journal");
  await page.getByLabel("Date range", { exact: true }).selectOption("all");
  await page.getByLabel("Journal environment").selectOption("demo");
  // 303 − 6 + 103 − 6
  await expect(page.getByRole("group", { name: /^Realized net P&L: / }).first().locator(".metric-val")).toHaveText("+$394.00");
});

test("an open page shows the next synchronization by itself", async () => {
  await synchronizedAgo(29.9);
  await page.goto("/journal");
  await page.getByLabel("Date range", { exact: true }).selectOption("all");
  await page.getByLabel("Journal environment").selectOption("demo");
  const net = page.getByRole("group", { name: /^Realized net P&L: / }).first().locator(".metric-val");
  await expect(net).toHaveText("+$394.00");
  await expect.poll(async () => (await send({ account: figures("50491.00", "50506.00"), deals: trade(71003, "103.00") })).status(), { timeout: 70_000, intervals: [2_000] }).toBe(200);
  await expect(net).toHaveText("+$491.00", { timeout: 120_000 });
});

test("Disconnect still works at once, and cleanup through the app leaves nothing", async () => {
  await open(page, "/accounts/connections");
  await card().getByRole("button", { name: "Disconnect" }).click();
  await card().getByRole("button", { name: "Confirm disconnect" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Disconnected." })).toBeVisible();
  expect((await beat()).status()).toBe(401);
  await open(page, "/accounts");
  await page.getByRole("button", { name: `Delete ${LABEL}` }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete account permanently?" });
  await confirm.getByLabel("Enter this text exactly to confirm").fill(`DELETE ${LABEL}`);
  await confirm.getByRole("button", { name: "Delete account" }).click();
  await expect(page.locator("#account-notice")).toContainText(`${LABEL} was deleted.`);
  await open(page, "/prop-firms");
  await page.getByRole("button", { name: `Delete ${FIRM}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete firm" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.reload();
  for (const table of ["trades", "trade_deals", "open_positions", "account_connections"]) expect(await count(`SELECT count(*) AS n FROM app.${table}`), table).toBe(0);
});
