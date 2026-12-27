import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";

/**
 * The signed release statement of TradeAxis Connector (P2K.9). Read by tradeaxis_connector/update.py and src/server/installer.ts.
 * ECDSA P-256 with SHA-256 over CONTEXT + the exact statement bytes.
 */
export const CONTEXT = "TradeAxis Connector release v1\n";
const DAY = 86_400;

export const publicHex = (key) => {
  const { x, y } = createPublicKey(key).export({ format: "jwk" });
  return Buffer.concat([Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]).toString("hex");
};

export const newKey = (passphrase) =>
  generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem", ...(passphrase && { cipher: "aes-256-cbc", passphrase }) });

export const readKey = (pem, passphrase) => createPrivateKey({ key: pem, ...(passphrase && { passphrase }) });

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function buildStatement({ channel, sequence, version, installer, installedBytes, url, notes, now, days = 90, critical = false, minimumVersion = "1.0.0", revoked = [], commit = null, authenticode = false }) {
  if (!["local", "production"].includes(channel)) throw new Error("The channel is local or production.");
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("The version is not x.y.z.");
  if (!Number.isInteger(sequence) || sequence < 1) throw new Error("The sequence is a whole number from 1.");
  if (days < 1 || days > 100) throw new Error("A statement is valid for 1 to 100 days.");
  if (channel === "production" && !/^https:\/\//.test(url)) throw new Error("A production release needs an https address.");
  return Buffer.from(JSON.stringify({
    type: "tradeaxis-connector-release", schema: 1, channel, sequence, issuedAt: now, expiresAt: now + days * DAY,
    release: {
      version, platform: "win-x64", windowsBuild: 17763, notes, critical, commit,
      installer: { url, bytes: installer.length, sha256: sha256(installer), installedBytes, authenticode },
    },
    minimumVersion, revoked,
  }));
}

export const envelope = (statement, keys) => ({
  statement: statement.toString("base64"),
  signatures: keys.map(({ id, key }) => ({ key: id, value: sign("sha256", Buffer.concat([Buffer.from(CONTEXT), statement]), { key, dsaEncoding: "ieee-p1363" }).toString("base64") })),
});

export function verifyEnvelope(value, publicKeys) {
  const statement = Buffer.from(value.statement, "base64");
  const good = value.signatures.some(({ key: id, value: signature }) => {
    const known = publicKeys.find((k) => k.id === id);
    if (!known) return false;
    const raw = Buffer.from(known.public, "hex");
    const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(0, 32).toString("base64url"), y: raw.subarray(32).toString("base64url") } });
    return verify("sha256", Buffer.concat([Buffer.from(CONTEXT), statement]), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64"));
  });
  return good ? JSON.parse(statement.toString("utf8")) : null;
}
