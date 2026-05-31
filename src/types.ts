/**
 * Core type definitions for the Gitlawb Skill Hub.
 *
 * A "skill" is a single markdown file (with YAML frontmatter) describing a
 * focused, reusable capability that the openclaude CLI can load on demand.
 * Skills are content only — they never ship executables, binaries, or hooks.
 */

export type TrustLevel = "official" | "verified" | "community" | "experimental";

export interface SkillFrontmatter {
  /** Stable kebab-case identifier (e.g. "pr-review"). */
  name: string;
  /** Human-readable title shown in the catalog. */
  title: string;
  /** One-line summary (max 240 chars). */
  description: string;
  /** Category bucket — must exist in data/categories.json. */
  category: string;
  /** Free-form tags. Lowercase, kebab-case, max 12. */
  tags: string[];
  /** Trust tier. Maintainers control which authors can claim each tier. */
  trust: TrustLevel;
  /** Semver string (x.y.z). */
  version: string;
  /** SPDX license id. */
  license: string;
  /** CLI/system tools the skill expects (e.g. ["git", "gh"]). */
  requiredTools: string[];
  /** Minimum openclaude CLI version (semver) needed to run. */
  minOpenclaudeVersion: string;
  /** Author handle / org (must match an entry in trust-rules.json for higher tiers). */
  author: string;
  /** ISO date the skill version was created. */
  created: string;
}

export interface ParsedSkill {
  /** Frontmatter metadata. */
  meta: SkillFrontmatter;
  /** Skill instructions (markdown body, frontmatter stripped). */
  body: string;
  /** Absolute or repo-relative source path for diagnostics. */
  sourcePath: string;
}

export interface SecurityFinding {
  /** Stable rule id, e.g. "hidden-unicode". */
  rule: string;
  /** Severity used for filtering in CI. */
  severity: "error" | "warning";
  /** Human readable explanation. */
  message: string;
  /** Optional snippet for diagnostics. */
  snippet?: string;
  /** 1-indexed line number in the source. */
  line?: number;
}

export interface ValidationIssue {
  rule: string;
  severity: "error" | "warning";
  message: string;
  line?: number;
}

export interface ValidationResult {
  sourcePath: string;
  ok: boolean;
  issues: ValidationIssue[];
  skill?: ParsedSkill;
}

export interface TrustRules {
  /** Account handles that maintain the registry. */
  maintainers: string[];
  /** Per-tier policy. */
  trustLevels: Record<
    TrustLevel,
    {
      requiresMaintainerApproval: boolean;
      allowedAuthors: string[] | "*";
      maxRequiredTools: number;
    }
  >;
  /** Tools that are always allowed. */
  allowedTools: string[];
  /** Tools that are explicitly banned (overrides trust tier). */
  bannedTools: string[];
}

export interface Revocation {
  name: string;
  /** Exact version revoked. Use "*" to revoke every published version. */
  version: string;
  reason: string;
  revokedAt: string;
}

export interface RevocationList {
  revoked: Revocation[];
}

export interface RegistryEntry extends SkillFrontmatter {
  /** Path of the markdown file within the repo (e.g. "skills/pr-review.md"). */
  path: string;
  /** SHA-256 of the body content, hex encoded. */
  contentSha256: string;
  /** Byte length of the body for sanity checks. */
  contentBytes: number;
}

export interface Registry {
  /** Spec version for clients to negotiate against. */
  schemaVersion: number;
  /** Build timestamp (ISO). */
  generatedAt: string;
  /** Total skills published. */
  count: number;
  /** Skill entries. */
  skills: RegistryEntry[];
  /** Categories available, mirrored from data/categories.json. */
  categories: string[];
  /** Currently published revocations. */
  revocations: Revocation[];
}
