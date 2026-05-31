import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign as nodeSign, verify as nodeVerify } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Detached Ed25519 signing for the registry.
 *
 * Why Ed25519:
 *   - Standard primitive (same one minisign and Sigstore use under the hood).
 *   - Available natively in Node/Bun crypto — no extra binary dependency.
 *   - 64-byte signatures, fast verification, no parameter choices to get wrong.
 *
 * Trust model:
 *   - Maintainers run `bun run keygen` once and add the resulting public key
 *     to `keys/trusted-keys.json` (committed). The private key never enters
 *     the repo — it lives in CI as the `REGISTRY_SIGNING_KEY` secret.
 *   - On each release, CI signs `dist/registry.json` and writes
 *     `dist/registry.json.sig` next to it.
 *   - Clients (the openclaude CLI, the website) verify the signature against
 *     the trusted-keys list before trusting any skill metadata.
 *   - To rotate, generate a new key, add it to trusted-keys (keep the old
 *     one too), switch CI to the new private key, and after a deprecation
 *     window mark the old key revoked.
 */

export const SIG_SCHEMA_VERSION = 1;
export const SIG_ALGORITHM = "Ed25519";

export interface SignatureEnvelope {
  schemaVersion: number;
  algorithm: "Ed25519";
  /** Short, stable id derived from SHA-256 of the SPKI DER public key. */
  keyId: string;
  /** ISO timestamp when the signature was produced. */
  signedAt: string;
  /** SHA-256 hex of the exact bytes that were signed. */
  payloadSha256: string;
  /** Base64 of the raw 64-byte Ed25519 signature. */
  signature: string;
}

export interface TrustedKey {
  keyId: string;
  /** PEM-encoded SubjectPublicKeyInfo (PKCS8 public). */
  publicKey: string;
  algorithm: "Ed25519";
  addedAt: string;
  addedBy: string;
  /** Null when active, ISO date when retired. Revoked keys never verify. */
  revokedAt: string | null;
}

export interface TrustedKeysFile {
  schemaVersion: number;
  keys: TrustedKey[];
}

export interface GeneratedKeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
  keyId: string;
}

/** Generate a fresh Ed25519 keypair. Returns PEM-encoded keys + key id. */
export function generateKeyPair(): GeneratedKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  return {
    publicKeyPem,
    privateKeyPem,
    keyId: computeKeyId(publicKeyPem),
  };
}

/**
 * Compute the key id from a PEM public key. Deterministic: SHA-256 of the
 * DER SubjectPublicKeyInfo, hex-encoded, truncated to 16 chars.
 */
export function computeKeyId(publicKeyPem: string): string {
  const key = createPublicKey(publicKeyPem);
  const der = key.export({ type: "spki", format: "der" });
  return createHash("sha256").update(der).digest("hex").slice(0, 16);
}

/** Produce a detached signature envelope for the given payload bytes. */
export function signPayload(
  payload: Uint8Array,
  privateKeyPem: string,
): SignatureEnvelope {
  const keyObj = createPrivateKey(privateKeyPem);
  if (keyObj.asymmetricKeyType !== "ed25519") {
    throw new Error(`expected Ed25519 private key, got ${keyObj.asymmetricKeyType}`);
  }
  // Node's sign() takes (algorithm, data, key). Ed25519 ignores the algo arg.
  const sigBuf = nodeSign(null, payload, keyObj);
  const publicPem = createPublicKey(keyObj).export({ type: "spki", format: "pem" }).toString();
  return {
    schemaVersion: SIG_SCHEMA_VERSION,
    algorithm: SIG_ALGORITHM,
    keyId: computeKeyId(publicPem),
    signedAt: new Date().toISOString(),
    payloadSha256: createHash("sha256").update(payload).digest("hex"),
    signature: sigBuf.toString("base64"),
  };
}

export interface VerifyResult {
  ok: boolean;
  /** Diagnostic on failure. */
  reason?: string;
  /** Which trusted key matched, if any. */
  matchedKey?: TrustedKey;
}

/**
 * Verify a detached signature against a list of trusted keys.
 * Failure reasons surface enough information to debug a key-rotation issue
 * without leaking anything sensitive.
 */
export function verifyPayload(
  payload: Uint8Array,
  envelope: SignatureEnvelope,
  trusted: TrustedKeysFile,
): VerifyResult {
  if (envelope.schemaVersion !== SIG_SCHEMA_VERSION) {
    return { ok: false, reason: `unsupported signature schemaVersion ${envelope.schemaVersion}` };
  }
  if (envelope.algorithm !== SIG_ALGORITHM) {
    return { ok: false, reason: `unsupported algorithm ${envelope.algorithm}` };
  }
  const expectedSha = createHash("sha256").update(payload).digest("hex");
  if (expectedSha !== envelope.payloadSha256) {
    return {
      ok: false,
      reason: `payload sha mismatch: envelope=${envelope.payloadSha256} actual=${expectedSha}`,
    };
  }

  const candidate = trusted.keys.find((k) => k.keyId === envelope.keyId);
  if (!candidate) {
    return { ok: false, reason: `keyId ${envelope.keyId} not in trusted-keys.json` };
  }
  if (candidate.revokedAt) {
    return { ok: false, reason: `key ${envelope.keyId} was revoked at ${candidate.revokedAt}` };
  }

  const sigBuf = Buffer.from(envelope.signature, "base64");
  if (sigBuf.length !== 64) {
    return { ok: false, reason: `signature has wrong length: ${sigBuf.length} (expected 64)` };
  }

  const pubKey = createPublicKey(candidate.publicKey);
  const ok = nodeVerify(null, payload, pubKey, sigBuf);
  if (!ok) {
    return { ok: false, reason: "signature did not verify against trusted key" };
  }
  return { ok: true, matchedKey: candidate };
}

/* ----------------------------- file helpers ---------------------------- */

export const KEYS_DIR_DEFAULT = path.resolve(import.meta.dir, "..", "keys");
export const TRUSTED_KEYS_FILE_DEFAULT = path.join(KEYS_DIR_DEFAULT, "trusted-keys.json");

export async function loadTrustedKeys(
  file = TRUSTED_KEYS_FILE_DEFAULT,
): Promise<TrustedKeysFile> {
  const raw = await readFile(file, "utf8");
  const parsed = JSON.parse(raw) as TrustedKeysFile;
  if (!parsed || !Array.isArray(parsed.keys)) {
    throw new Error(`trusted-keys.json malformed (missing "keys" array)`);
  }
  return parsed;
}

/**
 * Resolve the active signing private key from environment.
 * Accepts either a raw PEM or base64-encoded PEM (CI secrets often prefer
 * single-line base64 to avoid newline mangling).
 */
export function readPrivateKeyFromEnv(envVar = "REGISTRY_SIGNING_KEY"): string | null {
  const raw = process.env[envVar];
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("-----BEGIN")) {
    return trimmed;
  }
  // Treat as base64 envelope.
  try {
    const decoded = Buffer.from(trimmed, "base64").toString("utf8");
    if (decoded.startsWith("-----BEGIN")) return decoded;
  } catch {
    // fall through
  }
  throw new Error(`${envVar} does not contain a PEM private key (raw or base64)`);
}
