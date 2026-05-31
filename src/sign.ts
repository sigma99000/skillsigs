#!/usr/bin/env bun
/**
 * Sign dist/registry.json. The private key comes from REGISTRY_SIGNING_KEY
 * (PEM or base64). Output is written to dist/registry.json.sig as a JSON
 * envelope. Exits 1 if no signing key is available.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readPrivateKeyFromEnv, signPayload } from "./signing.ts";

const ROOT = path.resolve(import.meta.dir, "..");
const REG_FILE = path.join(ROOT, "dist", "registry.json");
const SIG_FILE = REG_FILE + ".sig";

async function main(): Promise<void> {
  const privPem = readPrivateKeyFromEnv();
  if (!privPem) {
    console.error("REGISTRY_SIGNING_KEY is not set; cannot sign.");
    process.exit(1);
  }

  const bytes = await readFile(REG_FILE);
  const envelope = signPayload(bytes, privPem);
  await writeFile(SIG_FILE, JSON.stringify(envelope, null, 2) + "\n", "utf8");

  console.log(`signed ${path.relative(ROOT, REG_FILE)}`);
  console.log(`  keyId         : ${envelope.keyId}`);
  console.log(`  payloadSha256 : ${envelope.payloadSha256}`);
  console.log(`  sig file      : ${path.relative(ROOT, SIG_FILE)}`);
}

main().catch((err) => {
  console.error("fatal:", err instanceof Error ? err.stack ?? err.message : err);
  process.exit(2);
});
