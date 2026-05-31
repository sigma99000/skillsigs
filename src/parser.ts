import { parse as parseYaml } from "yaml";
import type { ParsedSkill, SkillFrontmatter } from "./types.ts";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export class FrontmatterError extends Error {
  constructor(message: string, public sourcePath: string) {
    super(`[${sourcePath}] ${message}`);
  }
}

/**
 * Parse a skill markdown file. Throws FrontmatterError on shape problems.
 * Pure structural parsing only — security and policy checks live in
 * security.ts and validator.ts.
 */
export function parseSkill(raw: string, sourcePath: string): ParsedSkill {
  const match = FRONTMATTER_RE.exec(raw);
  if (!match) {
    throw new FrontmatterError(
      "missing YAML frontmatter block (file must start with --- ... ---)",
      sourcePath,
    );
  }

  const [, yamlText, bodyRaw] = match;
  let data: unknown;
  try {
    data = parseYaml(yamlText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new FrontmatterError(`invalid YAML frontmatter: ${msg}`, sourcePath);
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new FrontmatterError("frontmatter must be a YAML object", sourcePath);
  }

  const meta = coerceMeta(data as Record<string, unknown>, sourcePath);
  return {
    meta,
    body: bodyRaw.trimEnd() + "\n",
    sourcePath,
  };
}

function coerceMeta(
  data: Record<string, unknown>,
  sourcePath: string,
): SkillFrontmatter {
  const required: (keyof SkillFrontmatter)[] = [
    "name",
    "title",
    "description",
    "category",
    "tags",
    "trust",
    "version",
    "license",
    "requiredTools",
    "minOpenclaudeVersion",
    "author",
    "created",
  ];
  const missing = required.filter((k) => !(k in data));
  if (missing.length > 0) {
    throw new FrontmatterError(
      `missing required frontmatter keys: ${missing.join(", ")}`,
      sourcePath,
    );
  }

  const stringField = (key: keyof SkillFrontmatter): string => {
    const v = data[key];
    if (typeof v !== "string" || v.trim().length === 0) {
      throw new FrontmatterError(`"${key}" must be a non-empty string`, sourcePath);
    }
    return v;
  };
  const stringArrayField = (key: keyof SkillFrontmatter): string[] => {
    const v = data[key];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
      throw new FrontmatterError(`"${key}" must be an array of strings`, sourcePath);
    }
    return v as string[];
  };

  const trust = stringField("trust");
  if (!["official", "verified", "community", "experimental"].includes(trust)) {
    throw new FrontmatterError(
      `"trust" must be one of official|verified|community|experimental (got "${trust}")`,
      sourcePath,
    );
  }

  return {
    name: stringField("name"),
    title: stringField("title"),
    description: stringField("description"),
    category: stringField("category"),
    tags: stringArrayField("tags"),
    trust: trust as SkillFrontmatter["trust"],
    version: stringField("version"),
    license: stringField("license"),
    requiredTools: stringArrayField("requiredTools"),
    minOpenclaudeVersion: stringField("minOpenclaudeVersion"),
    author: stringField("author"),
    created: stringField("created"),
  };
}
