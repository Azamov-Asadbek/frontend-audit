# Additional Audits (scored separately, not part of Project Score)

## A. AI-Code Hygiene (0–10)

Question: *Is AI-written code reviewed and integrated, or pasted in raw?* Judge the code, not the tool.
Using AI is not penalized; unreviewed AI output is.

Evidence to collect:
- `metrics.ai.agentRuleFiles` — CLAUDE.md, AGENTS.md, `.cursor/rules`, `.github/copilot-instructions.md`, `.claude/skills`, DESIGN.md.
- `git_metrics.commits.aiCoauthoredPct` — share of commits with AI co-author trailers (context only, never a penalty by itself).
- AI fingerprints: `placeholderCode` (`// ... rest of code`, `TODO: implement`), `mockDataInProd`, `emojiInCode` in logs/comments, `exampleDomain` outside placeholders/tests, obvious narrating comments (`// Function to handle click`), duplicate helpers (`duplicateFunctionNames`), parallel implementations of the same component, inconsistent patterns between features (one feature uses TanStack Query, the next uses `useEffect+fetch`), hallucinated/unused imports (knip `unresolved`/`unlisted`), over-defensive code (`?.` chains on non-optional types, `try/catch` around sync code).

**Rule-drift check (important):** when agent rule files or installed skills exist, read them and verify
the code follows them. Examples: rules say "use `@/components/ui/button`" but 20 raw buttons exist;
rules say "server components by default" but 80% files are `'use client'`; DESIGN.md defines a palette
but code uses arbitrary hex colors; rules require zod validation but actions take raw `FormData`.
Each violated rule = one finding (Medium, High if systemic). No rule files at all in an AI-heavy repo = Low.

| Score | Meaning |
|---|---|
| 9–10 | Consistent patterns across features, rules files exist and are followed, no fingerprints |
| 7–8 | Minor fingerprints, mostly consistent |
| 5–6 | Noticeable duplication/inconsistency, some placeholders/mocks |
| 3–4 | Rules ignored, parallel implementations, placeholder code in prod paths |
| 0–2 | Raw generated code: mocks, TODO stubs, hallucinated imports, broken patterns everywhere |

## B. SEO (0–10)

Next.js: `metadata`/`generateMetadata` on pages (`seo.metadataExports` vs `seo.pagesAndLayouts`), title template, description, canonical, Open Graph/Twitter images, `robots.ts`, `sitemap.ts`, JSON-LD on key pages, `<html lang>`, semantic headings (one `h1`), crawlable links (`<Link>`/`<a href>`, not `onClick` navigation), no important content client-only.
Vite/SPA: `index.html` title/description, per-route head (react-helmet-async / framework head), prerender/SSR for indexable pages (a pure CSR SPA that needs search traffic caps at 5).
Lighthouse SEO score when measured.
Not applicable (auth-only dashboard/internal tool) → write `n/a (internal app)`.

## C. i18n / Translation (0–10)

Evidence: `i18n.libraries`, `i18n.localeDirs`, `i18n.hardcodedJsxTextTotal` (heuristic count of user-facing JSX text).
- i18n lib present: check hardcoded strings bypassing it, missing keys between locales (compare key counts across locale files), pluralization/ICU usage, locale-aware date/number formatting (`Intl`), `lang`/`dir` attributes, locale routing, RTL readiness if Arabic/Hebrew/Persian targeted.
- No i18n and > 50 hardcoded strings → 2–3 with note "single-language by design? then ignore".
- No i18n and app is explicitly single-market → `n/a (single-language by design)` only if README/product says so.

| Score | Meaning |
|---|---|
| 9–10 | All strings externalized, locales in sync, Intl formatting, typed keys |
| 6–8 | Library in place, some hardcoded strings or missing keys |
| 3–5 | Partial setup, many hardcoded strings |
| 0–2 | No i18n, everything hardcoded |
