import { isEmail, passwordError } from "@/lib/auth";
import { CONSENTS, type ConsentDocument, REQUIRED_CONSENTS } from "@/lib/consent";
import { cleanLine, NAME_MAX } from "@/lib/onboarding";

/** Documents answered on the registration form. MT5 synchronization and screenshots are asked where they are switched on. */
export const REGISTRATION_CONSENTS: ConsentDocument[] = [...REQUIRED_CONSENTS, "marketing"];

export interface Registration { firstName: string; lastName: string; email: string; password: string; consents: Partial<Record<ConsentDocument, boolean>> }

/** "Ana Maria Cruz" becomes "Ana Maria" and "Cruz". Both can be corrected in the welcome window. */
export function splitName(name: string): { firstName: string; lastName: string } {
  const words = cleanLine(name, 2 * NAME_MAX + 1).split(" ");
  const lastName = words.length > 1 ? words.pop()! : "";
  return { firstName: words.join(" ").slice(0, NAME_MAX).trim(), lastName: lastName.slice(0, NAME_MAX) };
}

/** Checks a registration form on the server, or says what to correct. The browser's own checks are a convenience only. */
export function readRegistration(form: FormData): { value: Registration } | { error: string } {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const name = splitName(text("fullName"));
  const email = text("email").trim().toLowerCase();
  const password = text("password");
  if (!name.firstName) return { error: "Enter your full name." };
  if (!isEmail(email)) return { error: "Enter a complete email address." };
  const problem = passwordError(password, text("repeated"), email);
  if (problem) return { error: problem };
  const consents = Object.fromEntries(REGISTRATION_CONSENTS.map((d) => [d, text(d) === "on"]));
  const missing = REQUIRED_CONSENTS.find((d) => !consents[d]);
  if (missing) return { error: `${CONSENTS[missing].title} must be accepted to create an account.` };
  return { value: { ...name, email, password, consents } };
}
