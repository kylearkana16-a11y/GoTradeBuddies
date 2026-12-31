import "server-only";
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import trusted from "../../connector-desktop/tradeaxis_connector/release_keys.json";

/** The Windows installer this server really offers. Size and SHA-256 come from the file itself, the version from the build that made it. */
export interface InstallerInfo {
  version: string;
  bytes: number;
  sha256: string;
  /** P2K.9: from the signed release statement. Absent when the statement is missing, expired, wrongly signed or about another file. */
  release?: { notes: string[]; authenticode: boolean; url: string | null };
}

interface Statement {
  type: string; schema: number; channel: string; sequence: number; issuedAt: number; expiresAt: number;
  release: { version: string; notes: string[]; installer: { url: string; bytes: number; sha256: string; authenticode: boolean } };
}
interface Envelope { statement: string; signatures: { key: string; value: string }[] }
interface TrustedKey { id: string; channel: string; public: string }

/** Signed together with the statement (scripts/release/statement.mjs, tradeaxis_connector/update.py). */
const CONTEXT = Buffer.from("TradeAxis Connector release v1\n");
const FOLDER = join(/* turbopackIgnore: true */ process.cwd(), "public", "connector");
export const INSTALLER = "GoTradeBuddiesConnectorSetup.exe";

/** The statement, or null. TradeAxis passes on only what the release key signed; every connector checks it again by itself. */
export function readStatement(text: string, now = Date.now(), keys: TrustedKey[] = trusted.keys): { envelope: Envelope; value: Statement } | null {
  try {
    const envelope = JSON.parse(text) as Envelope;
    const statement = Buffer.from(envelope.statement, "base64");
    const signed = Buffer.concat([CONTEXT, statement]);
    const good = envelope.signatures.slice(0, 4).find(({ key: id, value }) => {
      const known = keys.find((k) => k.id === id);
      if (!known) return false;
      const raw = Buffer.from(known.public, "hex");
      const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(0, 32).toString("base64url"), y: raw.subarray(32).toString("base64url") } });
      return verify("sha256", signed, { key, dsaEncoding: "ieee-p1363" }, Buffer.from(value, "base64"));
    });
    if (!good) return null;
    const value = JSON.parse(statement.toString("utf8")) as Statement;
    const channel = keys.find((k) => k.id === good.key)!.channel;
    if (value.type !== "tradeaxis-connector-release" || value.schema !== 1 || value.channel !== channel || value.expiresAt * 1000 < now) return null;
    return { envelope: { statement: envelope.statement, signatures: envelope.signatures }, value };
  } catch {
    return null;
  }
}

/** The signed statement this server offers to connectors. */
export async function offeredStatement(folder = FOLDER) {
  const text = await readFile(join(folder, "release.json"), "utf8").catch(() => "");
  return text ? readStatement(text) : null;
}

let known: { key: string; info: InstallerInfo | null } | null = null;

/**
 * Null when the file is not on this server, or is not the file its build description (written by connector-desktop/build/build.ps1) names:
 * the page then shows no version at all rather than a wrong one. The hash is computed once per file.
 */
export async function installerInfo(folder = FOLDER): Promise<InstallerInfo | null> {
  try {
    const exe = join(folder, INSTALLER);
    const about = join(folder, "GoTradeBuddiesConnectorSetup.json");
    const [file, note, offered] = await Promise.all([stat(exe), stat(about), offeredStatement(folder)]);
    const key = [exe, file.size, file.mtimeMs, note.mtimeMs].join("|");
    if (known?.key !== key) {
      const build = JSON.parse(await readFile(about, "utf8")) as Partial<InstallerInfo>;
      const sha256 = createHash("sha256").update(await readFile(exe)).digest("hex");
      const valid = build.sha256 === sha256 && typeof build.version === "string" && /^\d+\.\d+\.\d+$/.test(build.version);
      known = { key, info: valid ? { version: build.version!, bytes: file.size, sha256 } : null };
    }
    const info = known.info;
    const release = offered?.value.release;
    if (!info || !release || release.installer.sha256 !== info.sha256 || release.version !== info.version) return info;
    return { ...info, release: { notes: release.notes, authenticode: release.installer.authenticode, url: release.installer.url.startsWith("https://") ? release.installer.url : null } };
  } catch {
    return null;
  }
}
