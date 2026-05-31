#!/usr/bin/env bun
/**
 * Generate a new Ed25519 keypair for signing the registry.
 *
 * Usage:
 *   bun run keygen [--out-dir <dir>] [--name <handle>]
 *
 * Writes:
 *   <dir>/<name>.public.pem     — commit this and add to trusted-keys.json
 *   <dir>/<name>.private.pem    — DO NOT commit; load into CI as
 *                                  REGISTRY_SIGNING_KEY (base64 form preferred).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateKeyPair } from "./signing.ts";

const ROOT = path.resolve(import.meta.dir, "..");

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

async function main(): Promise<void> {
  const outDir = path.resolve(arg("--out-dir", path.join(ROOT, "keys"))!);
  const name = arg("--name", "registry")!;

  await mkdir(outDir, { recursive: true });
  const kp = generateKeyPair();

  const pubPath = path.join(outDir, `${name}.public.pem`);
  const privPath = path.join(outDir, `${name}.private.pem`);
  await writeFile(pubPath, kp.publicKeyPem, "utf8");
  await writeFile(privPath, kp.privateKeyPem, { mode: 0o600, encoding: "utf8" });

  const b64 = Buffer.from(kp.privateKeyPem, "utf8").toString("base64");

  console.log("\nEd25519 keypair generated.");
  console.log(`  keyId       : ${kp.keyId}`);
  console.log(`  public  PEM : ${path.relative(ROOT, pubPath)}`);
  console.log(`  private PEM : ${path.relative(ROOT, privPath)}   (chmod 600, do NOT commit)`);
  console.log("");
  console.log("Next steps:");
  console.log("  1. Add the public key to keys/trusted-keys.json under \"keys\":");
  console.log("     { \"keyId\": \"" + kp.keyId + "\",");
  console.log("       \"publicKey\": <contents of " + path.basename(pubPath) + ">,");
  console.log("       \"algorithm\": \"Ed25519\",");
  console.log("       \"addedAt\": \"" + new Date().toISOString().slice(0, 10) + "\",");
  console.log("       \"addedBy\": \"<your-handle>\",");
  console.log("       \"revokedAt\": null }");
  console.log("");
  console.log("  2. Store the private key in CI as the REGISTRY_SIGNING_KEY secret.");
  console.log("     Use the base64 form (single line, safe for CI secret stores):");
  console.log("");
  console.log("     " + b64);
  console.log("");
}

main().catch((err) => {
  console.error("fatal:", err instanceof Error ? err.stack ?? err.message : err);
  process.exit(2);
});
