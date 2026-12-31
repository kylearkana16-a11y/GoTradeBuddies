import { defineConfig } from "@playwright/test";

/**
 * Sign-in tests against a personal build and a disposable local Supabase stack with its own mail catcher. They change passwords and use
 * up emailed links, so they refuse any other server. CI prepares both (.github/workflows/ci.yml, job `auth`).
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (new URL(url || "http://missing").hostname !== "127.0.0.1") throw new Error("Sign-in tests run against a local Supabase stack only.");

/** The approved tester of tests/auth/workspace-zzzzzzzzzz-testers.spec.ts, which creates and removes the account. */
const TRADEAXIS_TESTER_IDS = "7e57e700-0000-4000-8000-000000000001";

export default defineConfig({
  testDir: "tests/auth",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: "http://localhost:3000", channel: "chrome", viewport: { width: 1440, height: 900 }, screenshot: "only-on-failure" },
  webServer: [
    // The adaptive synchronization, whose specs send messages seconds apart. Only a local stack may switch the schedule off.
    { command: "npm run start -- -p 3000", url: "http://localhost:3000/login", reuseExistingServer: false, env: { TRADEAXIS_SYNC_SECONDS: "0", TRADEAXIS_TESTER_IDS } },
    // P2L-PRIVATE-TESTING-R: the same build and database as every real account meets them, every 30 minutes (workspace-zzzzzzzzz-scheduled-sync).
    { command: "npm run start -- -p 3002", url: "http://localhost:3002/login", reuseExistingServer: false, env: { TRADEAXIS_SYNC_SECONDS: "", TRADEAXIS_TESTER_IDS, APP_URL: "http://localhost:3002" } },
  ],
});
