---
name: codeql-fixes
title: CodeQL Alert Remediation
description: Triage and remediate CodeQL alerts with real fixes, suppressing only when the alert is provably false.
category: codeql
tags: [codeql, sast, security, github-advanced-security]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git, gh, codeql]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# CodeQL Alert Remediation

CodeQL findings are signal. Treat each one as a real bug until you can prove
otherwise. Bulk-dismissing is how supply-chain incidents start.

## Triage workflow

For every open alert:

1. Read the **path** the query found: source → sink, with the intermediate
   sanitizers (or absence thereof) called out.
2. Reconstruct that path in the codebase yourself. Do not trust the alert
   summary alone — confirm the dataflow is reachable from a real entry
   point.
3. Decide one of three outcomes:
   - **Fix** — apply a real change (input validation, parameterised query,
     safe API).
   - **Suppress with rationale** — only if the path is unreachable or the
     sanitizer is missed by the model. Add a `// lgtm[query-id]` or
     `# codeql[query-id]` comment with a one-sentence explanation.
   - **Open issue** — if the fix is non-trivial and another team owns it.

## Common alert classes and the real fixes

- **SQL injection** → parameterised queries or a query builder. Never string
  concatenation with sanitisation.
- **Path traversal** → resolve the user input against an allowlist root and
  reject anything that escapes it.
- **SSRF** → block link-local, loopback, and metadata IP ranges _after_
  hostname resolution, not before.
- **Insecure deserialisation** → switch to a schema-validated decoder
  (`zod`, `pydantic`, `dataclasses-json`) instead of pickle/yaml unsafe
  loaders.
- **Hardcoded credentials** → move to secret manager, rotate the key, and
  add a detect-secrets pre-commit hook.

## Verification

- Re-run CodeQL locally with `codeql database analyze` to confirm the alert
  closes.
- Add a unit or integration test that exercises the sanitiser so the fix
  cannot regress silently.
