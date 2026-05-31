#!/usr/bin/env bun
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildRegistry } from "./registry.ts";
import { loadCategories, loadRevocations, loadTrustRules } from "./trust.ts";
import { readPrivateKeyFromEnv, signPayload } from "./signing.ts";

const ROOT = path.resolve(import.meta.dir, "..");
const SKILLS_DIR = path.join(ROOT, "skills");
const OUT_FILE = path.join(ROOT, "dist", "registry.json");
const SIG_FILE = OUT_FILE + ".sig";

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const DIM = "\x1b[2m";

async function main(): Promise<void> {
  const validateOnly = process.argv.includes("--validate-only");

  const [categories, trustRules, revocations] = await Promise.all([
    loadCategories(),
    loadTrustRules(),
    loadRevocations(),
  ]);

  const { registry, results } = await buildRegistry({
    skillsDir: SKILLS_DIR,
    categories,
    trustRules,
    revocations,
  });

  let errorCount = 0;
  let warningCount = 0;
  for (const r of results) {
    const errors = r.issues.filter((i) => i.severity === "error");
    const warnings = r.issues.filter((i) => i.severity === "warning");
    errorCount += errors.length;
    warningCount += warnings.length;

    if (errors.length === 0 && warnings.length === 0) {
      console.log(`${GREEN}ok${RESET}   ${r.sourcePath}`);
      continue;
    }
    for (const e of errors) {
      const loc = e.line ? `${DIM}:${e.line}${RESET}` : "";
      console.log(`${RED}err${RESET}  ${r.sourcePath}${loc} ${DIM}[${e.rule}]${RESET} ${e.message}`);
    }
    for (const w of warnings) {
      const loc = w.line ? `${DIM}:${w.line}${RESET}` : "";
      console.log(`${YELLOW}warn${RESET} ${r.sourcePath}${loc} ${DIM}[${w.rule}]${RESET} ${w.message}`);
    }
  }

  console.log(
    `\nScanned ${results.length} skills — ${errorCount} error(s), ${warningCount} warning(s)`,
  );

  if (errorCount > 0) {
    console.error(`${RED}registry build failed${RESET}`);
    process.exit(1);
  }

  if (validateOnly) {
    console.log(`${GREEN}validation passed${RESET} (no registry written)`);
    return;
  }

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  const json = JSON.stringify(registry, null, 2) + "\n";
  await writeFile(OUT_FILE, json, "utf8");
  console.log(`${GREEN}wrote${RESET} ${path.relative(ROOT, OUT_FILE)} (${registry.count} skills)`);

  // Auto-sign when a signing key is available in the environment. This makes
  // CI a one-liner (`bun run build`) and is a no-op for local dev runs.
  const privPem = readPrivateKeyFromEnv();
  if (privPem) {
    const envelope = signPayload(Buffer.from(json, "utf8"), privPem);
    await writeFile(SIG_FILE, JSON.stringify(envelope, null, 2) + "\n", "utf8");
    console.log(
      `${GREEN}signed${RESET} ${path.relative(ROOT, SIG_FILE)} (keyId=${envelope.keyId})`,
    );
  } else {
    console.log(
      `${DIM}note${RESET}  REGISTRY_SIGNING_KEY not set — skipping signature ` +
        `(run \`bun run sign\` separately, or set the env var to auto-sign).`,
    );
  }
}

main().catch((err) => {
  console.error(`${RED}fatal:${RESET}`, err instanceof Error ? err.stack ?? err.message : err);
  process.exit(2);
});
