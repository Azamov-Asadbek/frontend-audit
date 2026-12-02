# Changelog

## 1.0.1 — 2026-12-02
Fixes found while auditing a real 77k-LOC Next.js 16 app.

- **tsconfig/JSON parsing:** comments were stripped with a regex that also ate `"@/*"` / `"**/*.ts"` inside strings, so a valid `tsconfig.json` failed to parse and `strict: true` was reported as off. Both scripts now use a string-aware JSONC parser.
- **Preflight false positive:** any `SessionStart` hook pointing to an `.mjs` file was flagged `danger`. Hooks and config-dir scripts are now classified by what they do (network access, credential reads, obfuscation, known worm file names). Plain project workflow hooks are `review`.
- **Hardcoded JSX text:** TypeScript generics and comparisons (`a < b ? … : …`) no longer count as user-facing text.
- **Rubric:** `ignoreBuildErrors` caps Types & Lint only when no other type gate runs before deploy; the `'use client'` > 60% rule is High only when pages/layouts are client.
- **Workflow:** verify flagged preflight files before declaring an incident; longer React Doctor budget on large repos; no config-loading tools (knip, ESLint) in static-only mode; documented common lint false positives.
- `git` stderr no longer leaks into preflight output outside a repo.

## 1.0.0 — 2026-12-02
Initial release.
