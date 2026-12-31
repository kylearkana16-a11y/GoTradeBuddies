// Creates the account of one approved private tester, without a password and unconfirmed, and prints its user ID for TRADEAXIS_TESTER_IDS.
// No message is sent. Once the ID is in place the tester opens "Forgot password" in the app: the emailed link proves the address and lets them
// choose the password. Usage: npm run tester:create -- <address>. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Safe to repeat.
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";
import { loadLocalEnv } from "./local-env.mjs";
import { exitWithRedactedError } from "./redact.mjs";

// Any failure prints a masked message only, never the raw error (it could hold the service role key).
process.on("uncaughtException", exitWithRedactedError);
process.on("unhandledRejection", exitWithRedactedError);

loadLocalEnv();
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.");

const settings = await (await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })).json();
if (settings.disable_signup !== true || settings.external?.anonymous_users !== false) throw new Error("Public registration or anonymous sign-in is on. Close it first.");

let email = process.argv[2];
if (!email) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  email = await prompt.question("Tester's email address: ");
  prompt.close();
}
email = email.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That is not an email address.");

const { auth } = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: known, error } = await auth.admin.listUsers({ perPage: 1000 });
if (error) throw new Error(`Could not read the accounts (${error.code ?? error.status}).`);
let user = known.users.find((u) => u.email === email);
const existed = Boolean(user);
if (!user) {
  const created = await auth.admin.createUser({ email, email_confirm: false });
  if (created.error) throw new Error(`The account was not created (${created.error.code ?? created.error.status}).`);
  user = created.data.user;
}
console.log(`${existed ? "The account was already there" : "The account is created"}, ${user.email_confirmed_at ? "address proved" : "address not proved yet"}. User ID: ${user.id}`);
