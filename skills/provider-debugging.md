---
name: provider-debugging
title: LLM Provider Integration Debugging
description: Diagnose flaky LLM provider integrations — timeouts, schema drift, rate limits, and silent content filters.
category: provider
tags: [llm, provider, integration, debugging]
trust: official
version: 1.0.0
license: MIT
requiredTools: [curl, jq]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# LLM Provider Debugging

LLM provider bugs hide inside layers of retries, JSON parsers, and streaming
adapters. Strip those layers off and look at the wire.

## Capture the raw exchange

Before reading any application code, capture the actual HTTP request and
response:

1. Hit the provider directly with `curl`, mirroring the application's
   headers and body. Do **not** pipe responses through `jq` until you have
   the raw bytes saved.
2. For streaming endpoints, save the full event stream including `event:`
   and `data:` lines. Do not parse on the fly.
3. Record exact latencies. Many "model bugs" are upstream timeouts at 30s,
   60s, or 90s gateway limits.

## Common failure modes and how to identify them

- **Schema drift.** The provider added or renamed a field. Diff the captured
  response against the schema the SDK expects.
- **Silent content filtering.** Response shape looks fine but `content` is
  empty or `stop_reason` is `safety`. Surface this to the user rather than
  retrying.
- **Rate limit with no retry-after.** Backoff must be exponential with
  jitter. A naive sleep loop will cause thundering herds across replicas.
- **Tokeniser mismatch.** The SDK counts tokens with a stale tokeniser, so
  inputs that fit locally get rejected upstream. Trust the server's count.
- **Tool-call ID reuse.** Provider rejects a follow-up turn because the
  `tool_call_id` does not match the one it issued. Echo the exact id; do
  not regenerate.

## When opening a ticket with the provider

Include:

- Region, model id, and exact timestamp (ISO with timezone).
- Request id from the response headers.
- Minimal cURL that reproduces the issue.
- Frequency: 1/1, 3/100, intermittent.

Without those four, the ticket bounces.

## Defensive code

- Always log the response status and `x-request-id` header.
- Parse JSON in a single place. Wrap it so schema errors include the raw
  body in the log.
- Surface unknown errors as `provider_error`, not as user-facing crashes.
