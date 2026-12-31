// Operator tool for signed connector releases. Runbook: docs/backend/connector-distribution.md
//   node scripts/release/connector.mjs keygen --channel local --id local-2026a --key <outside the repository>.pem
//   node scripts/release/connector.mjs sign   --channel local --key <pem> --id local-2026a [--days 90] [--critical] [--minimum 1.5.0] [--revoked 1.5.1,1.5.2] [--url https://…]
//   node scripts/release/connector.mjs verify
// A key with a passphrase: set TRADEAXIS_RELEASE_PASSPHRASE for the one command. Nothing is uploaded or published.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildStatement, envelope, newKey, publicHex, readKey, sha256, verifyEnvelope } from "./statement.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const folder = join(root, "public", "connector");
const KEYS = join(root, "connector-desktop", "tradeaxis_connector", "release_keys.json");
const NOTES = join(root, "connector-desktop", "release-notes.json");
const RELEASE = join(folder, "release.json");
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const passphrase = process.env.TRADEAXIS_RELEASE_PASSPHRASE || undefined;

const { positionals: [command], values: o } = parseArgs({
  allowPositionals: true,
  options: {
    channel: { type: "string", default: "local" }, id: { type: "string" }, key: { type: "string" }, days: { type: "string", default: "90" }, url: { type: "string" },
    critical: { type: "boolean", default: false }, minimum: { type: "string" }, revoked: { type: "string" },
  },
});

function keyPath() {
  if (!o.key || !o.id) throw new Error("Name the key file (--key) and its id (--id).");
  const inside = relative(root, resolve(o.key));
  if (!inside.startsWith("..") && !isAbsolute(inside)) throw new Error("A private key is never kept inside the repository.");
  return resolve(o.key);
}

if (command === "keygen") {
  const path = keyPath();
  const listed = json(KEYS);
  if (listed.keys.some((k) => k.id === o.id)) throw new Error("This key id is already used.");
  const pem = newKey(passphrase);
  writeFileSync(path, pem, { flag: "wx", mode: 0o600 });
  if (process.platform === "win32") execFileSync("icacls", [path, "/inheritance:r", "/grant:r", `${process.env.USERNAME}:F`], { stdio: "ignore" });
  listed.keys.push({ id: o.id, channel: o.channel, public: publicHex(readKey(pem, passphrase)) });
  writeFileSync(KEYS, `${JSON.stringify(listed, null, 2)}\n`);
  console.log(`Private key: ${path} (only your Windows user can read it). Make a second copy offline. Public key added to release_keys.json.`);
} else if (command === "sign") {
  const key = readKey(readFileSync(keyPath(), "utf8"), passphrase);
  const known = json(KEYS).keys;
  if (!known.some((k) => k.id === o.id && k.channel === o.channel && k.public === publicHex(key))) throw new Error("release_keys.json does not trust this key for this channel.");
  const installer = readFileSync(join(folder, "GoTradeBuddiesConnectorSetup.exe"));
  const build = json(join(folder, "GoTradeBuddiesConnectorSetup.json"));
  if (build.sha256 !== sha256(installer)) throw new Error("GoTradeBuddiesConnectorSetup.json describes another file. Build again.");
  if (build.channel !== o.channel) throw new Error(`This installer was built for the ${build.channel} channel.`);
  if (o.channel === "production" && !build.authenticode) throw new Error("A production release needs an Authenticode-signed installer.");
  const before = existsSync(RELEASE) ? verifyEnvelope(json(RELEASE), known) : null;
  const same = before?.channel === o.channel ? before : null;
  const older = (a, b) => a.split(".").map(Number).reduce((r, n, i) => r || n - b.split(".").map(Number)[i], 0) < 0;
  if (same && older(build.version, same.release.version)) throw new Error(`${same.release.version} was already released. Publish a repaired build under a higher version instead.`);
  const statement = buildStatement({
    channel: o.channel, version: build.version, installer, installedBytes: build.installedBytes, authenticode: build.authenticode, commit: build.commit,
    sequence: (same?.sequence ?? 0) + 1, url: o.url ?? "/api/connector/v1/installer", notes: json(NOTES)[build.version] ?? [], now: Math.floor(Date.now() / 1000),
    days: Number(o.days), critical: o.critical, minimumVersion: o.minimum ?? same?.minimumVersion, revoked: o.revoked?.split(",") ?? same?.revoked,
  });
  const signed = envelope(statement, [{ id: o.id, key }]);
  if (!verifyEnvelope(signed, known)) throw new Error("The new signature does not verify.");
  writeFileSync(RELEASE, JSON.stringify(signed));
  const value = JSON.parse(statement);
  console.log(`Signed ${value.release.version} (${o.channel}, sequence ${value.sequence}), valid until ${new Date(value.expiresAt * 1000).toISOString().slice(0, 10)}, sha256 ${value.release.installer.sha256}`);
} else if (command === "verify") {
  const value = verifyEnvelope(json(RELEASE), json(KEYS).keys);
  if (!value) throw new Error("The signature does not verify.");
  if (value.expiresAt * 1000 < Date.now()) throw new Error("The statement has expired. Sign again.");
  if (value.release.installer.sha256 !== sha256(readFileSync(join(folder, "GoTradeBuddiesConnectorSetup.exe")))) throw new Error("The installer is not the signed one.");
  console.log(`Valid: ${value.release.version}, ${value.channel}, sequence ${value.sequence}, until ${new Date(value.expiresAt * 1000).toISOString().slice(0, 10)}`);
} else throw new Error("Use keygen, sign or verify.");
