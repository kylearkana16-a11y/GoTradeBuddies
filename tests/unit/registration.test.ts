import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { readRegistration, splitName } from "@/lib/registration";

/* P2L-AUTH-R: the registration form as the server checks it, and the rebranding. */

const FORM = { fullName: "Ana Maria Cruz", email: " Ana@Example.com ", password: "violet harbor 12 lamp", repeated: "violet harbor 12 lamp", terms: "on", privacy: "on", processing: "on" };
const read = (change: Record<string, string | undefined> = {}) => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...FORM, ...change })) if (value !== undefined) form.set(name, value);
  return readRegistration(form);
};

describe("registration form", () => {
  test("a complete form is accepted, with the optional answer kept apart", () => {
    expect(read()).toEqual({ value: { firstName: "Ana Maria", lastName: "Cruz", email: "ana@example.com", password: FORM.password, consents: { terms: true, privacy: true, processing: true, marketing: false } } });
    expect(read({ marketing: "on" })).toMatchObject({ value: { consents: { marketing: true } } });
  });
  test("every field is required, and the passwords must match", () => {
    for (const [change, reason] of [
      [{ fullName: "  " }, /full name/], [{ fullName: undefined }, /full name/], [{ email: "a@b" }, /complete email/], [{ email: undefined }, /complete email/],
      [{ password: "short", repeated: "short" }, /at least 12/], [{ password: undefined }, /at least 12/], [{ repeated: "something else 1" }, /do not match/], [{ repeated: undefined }, /do not match/],
    ] as const) expect(read(change), JSON.stringify(change)).toMatchObject({ error: expect.stringMatching(reason) });
  });
  test("each required document must be accepted; only a ticked box counts", () => {
    for (const document of ["terms", "privacy", "processing"]) for (const value of [undefined, "", "true", "off"]) {
      expect(read({ [document]: value }), `${document} ${value}`).toMatchObject({ error: expect.stringMatching(/must be accepted/) });
    }
  });
  test("a name is split at its last word and cleaned", () => {
    expect(splitName("Madonna")).toEqual({ firstName: "Madonna", lastName: "" });
    expect(splitName("  Ana\u202e  de la\nCruz ")).toEqual({ firstName: "Ana de la", lastName: "Cruz" });
    const long = splitName(`${"a".repeat(80)} ${"b".repeat(80)}`);
    expect([long.firstName.length, long.lastName.length <= 60]).toEqual([60, true]);
  });
});

describe("branding", () => {
  test("no page shows the old name, except for the Windows connector that still carries it", () => {
    // Read by the connector, whose own rebranding is a later phase: docs/design/brand.md, "Names that stay".
    const connector = /^src\/(app\/api\/connector\/|server\/connector-gate|server\/dal\/(captures|connector)|lib\/connector\/protocol|generated\/)/;
    const files = readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => `src/${f.replaceAll("\\", "/")}`).filter((f) => /\.tsx?$/.test(f) && !connector.test(f));
    expect(files.length).toBeGreaterThan(200);
    for (const file of files) {
      const shown = readFileSync(file, "utf8").split("\n").filter((l) => !/^\s*(\*|\/\*|\/\/|\{\/\*)/.test(l)).join("\n");
      expect(shown.match(/.*TradeAxis(?! ?Connector| ?Capture).*/)?.[0], file).toBeUndefined();
    }
  });
  test("the tab icon, the touch icon and the prepared images are there", () => {
    for (const file of ["src/app/icon.png", "src/app/apple-icon.png", ...["icon-light", "icon-dark", "wordmark", "logo-light", "logo-dark", "auth-artwork", "taki-poster"].map((n) => `src/assets/brand/${n}.webp`)]) expect(existsSync(file), file).toBe(true);
    expect(existsSync("src/app/icon.svg")).toBe(false);
  });
});
