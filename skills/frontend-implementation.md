---
name: frontend-implementation
title: Frontend Feature Implementation
description: Implement a UI feature end-to-end with attention to states, accessibility, and component boundaries.
category: frontend
tags: [frontend, react, accessibility, ui]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git, node, yarn]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Frontend Implementation

Most frontend bugs are not rendering bugs — they are state bugs. Design the
states first, then the markup.

## Enumerate the states

Before writing JSX, list every state the feature can be in:

- `idle` — initial, nothing fetched.
- `loading` — request in flight, show skeleton or spinner.
- `empty` — request succeeded, zero results. Distinct from loading.
- `success` — show the data.
- `error` — show a recoverable message with a retry.
- `stale` — background revalidation. Avoid layout shifts.

Every state needs a designed-out visual. Missing the empty or error state is
the single most common cause of "the page is broken" reports.

## Component boundaries

Split a component when **two** of these are true:

- It owns state that the parent does not care about.
- It is reused, or about to be.
- It exceeds ~150 lines including styles.

Do not split prematurely; "container/presentational" splits often add
indirection without buying anything.

## Accessibility (non-negotiable)

- Every interactive element is a real `<button>` or `<a>`. No clickable
  `<div>`s.
- Form inputs have labels. Errors are announced via `aria-live`.
- Color is never the only signal. Pair it with an icon or text.
- Focus order matches reading order. Test with the keyboard.

## State management

Reach for `useState` first. Reach for context only when prop drilling is
genuinely painful. Reach for a global store only when you have shared
mutable state across unrelated trees.

## Before you ship

- Run the feature with the network throttled and offline.
- Tab through every interactive element.
- Resize from 320px to 1920px. Note breakpoints that look wrong.
