---
name: merge-conflict-resolution
title: Merge Conflict Resolution
description: Resolve merge and rebase conflicts safely by understanding both sides instead of accepting one blindly.
category: git
tags: [git, merge, rebase, conflicts]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Merge Conflict Resolution

A merge conflict is a question, not an inconvenience. Git is asking which
intent should win where two histories disagree. Answer the question.

## Read both sides before editing

For every conflicted hunk:

1. `git log --oneline -p <file>` on each side to see why the change was
   made. The commit messages usually tell you the intent.
2. Identify whether the conflict is **syntactic** (two edits in the same
   region) or **semantic** (two edits that compile fine together but combine
   into broken behaviour).
3. Decide: keep ours, keep theirs, combine both, or write something new.
   Combining is the most common correct answer.

## Tactics

- For lockfiles (`yarn.lock`, `package-lock.json`, `Cargo.lock`), do not
  hand-edit. Take one side, then re-run the package manager.
- For generated files (snapshots, schema dumps), take one side and
  regenerate.
- For import lists, combine and re-sort. Do not lose either side's import.
- For rename + edit conflicts, accept the rename, then re-apply the edit at
  the new path.

## After resolving each file

Run the tests covering the affected code **before** moving on. The
conflicted file may now compile but be semantically wrong. The test suite is
your only honest signal.

## Before pushing

- `git diff <base>...HEAD` to read the full combined change.
- Run the full local check (lint, type check, tests).
- Write a one-line note in the merge commit (or rebase final commit) about
  any non-obvious resolution.

If you reach for `-X ours` or `-X theirs`, stop. That flag silently picks a
side for the entire merge and is almost always the wrong tool.
