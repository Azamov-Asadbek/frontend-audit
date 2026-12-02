# Code Quality, Types, Performance & Logic — what a senior reviewer checks

The scripts give you counts. Your job is judgment: confirm each pattern by reading code,
decide if it is systemic or isolated, and score. Read at least: root layout/App, 3 largest
pages/routes, the shared `components/ui` (or equivalent), the API/data layer, 2 forms,
state store(s), and the 5 largest files from `metrics.size.bigFiles`.

## 1. Code Quality & Architecture (weight 15)

### Structure
- Clear layering: `app/` or `pages/` (routing) → feature components → shared UI primitives → hooks → services/data → utils. Dependencies flow one way. UI primitives never import API clients or stores.
- Feature-colocated or layer-based is fine; **mixing both randomly** is a Medium finding.
- One responsibility per file. Files > 300 lines and components with ≥ 8 `useState` (`godComponent`) → split candidates. Several such files → High.
- Barrel files (`index.ts` re-exporting everything) in app code → Low/Medium (bundle + circular import risk).
- Business logic inside JSX event handlers instead of hooks/services → Medium when repeated.

### Reuse vs. hardcode (the "10 buttons" rule)
Flag when the same UI or value is re-implemented instead of reused:
- `rawButtonWhileButtonComponentExists` > 3 → a `<Button>` exists but raw styled `<button className=...>` is used anyway. Confirm, then: 4–9 = Medium, ≥ 10 = High.
- `rawStyledButtonNoComponent` ≥ 5 with similar classes → no design primitive at all = Medium/High.
- `duplicatedClassNames` (same sorted class list ≥ 3 times) → extract a component/variant (cva/tailwind-variants). Inside generated shadcn `components/ui/*` it is expected; do not count those.
- Hardcoded colors (`hexColorInCode`, `hexColorInCssOutsideTokens`, `tailwindArbitraryColor`) outside the theme/token files → tokens bypassed. 1–10 Low, 11–40 Medium, > 40 High. OG-image/email templates are exempt.
- Repeated arbitrary sizes (`-[13px]`) across many files → design scale ignored (Low/Medium). A few arbitrary values are normal.
- `hardcodedUrl` / `localhostUrl` in app code → move to config/env (Medium if API base URLs; links in footers are fine).
- Magic strings repeated across files (route paths, query keys, role names) → constants (Low/Medium).
- `duplicateFunctionNames` (same helper defined in ≥ 2 files, e.g. two `formatDate`) and `duplicateComponentFiles` (two `Modal.tsx`) → Medium each pattern.
- jscpd duplication: use the anchor table in `scoring.md`.

### Simplicity
- Over-engineering: factories/singletons/generic abstractions with one implementation, wrappers that only forward props, custom hooks wrapping a single `useState` → Medium when systemic.
- Dead code (knip): unused files/exports/deps. ≥ 10 unused files or ≥ 30 unused exports → Medium; more → High.
- Naming: unclear abbreviations, inconsistent casing between folders/files → Low.

## 2. Type Safety & Lint Strictness (weight 10)
- `any` count and density (`types.anyPerKloc`) — anchor table in `scoring.md`. Report the absolute count **and** density: "any: 37 (1.8 / kLOC)".
- `as unknown as` (type laundering), `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error` without a reason comment, non-null `!` density.
- tsconfig: `strict` (TS ≥ 6 is strict by default unless disabled), `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `allowJs` in a TS project.
- Runtime validation at boundaries: API responses / form input / env parsed with zod/valibot/t3-env? Missing on external data → Medium.
- **Lint strictness**: which linter (oxlint / ESLint / Biome)? Which categories/plugins? Our strict oxlint run (correctness+suspicious deny, perf warn, react/react-perf/jsx-a11y/nextjs/import/promise plugins) gives a comparable baseline. Report errors/warnings and top rules. `eslint-disable`/`oxlint-disable` density.
- `tsc --noEmit` errors > 0 → cap (see scoring).

## 3. Performance & Bundle (weight 10)
- Next build log: per-route **First Load JS** (when printed). `bundle_stats.mjs`: largest chunks, chunks > 100 kB gzip.
- Heavy deps (`perf.heavyDeps`): moment, full lodash, aws-sdk v2, icon barrels, chart/editor/3D libs loaded eagerly → `next/dynamic`/`React.lazy` or lighter alternatives.
- `'use client'` sprawl: `react.clientComponentPct` > 60% in App Router → High if pages/layouts are client, otherwise Medium; `'use client'` at layout/page level pulling whole trees client-side is the real problem.
- Data fetching: `fetchInUseEffect` in App Router apps (should be Server Components / TanStack Query / SWR); request waterfalls (sequential `await` that could be `Promise.all`); missing `Suspense`/`loading.tsx` on slow routes.
- Images: `<img>` in Next apps instead of `next/image`, oversized/legacy formats in `public/` (`perf.heavyPublicAssets`), missing `sizes`/`priority` on LCP image.
- Fonts: many font files in `public/` instead of `next/font`; layout shift.
- Re-renders & memoization: if **React Compiler** is on, manual `useMemo/useCallback/memo` is mostly noise. Without it, look for expensive work in render, context providers with object literals (`value={{...}}`), `key={index}` on dynamic lists, `react-perf` lint hits. Memo everywhere "just in case" is also a smell (Low).
- `react(set-state-in-effect)` / effect chains → "you might not need an effect".
- Known lint false positives — verify before counting: `react(no-unstable-nested-components)` on render-prop functions such as a table column's `cell: (row) => <X/>`; `react-perf/*` on server components or one-off renders; `jsx-a11y(prefer-tag-over-role)` for `role="group"` on composite form fields.
- Lighthouse (if run): Performance score, LCP, CLS, TBT.

## 4. Logic, State & Error Handling (weight 5)
- Race conditions: async effects without abort/ignore flags; double-submit on forms (no pending/disabled state).
- Error handling: `error.tsx`, `global-error.tsx`, `not-found.tsx`; error boundaries in SPAs; `try/catch` that swallows errors (`catch {}` / `console.log(e)` only); unhandled promise rejections (`promise` plugin).
- State: server state duplicated into client stores; derived state stored in `useState`; prop drilling 4+ levels; global store for local UI state.
- Forms: client + server validation, accessible error messages.

## 5. Testing (weight 10)
Read 3 test files. Assertions must test behavior, not implementation details or snapshots only.
Check: runner, `@testing-library`, MSW for network, Playwright/Cypress e2e on critical flows, `.only/.skip` leftovers, empty tests, CI execution, coverage thresholds.

## 6. DX, CI & Docs (weight 5)
CI runs lint + typecheck + test + build (+ audit). Git hooks (husky/lefthook + lint-staged). README with setup steps. `.env.example`. Node version pinned. Formatter configured. Dependabot/Renovate (scored under Dependencies).
