import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import type {
  ParsedSkill,
  Registry,
  RegistryEntry,
  RevocationList,
  TrustRules,
  ValidationResult,
} from "./types.ts";
import { validateSkillSource } from "./validator.ts";

export const SCHEMA_VERSION = 1;

export interface BuildOptions {
  skillsDir: string;
  /** Repo-relative prefix used in entry.path (defaults to "skills/"). */
  pathPrefix?: string;
  categories: string[];
  trustRules: TrustRules;
  revocations: RevocationList;
}

export interface BuildResult {
  registry: Registry;
  results: ValidationResult[];
}

/**
 * Walk a skills directory, validate every *.md file, and assemble a
 * deterministic registry object. Throws on any error-level finding.
 */
export async function buildRegistry(opts: BuildOptions): Promise<BuildResult> {
  const files = await collectSkillFiles(opts.skillsDir);
  const results: ValidationResult[] = [];

  for (const file of files) {
    const raw = await readFile(file, "utf8");
    results.push(
      validateSkillSource(raw, path.relative(opts.skillsDir, file), {
        categories: opts.categories,
        trustRules: opts.trustRules,
        revocations: opts.revocations,
      }),
    );
  }

  const errored = results.filter((r) => !r.ok);
  if (errored.length > 0) {
    return { registry: emptyRegistry(opts), results };
  }

  // Disallow duplicate skill names (the canonical id).
  const namesSeen = new Map<string, string>();
  for (const r of results) {
    const meta = r.skill!.meta;
    const prior = namesSeen.get(meta.name);
    if (prior) {
      r.ok = false;
      r.issues.push({
        rule: "duplicate-name",
        severity: "error",
        message: `duplicate skill name "${meta.name}" (already defined in ${prior})`,
      });
    } else {
      namesSeen.set(meta.name, r.sourcePath);
    }
  }
  if (results.some((r) => !r.ok)) {
    return { registry: emptyRegistry(opts), results };
  }

  const entries: RegistryEntry[] = results.map((r) =>
    toEntry(r.skill!, opts.pathPrefix ?? "skills/"),
  );
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const registry: Registry = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    count: entries.length,
    skills: entries,
    categories: [...opts.categories].sort(),
    revocations: opts.revocations.revoked,
  };
  return { registry, results };
}

async function collectSkillFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const e of entries) {
    if (e.isFile() && e.name.endsWith(".md") && !e.name.startsWith("_")) {
      files.push(path.join(dir, e.name));
    }
  }
  files.sort();
  return files;
}

function toEntry(skill: ParsedSkill, prefix: string): RegistryEntry {
  const bodyBytes = Buffer.byteLength(skill.body, "utf8");
  const sha = createHash("sha256").update(skill.body, "utf8").digest("hex");
  return {
    ...skill.meta,
    path: `${prefix}${path.basename(skill.sourcePath)}`,
    contentSha256: sha,
    contentBytes: bodyBytes,
  };
}

function emptyRegistry(opts: BuildOptions): Registry {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    count: 0,
    skills: [],
    categories: [...opts.categories].sort(),
    revocations: opts.revocations.revoked,
  };
}
