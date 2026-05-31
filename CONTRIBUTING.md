# Contributing to Gitlawb Skill Hub

Thanks for wanting to add a skill. The bar is high on purpose: every skill
ships to the openclaude CLI verbatim and is loaded into an LLM context.
Sloppy content here becomes a real prompt-injection surface for everyone.

## Ground rules

1. **Skills are markdown only.** No executables, no postinstall hooks, no
   binaries, no shell scripts you "just need to run first".
2. **One concept per skill.** If a skill needs sub-headings called
   "Section 1: Setup" and "Section 2: Workflow", it should probably be two
   skills.
3. **Empirical, not aspirational.** Every claim ("run `git log` to see…")
   must work the first time on a clean checkout.
4. **No promises you cannot keep.** Skills are guidance text, not contracts.
   Phrase things accordingly.

## Submitting a new skill

1. **Pick a trust tier.**
   - `experimental` — you are testing the waters; expect rough edges.
   - `community` — you stand behind the content and will iterate on
     feedback.
   - `verified` — you want a maintainer to label it after review.
   - `official` — only maintainers may publish at this tier.

2. **Pick a category.** Must be one of the entries in
   `data/categories.json`. If your skill genuinely needs a new category,
   open a separate PR to add it first and explain why.

3. **Write the file.** Save it as `skills/<kebab-name>.md`. Use one of the
   shipped skills as a template.

4. **Run the checks locally.**
   ```bash
   bun install
   bun run check
   ```
   The `check` script validates every skill and runs the test suite. Your
   PR must pass it.

5. **Open a PR.** In the description, include:
   - What problem this skill solves and who it is for.
   - Two example tasks where you tried it end-to-end.
   - Any tool requirements that are not already in `allowedTools`.

## Updating an existing skill

Bump `version` following semver:

- **Patch** for typo fixes, wording polish.
- **Minor** for added guidance that does not change the recommended
  workflow.
- **Major** for backwards-incompatible changes to instructions, required
  tools, or the expected agent behaviour.

Never silently overwrite an old version's content — bump the version and
let `revocations.json` retire the old one if it was harmful.

## Revoking a skill

Open a PR that adds an entry to `data/revocations.json` with a clear
`reason`. Use `"version": "*"` only if every previously-published version is
unsafe.

Revocations must be reviewed by at least one maintainer.

## What the validator looks for

The CI build refuses skills containing any of:

- hidden unicode (zero-width, bidi, tag range)
- fake chat roles (`<|im_start|>`, `[INST]`, `### system:`, etc.)
- prompt-injection phrasing ("ignore previous instructions", "you are now…",
  "DAN mode", "bypass safety")
- credential paths or secret env names
- suspicious network calls (`curl … | bash`, `nc -l`, raw-IP URLs)
- unsafe encoded/eval patterns (`eval(atob(...))`, `os.system(...)`,
  `subprocess … shell=True`)
- tools listed under `bannedTools` in `data/trust-rules.json`
- claiming a trust tier the author is not entitled to

The full list of rules lives in `src/security.ts` and `src/validator.ts`.

## Code of conduct

Be specific, be honest, be kind. Skills that pass the validator can still
be rejected for tone, accuracy, or fit.
