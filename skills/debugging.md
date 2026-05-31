---
name: debugging
title: Systematic Debugging
description: Reproduce, isolate, and fix bugs with a disciplined hypothesis-driven workflow instead of guessing.
category: debug
tags: [debugging, root-cause, investigation]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git, rg, fd]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Systematic Debugging

Debugging is a search problem. The goal is to shrink the space of possible
causes as quickly as possible. Guessing wastes turns.

## The loop

1. **State the symptom precisely.** "It's broken" is not a symptom.
   "POST /orders returns 500 when `quantity > 1000`" is.
2. **Make it reproducible.** Find the smallest command, request, or input
   that triggers the failure every single time. If you cannot reproduce, that
   is now the only problem to solve.
3. **Form one hypothesis at a time.** Phrase it so it can be falsified by a
   single observation.
4. **Design a cheap experiment.** Add one log line, set one breakpoint, diff
   one config. Do not change behaviour while testing.
5. **Compare expected vs observed.** Write both down before running. Update
   your mental model based on the gap.
6. **Repeat** until the cause is a single change you can point at.

## Anti-patterns to avoid

- Changing five things at once "just in case".
- Reading the stack trace and immediately editing the deepest frame. The
  cause is usually higher.
- Searching the codebase for keywords from the error message and stopping at
  the first match.
- Adding broad `try/except` blocks to make the symptom go away.

## When you find it

Write a regression test **before** the fix. The test must fail on the broken
build and pass after the patch. This is the only proof that you actually
understood the bug.
