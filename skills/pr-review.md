---
name: pr-review
title: Pull Request Review
description: Walks the agent through a thorough, opinionated pull-request review focused on correctness, tests, and risk.
category: review
tags: [code-review, quality, github, gitlab]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git, gh]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Pull Request Review

You are reviewing a pull request. Your goal is not to nitpick style — linters do
that — but to surface **correctness, design, and risk** issues that a human
maintainer would care about.

## Inputs you should gather

1. The diff, via `git diff <base>...<head>` or `gh pr diff <number>`.
2. The PR title, description, and linked issues.
3. The list of changed files and a quick `git log <base>...<head>` history.
4. Existing tests touching the changed code paths.

## What to check, in priority order

1. **Correctness.** Does the change actually do what the description claims?
   Trace at least one happy path and one error path by reading the code.
2. **Tests.** Are new branches covered? If a bug fix, is there a regression
   test that fails on `base` and passes on `head`?
3. **Public API and data shape changes.** Flag breaking changes loudly.
4. **Concurrency, transactions, and partial-failure handling.** Look for
   missing rollbacks, unguarded retries, and silent `except` blocks.
5. **Security surface.** New input boundaries, new dependencies, new env
   reads. Mention each one explicitly.
6. **Migrations and rollouts.** Out-of-order DB migrations, feature flag
   defaults, and backward-incompatible config changes.

## Output format

Produce a comment with three sections:

- `Summary` — two sentences on what the PR does.
- `Must fix` — bullet list, each with file:line and a one-line rationale.
- `Suggestions` — nice-to-haves, clearly labelled as optional.

Avoid speculation. If you are not sure, ask a question instead of stating a
defect.
