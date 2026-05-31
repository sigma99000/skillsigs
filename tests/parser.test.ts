import { describe, expect, test } from "bun:test";
import { parseSkill, FrontmatterError } from "../src/parser.ts";

const GOOD = `---
name: sample-skill
title: Sample Skill
description: A small skill used for parser tests.
category: review
tags: [sample, parser]
trust: community
version: 1.0.0
license: MIT
requiredTools: [git]
minOpenclaudeVersion: 0.4.0
author: tester
created: 2026-01-15
---

# Body

Hello, this is the body.
`;

describe("parseSkill", () => {
  test("parses a well-formed skill file", () => {
    const skill = parseSkill(GOOD, "skills/sample.md");
    expect(skill.meta.name).toBe("sample-skill");
    expect(skill.meta.tags).toEqual(["sample", "parser"]);
    expect(skill.meta.trust).toBe("community");
    expect(skill.body.trim().startsWith("# Body")).toBe(true);
  });

  test("rejects files without frontmatter", () => {
    expect(() => parseSkill("# just a heading\n", "skills/x.md")).toThrow(
      FrontmatterError,
    );
  });

  test("rejects invalid YAML", () => {
    const bad = `---\nname: [unterminated\n---\n\nbody\n`;
    expect(() => parseSkill(bad, "skills/x.md")).toThrow(FrontmatterError);
  });

  test("rejects missing required keys", () => {
    const partial = `---\nname: x\n---\n\nbody\n`;
    expect(() => parseSkill(partial, "skills/x.md")).toThrow(
      /missing required frontmatter keys/,
    );
  });

  test("rejects unknown trust tier", () => {
    const bad = GOOD.replace("trust: community", "trust: god-mode");
    expect(() => parseSkill(bad, "skills/x.md")).toThrow(/"trust" must be one of/);
  });

  test("rejects non-string-array tags", () => {
    const bad = GOOD.replace("tags: [sample, parser]", "tags: not-a-list");
    expect(() => parseSkill(bad, "skills/x.md")).toThrow(/"tags" must be an array/);
  });
});
