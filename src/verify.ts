#!/usr/bin/env bun
/**
 * Verify dist/registry.json against dist/registry.json.sig using
 * keys/trusted-keys.json. Exit 0 on success, 1 on any verification failure.
 *
 * This is the same path a client (the openclaude CLI or the website) should
 * follow before trusting registry contents.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadTrustedKeys, verifyPayload, type SignatureEnvelope } from "./signing.ts";

const ROOT = path.resolve(import.meta.dir, "..");
const REG_FILE = path.join(ROOT, "dist", "registry.json");
const SIG_FILE = REG_FILE + ".sig";

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";

async function main(): Promise<void> {
  const [payload, sigRaw, trusted] = await Promise.all([
    readFile(REG_FILE),
    readFile(SIG_FILE, "utf8"),
    loadTrustedKeys(),
  ]);

  let envelope: SignatureEnvelope;
  try {
    envelope = JSON.parse(sigRaw) as SignatureEnvelope;
  } catch (err) {
    console.error(`${RED}fail${RESET} signature file is not valid JSON: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }

  if (trusted.keys.length === 0) {
    console.error(`${RED}fail${RESET} keys/trusted-keys.json has no keys; nothing to verify against.`);
    console.error("       Run `bun run keygen` and add the public key to trusted-keys.json.");
    process.exit(1);
  }

  const result = verifyPayload(payload, envelope, trusted);
  if (!result.ok) {
    console.error(`${RED}fail${RESET} ${result.reason}`);
    process.exit(1);
  }

  console.log(`${GREEN}ok${RESET}   signature verifies`);
  console.log(`     keyId    : ${envelope.keyId}`);
  console.log(`     addedBy  : ${result.matchedKey?.addedBy}`);
  console.log(`     signedAt : ${envelope.signedAt}`);
  console.log(`     sha256   : ${envelope.payloadSha256}`);
}

main().catch((err) => {
  console.error(`${RED}fatal:${RESET}`, err instanceof Error ? err.stack ?? err.message : err);
  process.exit(2);
});
