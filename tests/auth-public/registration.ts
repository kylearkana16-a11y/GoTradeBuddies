import type { Page } from "@playwright/test";

/** Every field of the registration form, with nothing left out. */
export async function fillRegistration(page: Page, email: string, password = "violet harbor 12 lamp", repeated = password) {
  await page.getByLabel("Full name").fill("Ana Maria Cruz");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(repeated);
  for (const label of [/Terms of Service/, /Privacy Policy/, /Trading Disclaimer/, /stores and processes/]) await page.getByLabel(label).check();
}
