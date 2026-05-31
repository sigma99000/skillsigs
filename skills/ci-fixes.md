---
name: ci-fixes
title: CI Failure Triage and Fix
description: Diagnose a failing CI job, isolate the root cause, and produce a minimal patch with a regression test.
category: ci
tags: [ci, debugging, github-actions, gitlab-ci]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git, gh, rg]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# CI Failure Triage

A CI run is red. Your job is to find the smallest change that turns it green
**without masking the real defect**.

## Step 1 — Reproduce locally

1. Fetch the failing job log (`gh run view --log-failed`).
2. Identify the exact command that exited non-zero.
3. Re-run that same command locally with the same env. Do not switch shells,
   Node versions, or Python versions silently — match what CI used.

## Step 2 — Classify the failure

Pick one:

- `flaky-test` — fails intermittently, often timing or ordering related.
- `real-regression` — a recent commit broke behaviour.
- `infra` — CI runner, cache, registry, or network issue.
- `env-drift` — dependency or lockfile changed beneath the test.

Each category has a different fix.

## Step 3 — Fix the right thing

- For `real-regression`, write a failing test that captures the regression
  **before** changing code. Then make it pass.
- For `flaky-test`, never just add a retry. Find the race (shared global,
  unawaited promise, leaky fixture) and remove it.
- For `infra`, document the workaround in the PR description and open a
  follow-up issue.
- For `env-drift`, pin the dependency and explain why in the lockfile commit.

## Step 4 — Verify

Re-run the same CI workflow on your branch. The fixed job must be green and
unrelated jobs must still pass. Include the run URL in your PR.
