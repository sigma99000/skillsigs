import { describe, expect, test } from "bun:test";
import {
  computeKeyId,
  generateKeyPair,
  signPayload,
  verifyPayload,
  type TrustedKeysFile,
} from "../src/signing.ts";

function makeTrusted(opts: { publicKeyPem: string; keyId: string; revokedAt?: string }): TrustedKeysFile {
  return {
    schemaVersion: 1,
    keys: [
      {
        keyId: opts.keyId,
        publicKey: opts.publicKeyPem,
        algorithm: "Ed25519",
        addedAt: "2026-01-01",
        addedBy: "tester",
        revokedAt: opts.revokedAt ?? null,
      },
    ],
  };
}

describe("signing", () => {
  test("generateKeyPair returns matching keyId for derived pubkey", () => {
    const kp = generateKeyPair();
    expect(kp.keyId).toBe(computeKeyId(kp.publicKeyPem));
    expect(kp.publicKeyPem).toContain("BEGIN PUBLIC KEY");
    expect(kp.privateKeyPem).toContain("BEGIN PRIVATE KEY");
  });

  test("sign + verify roundtrip succeeds", () => {
    const kp = generateKeyPair();
    const payload = Buffer.from("hello registry\n", "utf8");
    const env = signPayload(payload, kp.privateKeyPem);
    const trusted = makeTrusted({ publicKeyPem: kp.publicKeyPem, keyId: kp.keyId });
    const result = verifyPayload(payload, env, trusted);
    expect(result.ok).toBe(true);
    expect(result.matchedKey?.keyId).toBe(kp.keyId);
  });

  test("verify rejects tampered payload", () => {
    const kp = generateKeyPair();
    const payload = Buffer.from("hello registry\n", "utf8");
    const env = signPayload(payload, kp.privateKeyPem);
    const trusted = makeTrusted({ publicKeyPem: kp.publicKeyPem, keyId: kp.keyId });
    const tampered = Buffer.from("hello hacker\n", "utf8");
    const result = verifyPayload(tampered, env, trusted);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("payload sha mismatch");
  });

  test("verify rejects unknown key id", () => {
    const kp = generateKeyPair();
    const other = generateKeyPair();
    const payload = Buffer.from("hello\n", "utf8");
    const env = signPayload(payload, kp.privateKeyPem);
    // Trusted store only knows about `other`, not `kp`.
    const trusted = makeTrusted({ publicKeyPem: other.publicKeyPem, keyId: other.keyId });
    const result = verifyPayload(payload, env, trusted);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("not in trusted-keys.json");
  });

  test("verify rejects revoked key", () => {
    const kp = generateKeyPair();
    const payload = Buffer.from("hello\n", "utf8");
    const env = signPayload(payload, kp.privateKeyPem);
    const trusted = makeTrusted({
      publicKeyPem: kp.publicKeyPem,
      keyId: kp.keyId,
      revokedAt: "2026-01-15",
    });
    const result = verifyPayload(payload, env, trusted);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("revoked");
  });

  test("verify rejects mismatched signature bytes", () => {
    const kp = generateKeyPair();
    const payload = Buffer.from("hello\n", "utf8");
    const env = signPayload(payload, kp.privateKeyPem);
    // Flip one byte of the signature.
    const sigBuf = Buffer.from(env.signature, "base64");
    sigBuf[0] = sigBuf[0] ^ 0xff;
    const broken = { ...env, signature: sigBuf.toString("base64") };
    const trusted = makeTrusted({ publicKeyPem: kp.publicKeyPem, keyId: kp.keyId });
    const result = verifyPayload(payload, broken, trusted);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("did not verify");
  });

  test("verify rejects unsupported algorithm", () => {
    const kp = generateKeyPair();
    const payload = Buffer.from("hi\n", "utf8");
    const env = signPayload(payload, kp.privateKeyPem);
    const trusted = makeTrusted({ publicKeyPem: kp.publicKeyPem, keyId: kp.keyId });
    // @ts-expect-error -- forcing wrong algorithm for the test
    const result = verifyPayload(payload, { ...env, algorithm: "RSA" }, trusted);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("unsupported algorithm");
  });
});
