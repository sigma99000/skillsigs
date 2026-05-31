---
name: writing-tests
title: Writing Effective Tests
description: Write tests that catch real regressions, run fast, and survive refactors — without coupling to implementation details.
category: testing
tags: [testing, unit-tests, integration, tdd]
trust: official
version: 1.0.0
license: MIT
requiredTools: [bun, pytest, vitest]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Writing Effective Tests

A test is valuable when it would have caught a real bug that shipped, and
worthless when it only verifies that the code is what it is. Aim for the
first kind.

## Choose the right scope

- **Unit** — pure logic, branches, edge values. Fast and many.
- **Integration** — real dependency wiring (DB, queue, HTTP). Fewer, slower.
- **End-to-end** — user-visible flow only. Rare and load-bearing.

When in doubt, push the test up one level until the scenario you are
describing is something a real user could do.

## Anatomy of a good test

1. **Arrange** explicit, minimal inputs. No shared mutable fixtures.
2. **Act** once. Multiple acts mean multiple tests.
3. **Assert** the user-visible outcome, not the call sequence of internals.
4. **Name** it after the behaviour: `rejects_negative_quantity`, not
   `test_order_2`.

## Things to avoid

- Mocking the thing under test. If you do, you are testing the mock.
- Snapshot tests that nobody reads when they break.
- "Test" methods that just call the production code and have no assertion.
- Sleeps. If you need a sleep, you need a synchronization primitive.

## Test data

Prefer **builders with defaults**: `make_user(role="admin")` is far easier to
read than a 12-field literal. Each test should override only the fields that
matter for its assertion.

## When tests catch a bug

Keep the test. Even after the fix lands, it is now your regression net. Never
delete a test that has ever failed on a real defect.
