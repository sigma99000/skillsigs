import type {
  ParsedSkill,
  RevocationList,
  TrustRules,
  ValidationIssue,
  ValidationResult,
} from "./types.ts";
import { parseSkill, FrontmatterError } from "./parser.ts";
import { scanForSecurityIssues } from "./security.ts";
import { isRevoked } from "./trust.ts";

const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.\-]+)?$/;
const KEBAB_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const TAG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Conservative SPDX-ish license id check (letters, digits, dot, dash, plus).
const LICENSE_RE = /^[A-Za-z0-9.+\-]+$/;

const MAX_DESCRIPTION_LEN = 240;
const MAX_TAGS = 12;
const MAX_BODY_BYTES = 64 * 1024; // 64 KB cap to keep skills focused.

export interface ValidateOptions {
  categories: string[];
  trustRules: TrustRules;
  revocations: RevocationList;
}

/**
 * Validate a single skill file. Combines:
 *   - Frontmatter parsing
 *   - Metadata policy checks (kebab-case, semver, categories, trust)
 *   - Maintainer-controlled trust rules
 *   - Security scanner findings
 *   - Revocation list lookup
 */
export function validateSkillSource(
  raw: string,
  sourcePath: string,
  opts: ValidateOptions,
): ValidationResult {
  const issues: ValidationIssue[] = [];

  let skill: ParsedSkill;
  try {
    skill = parseSkill(raw, sourcePath);
  } catch (err) {
    if (err instanceof FrontmatterError) {
      issues.push({ rule: "frontmatter", severity: "error", message: err.message });
    } else {
      issues.push({
        rule: "frontmatter",
        severity: "error",
        message: `parse failure: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
    return { sourcePath, ok: false, issues };
  }

  validateMetadata(skill, opts, issues);
  validateBody(skill, issues);
  validateSecurity(skill, issues);
  validateRevocation(skill, opts.revocations, issues);

  const ok = issues.every((i) => i.severity !== "error");
  return { sourcePath, ok, issues, skill: ok ? skill : skill };
}

function validateMetadata(
  skill: ParsedSkill,
  opts: ValidateOptions,
  issues: ValidationIssue[],
): void {
  const m = skill.meta;

  if (!KEBAB_RE.test(m.name)) {
    issues.push({ rule: "name-format", severity: "error", message: `"name" must be kebab-case (got "${m.name}")` });
  }
  if (m.title.length > 80) {
    issues.push({ rule: "title-length", severity: "error", message: `"title" must be <= 80 characters` });
  }
  if (m.description.length > MAX_DESCRIPTION_LEN) {
    issues.push({ rule: "description-length", severity: "error", message: `"description" must be <= ${MAX_DESCRIPTION_LEN} chars` });
  }
  if (!opts.categories.includes(m.category)) {
    issues.push({
      rule: "category-unknown",
      severity: "error",
      message: `category "${m.category}" not in allowed list (${opts.categories.join(", ")})`,
    });
  }
  if (m.tags.length === 0) {
    issues.push({ rule: "tags-empty", severity: "error", message: `"tags" must contain at least one tag` });
  }
  if (m.tags.length > MAX_TAGS) {
    issues.push({ rule: "tags-too-many", severity: "error", message: `at most ${MAX_TAGS} tags allowed` });
  }
  for (const tag of m.tags) {
    if (!TAG_RE.test(tag)) {
      issues.push({ rule: "tag-format", severity: "error", message: `tag "${tag}" must be lowercase kebab-case` });
    }
  }
  if (!SEMVER_RE.test(m.version)) {
    issues.push({ rule: "version-format", severity: "error", message: `"version" must be semver (got "${m.version}")` });
  }
  if (!SEMVER_RE.test(m.minOpenclaudeVersion)) {
    issues.push({ rule: "min-cli-version", severity: "error", message: `"minOpenclaudeVersion" must be semver` });
  }
  if (!LICENSE_RE.test(m.license)) {
    issues.push({ rule: "license-format", severity: "error", message: `"license" must look like an SPDX id` });
  }
  if (!ISO_DATE_RE.test(m.created)) {
    issues.push({ rule: "created-format", severity: "error", message: `"created" must be YYYY-MM-DD` });
  }

  validateTools(skill, opts.trustRules, issues);
  validateTrust(skill, opts.trustRules, issues);
}

function validateTools(
  skill: ParsedSkill,
  rules: TrustRules,
  issues: ValidationIssue[],
): void {
  const tier = rules.trustLevels[skill.meta.trust];
  if (!tier) {
    issues.push({
      rule: "trust-tier-unknown",
      severity: "error",
      message: `trust tier "${skill.meta.trust}" not configured in trust-rules.json`,
    });
    return;
  }
  if (skill.meta.requiredTools.length > tier.maxRequiredTools) {
    issues.push({
      rule: "tools-too-many",
      severity: "error",
      message: `trust tier "${skill.meta.trust}" allows at most ${tier.maxRequiredTools} required tools`,
    });
  }
  for (const tool of skill.meta.requiredTools) {
    if (rules.bannedTools.includes(tool)) {
      issues.push({ rule: "tool-banned", severity: "error", message: `tool "${tool}" is banned for all skills` });
    } else if (rules.allowedTools.length > 0 && !rules.allowedTools.includes(tool)) {
      issues.push({
        rule: "tool-not-allowed",
        severity: "error",
        message: `tool "${tool}" is not in the allowedTools list`,
      });
    }
  }
}

function validateTrust(
  skill: ParsedSkill,
  rules: TrustRules,
  issues: ValidationIssue[],
): void {
  const tier = rules.trustLevels[skill.meta.trust];
  if (!tier) return; // already reported above

  if (tier.allowedAuthors !== "*" && !tier.allowedAuthors.includes(skill.meta.author)) {
    issues.push({
      rule: "trust-author-not-allowed",
      severity: "error",
      message: `author "${skill.meta.author}" cannot claim trust tier "${skill.meta.trust}"`,
    });
  }
  if (tier.requiresMaintainerApproval && !rules.maintainers.includes(skill.meta.author)) {
    issues.push({
      rule: "trust-needs-maintainer",
      severity: "error",
      message: `trust tier "${skill.meta.trust}" requires a maintainer author (allowed: ${rules.maintainers.join(", ")})`,
    });
  }
}

function validateBody(skill: ParsedSkill, issues: ValidationIssue[]): void {
  const bytes = Buffer.byteLength(skill.body, "utf8");
  if (bytes > MAX_BODY_BYTES) {
    issues.push({
      rule: "body-too-large",
      severity: "error",
      message: `skill body is ${bytes} bytes; max is ${MAX_BODY_BYTES}`,
    });
  }
  if (skill.body.trim().length === 0) {
    issues.push({ rule: "body-empty", severity: "error", message: `skill body must not be empty` });
  }
  // Skills are MARKDOWN ONLY — no fenced code blocks asking the user to run
  // installers. We flag binary-ish hints.
  if (/^\s*```\s*(exe|binary|bin|dll|so)\s*$/im.test(skill.body)) {
    issues.push({
      rule: "executable-content",
      severity: "error",
      message: `skills may only contain markdown content; executable/binary blocks are not allowed`,
    });
  }
}

function validateSecurity(skill: ParsedSkill, issues: ValidationIssue[]): void {
  for (const f of scanForSecurityIssues(skill)) {
    issues.push({
      rule: `security/${f.rule}`,
      severity: f.severity,
      message: f.message,
      line: f.line,
    });
  }
}

function validateRevocation(
  skill: ParsedSkill,
  list: RevocationList,
  issues: ValidationIssue[],
): void {
  if (isRevoked(list, skill.meta.name, skill.meta.version)) {
    issues.push({
      rule: "revoked",
      severity: "error",
      message: `skill ${skill.meta.name}@${skill.meta.version} is on the revocations list`,
    });
  }
}
