import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test, vi } from "vitest";
import { buildStatement, envelope, newKey, publicHex, readKey, sha256 } from "../../scripts/release/statement.mjs";

vi.mock("server-only", () => ({}));
const key = readKey(newKey());
const other = readKey(newKey());
const trusted = [{ id: "test", channel: "local", public: publicHex(key) }];
vi.mock("../../connector-desktop/tradeaxis_connector/release_keys.json", () => ({ default: { get keys() { return trusted; } } }));
const { installerInfo, readStatement } = await import("@/server/installer");

const body = Buffer.from("synthetic installer");
const now = Math.floor(Date.now() / 1000);
const make = (over: object = {}) => buildStatement({
  channel: "local", sequence: 1, version: "2.0.0", installer: body, installedBytes: 10, url: "/api/connector/v1/installer", notes: ["A note"], now, ...over,
} as Parameters<typeof buildStatement>[0]);
const text = (statement: Buffer, signer = key, id = "test") => JSON.stringify(envelope(statement, [{ id, key: signer }]));

describe("the signed statement on the server", () => {
  test("only a genuine, current statement of the key's own channel is passed on", () => {
    expect(readStatement(text(make()))?.value.release.version).toBe("2.0.0");
    expect(readStatement(text(make(), other))).toBeNull();
    expect(readStatement(text(make(), key, "unknown"))).toBeNull();
    expect(readStatement(text(make({ now: now - 86_400 * 200 })))).toBeNull();
    expect(readStatement(text(make({ channel: "production", url: "https://downloads.example.com/a.exe" })))).toBeNull();
    const changed = JSON.parse(text(make()));
    changed.statement = Buffer.from(Buffer.from(changed.statement, "base64").toString().replace("2.0.0", "2.0.1")).toString("base64");
    expect(readStatement(JSON.stringify(changed))).toBeNull();
    for (const bad of ["", "{}", "[]", "null", "no json"]) expect(readStatement(bad)).toBeNull();
  });

  test("the page shows notes only for the file that was signed", async () => {
    const folder = mkdtempSync(join(tmpdir(), "tradeaxis-release-"));
    writeFileSync(join(folder, "GoTradeBuddiesConnectorSetup.exe"), body);
    writeFileSync(join(folder, "GoTradeBuddiesConnectorSetup.json"), JSON.stringify({ version: "2.0.0", bytes: body.length, sha256: sha256(body) }));
    const info = { version: "2.0.0", bytes: body.length, sha256: sha256(body) };
    expect(await installerInfo(folder)).toEqual(info);
    writeFileSync(join(folder, "release.json"), text(make()));
    expect(await installerInfo(folder)).toEqual({ ...info, release: { notes: ["A note"], authenticode: false, url: null } });
    writeFileSync(join(folder, "release.json"), text(make({ installer: Buffer.from("another file") })));
    expect(await installerInfo(folder)).toEqual(info);
    writeFileSync(join(folder, "release.json"), text(make(), other));
    expect(await installerInfo(folder)).toEqual(info);
  });

  test("the signing tool refuses unsafe releases", () => {
    expect(() => make({ channel: "production" })).toThrow(/https/);
    expect(() => make({ days: 400 })).toThrow();
    expect(() => make({ version: "2.0" })).toThrow();
    expect(() => make({ sequence: 0 })).toThrow();
  });
});
