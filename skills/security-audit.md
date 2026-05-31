---
name: security-audit
title: Application Security Audit
description: Conduct a focused, threat-model-driven security review of a repository or a single change.
category: security
tags: [security, audit, threat-model, owasp]
trust: official
version: 1.0.0
license: MIT
requiredTools: [git, rg, semgrep]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Application Security Audit

A useful security audit produces a short list of **exploitable** findings
ranked by impact, not a wall of "consider using HTTPS" boilerplate.

## Frame the threat model first

Answer three questions before opening any file:

1. **Who attacks this system?** Unauthenticated internet, authenticated user
   abusing privileges, malicious dependency, compromised CI?
2. **What are the crown jewels?** PII, payment data, signing keys, customer
   data, source code, infrastructure credentials.
3. **Where are the trust boundaries?** Every place untrusted input crosses
   into trusted code is a candidate finding location.

## Where to look

- **Input handlers**: HTTP routes, queue consumers, file uploaders, webhook
  receivers, CLI arg parsers.
- **Authn/authz**: session issuance, token verification, role checks,
  multi-tenant scoping.
- **Data store access**: query construction, ORMs used with raw fragments,
  NoSQL operator injection.
- **Outbound calls**: SSRF risk, credential propagation, response handling.
- **Secrets handling**: env reads, log lines, error messages, crash dumps.
- **Dependency surface**: typosquats, postinstall hooks, lockfile drift,
  pinning posture.

## Report format

For every finding produce:

- A **severity** using the team's rubric (do not invent CVSS scores).
- A **proof of impact** — concrete request, payload, or scenario.
- A **fix** — the smallest change that closes the issue.
- A **detection** — log, alert, or test that would have caught it.

If you cannot show impact, downgrade the finding or drop it.
