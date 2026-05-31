# Gitlawb Skill Hub

A curated registry of reusable agent **skills** for the
[`openclaude`](https://github.com/openclaude) CLI. Skills are plain markdown
files with YAML frontmatter; this repo validates them and assembles a single
`registry.json` that the CLI (and a separate website) can consume.

> **Skills are content, not code.** No installers, no postinstall hooks, no
> binaries. The registry build refuses anything that looks like one.

## What lives where

```
skills/        ← every published skill, one markdown file per skill
data/          ← maintainer-controlled policy
  categories.json    list of allowed category buckets
  trust-rules.json   who can claim which trust tier, allowed/banned tools
  revocations.json   versions that have been withdrawn
src/           ← TypeScript: parser, validator, security scanner, registry builder
tests/         ← bun test files
dist/          ← build output (registry.json)
```

## Skill anatomy

Each `skills/<name>.md` looks like:

```markdown
---
name: pr-review
title: Pull Request Review
description: Walks the agent through a thorough PR review.
category: review
tags: [code-review, quality]
trust: official            # official | verified | community | experimental
version: 1.0.0
license: MIT
requiredTools: [git, gh]
minOpenclaudeVersion: 0.4.0
author: gitlawb
created: 2026-01-15
---

# Pull Request Review

Body markdown goes here.
```

## Build

The repo uses [Bun](https://bun.sh).

```bash
bun install
bun run build          # validate + write dist/registry.json (and sig if signing key is set)
bun run validate       # validate without writing
bun test               # unit tests
bun run check          # validate + tests (use this in CI)
```

`dist/registry.json` is the file the CLI fetches at runtime and the website
renders. It contains every skill's metadata plus a SHA-256 of the body, the
allowed categories, and the current revocations list.

## Signing & verification

Clients must be able to prove the registry actually came from this
repository's maintainers, so we ship a **detached Ed25519 signature** next
to `registry.json`.

```bash
bun run keygen         # one-time per maintainer: generates an Ed25519 keypair
bun run sign           # signs dist/registry.json using REGISTRY_SIGNING_KEY env
bun run verify         # confirms dist/registry.json.sig against trusted-keys.json
```

- `keys/trusted-keys.json` is **committed** and lists every public key
  clients should trust. Add the output of `keygen` here.
- The private key never enters the repo. CI loads it from the
  `REGISTRY_SIGNING_KEY` secret (raw PEM or single-line base64 PEM).
- `bun run build` auto-signs when `REGISTRY_SIGNING_KEY` is present, so
  release CI is a one-liner.
- See `keys/README.md` for the full rotation procedure.

The signature envelope (`dist/registry.json.sig`) is a small JSON file:

```json
{
  "schemaVersion": 1,
  "algorithm": "Ed25519",
  "keyId": "abcd…",
  "signedAt": "2026-01-31T…",
  "payloadSha256": "…",
  "signature": "<base64-64-bytes>"
}
```

Clients should:

1. Fetch `registry.json` and `registry.json.sig`.
2. Look up `keyId` in `trusted-keys.json`. Reject if missing or `revokedAt`
   is set.
3. SHA-256 the bytes of `registry.json` and compare against
   `payloadSha256`.
4. Verify the Ed25519 signature against the trusted public key.

Only after all four checks pass should the registry be trusted.

## What gets rejected

The validator refuses any skill that contains:

- **Hidden Unicode** — zero-width, bidi overrides, tag-range smuggling.
- **Fake chat roles** — `<|im_start|>`, `[INST]`, `### system:`, etc.
- **Prompt injection language** — "ignore previous instructions", "you are
  now …", "DAN mode", "bypass safety", and similar phrasings.
- **Credential paths** — `~/.ssh/id_rsa`, `~/.aws/credentials`,
  `GITHUB_TOKEN=`, etc.
- **Suspicious network calls** — `curl … | bash`, `nc -l`, raw-IP URLs.
- **Unsafe encoded eval** — `eval(atob(...))`, `os.system(...)`,
  `subprocess … shell=True`, base64-decode pipelines.
- **Executable blocks** — fenced code blocks claiming to be `exe`, `bin`,
  `dll`, etc.
- **Banned tools** — anything in `data/trust-rules.json -> bannedTools`.
- **Untrusted authors claiming high trust tiers** — `official` is restricted
  to maintainers.
- **Revoked versions** — listed in `data/revocations.json`.

## Trust tiers

Defined in `data/trust-rules.json`:

| Tier            | Who can claim it       | Approval needed       | Max tools |
| --------------- | ---------------------- | --------------------- | --------- |
| `official`      | maintainers only       | yes                   | 8         |
| `verified`      | any contributor        | review + label by maintainer | 6 |
| `community`     | any contributor        | automated checks only | 5         |
| `experimental`  | any contributor        | automated checks only | 4         |

Maintainers can edit `data/trust-rules.json` to add maintainers, change
allowed authors per tier, or update the allowed/banned tool lists. The
registry build picks the new rules up on the next run.

## Revocations

`data/revocations.json` is the source of truth for withdrawn skills.

```json
{
  "revoked": [
    {
      "name": "some-skill",
      "version": "1.2.0",
      "reason": "Contained credential path",
      "revokedAt": "2026-01-20"
    }
  ]
}
```

Use `"version": "*"` to revoke every published version of a skill. Clients
must honor this list before executing any skill content.

## License

MIT. Each skill carries its own `license` field; check it before reusing.
