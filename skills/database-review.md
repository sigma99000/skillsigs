---
name: database-review
title: Database Schema and Query Review
description: Review schema changes, queries, and migrations for correctness, performance, and operational safety.
category: database
tags: [database, sql, migrations, performance]
trust: official
version: 1.0.0
license: MIT
requiredTools: [psql, mysql, sqlite3]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Database Review

Database changes are the highest-risk things you can ship: they are stateful,
hard to roll back, and they touch every query that follows. Review them with
that asymmetry in mind.

## Schema changes

For every DDL statement ask:

- **Lock posture.** Does this statement take an exclusive lock on a hot
  table? On Postgres, `ALTER TABLE ... ADD COLUMN NOT NULL DEFAULT` is a
  classic foot-gun. Prefer `ADD COLUMN`, backfill, then `SET NOT NULL`.
- **Reversibility.** Can the migration be rolled back without data loss in
  the next 24 hours? If not, it must ship behind a feature flag.
- **Index strategy.** New indexes on large tables must be created
  concurrently. Confirm the new index is actually used by the queries that
  prompted it (`EXPLAIN`).
- **Constraint additions.** Existing rows must be validated before the
  constraint becomes enforced. Stage it.

## Query review

Look at every new or changed query and confirm:

- It uses an existing index for its filter and join columns.
- It does not select unbounded result sets (no missing `LIMIT`).
- It is parameterised. Concatenated SQL is a bug, not a style preference.
- N+1 patterns are batched. One round-trip per request is the target.

## Migration choreography

- Online migration order: add → backfill → switch reads → switch writes →
  drop old.
- Never run a destructive migration in the same deploy as the code that
  stops reading the old column. Split them.

## What to write in the PR

A short note in the PR description: lock duration estimate, row count, and
the manual verification step you ran on a staging snapshot.
