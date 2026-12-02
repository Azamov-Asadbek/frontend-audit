# Scoring Rubric

All scores are 0–10 with one decimal. A score must be traceable: anyone holding the
evidence should land within ±0.5 of you.

## 1. How a category score is built

1. Start at **10.0**.
2. Subtract per **verified** finding (suspected findings do not deduct, they go to "Needs manual check"):

   | Severity | Deduction | Meaning |
   |---|---|---|
   | 🔴 Critical | −4.0 | Exploitable now, data loss, RCE, auth bypass, leaked live secret, build broken |
   | 🟠 High | −2.0 | Likely bug/exploit, major perf/UX failure, systemic anti-pattern |
   | 🟡 Medium | −1.0 | Real problem with limited blast radius, repeated smell |
   | ⚪ Low | −0.25 | Polish, minor inconsistency (all Lows in one category together cap at −1.5) |

   Group repeats: one finding per **pattern**, not per occurrence. "`any` used 140 times" is one
   finding whose severity comes from its density (see metric tables), not 140 findings.
3. Apply the category's **metric anchors** below. When anchors and deductions disagree, take the **lower** score.
4. Apply **caps** (section 4). Caps always win.
5. Floor at 0. Round to one decimal.

## 2. Main categories → Project Score

| # | Category | Weight | Covers |
|---|---|---|---|
| 1 | Security | 20 | CVEs in framework/deps, XSS, secrets, auth on Server Actions/route handlers, middleware-only auth, headers/CSP, SSRF config, supply-chain hooks |
| 2 | Code Quality & Architecture | 15 | Structure, separation of concerns, reuse vs. hardcode (e.g. Button re-implemented), duplication, simplicity (no over-engineering), naming, file size |
| 3 | Type Safety & Lint Strictness | 10 | `any` density, `@ts-ignore`/`nocheck`, `as unknown as`, tsconfig strictness, linter presence/strictness (oxlint/ESLint/Biome), lint errors, typecheck errors |
| 4 | Testing | 10 | Presence, meaningful assertions, unit/integration/e2e mix, critical-path coverage, CI execution |
| 5 | Performance & Bundle | 10 | Client JS size, heavy deps, `use client` sprawl, images/fonts, data-fetching waterfalls, unnecessary effects/re-renders, memo strategy, Lighthouse/CWV |
| 6 | UI/UX & Design Quality | 10 | Consistency, design system use, states (loading/empty/error), responsiveness, visual hierarchy — **requires UI skills** |
| 7 | Accessibility | 8 | Semantics, keyboard, labels, contrast, focus, ARIA misuse, jsx-a11y + axe/Lighthouse a11y |
| 8 | Dependencies & Supply Chain | 7 | Framework version currency/support, outdated majors, lockfile, Dependabot/Renovate, lifecycle scripts, unused deps |
| 9 | Logic, State & Error Handling | 5 | Race conditions, stale state, error boundaries, `error.tsx`/`not-found`, unhandled promises, form validation |
| 10 | DX, CI & Docs | 5 | CI runs lint+typecheck+test+build, git hooks, README, `.env.example`, scripts, node version pinned |

**Project Score** = Σ(category × weight) / 100.

## 3. Headline scores

| Score | Formula |
|---|---|
| **Project Score** | weighted total above |
| **Code Score** | (Code Quality×15 + Types&Lint×10 + Logic×5 + Testing×10 + Performance×5) / 45 |
| **Developer Score** | see `process.md` — (Craft 50% + Testing discipline 15% + Commit quality 20% + PR/Review quality 15%) |

Plus separate **Additional Audits** (not in Project Score): **SEO**, **i18n / Translation**, **AI-Code Hygiene**.
Plus separate **Process** scores: **Commit Quality**, **PR & Review Quality**.

## 4. Hard caps (always applied, always stated in the report)

| Condition (verified) | Cap |
|---|---|
| Malicious hook / compromised package found by preflight | Audit stops. Security = 0, Project ≤ 2. Report as INCIDENT. |
| Framework version in range of an exploitable **critical** advisory (RCE/auth bypass) whose preconditions the app meets | Security ≤ 2, Project ≤ 4.5 |
| Live secret committed or shipped in client bundle | Security ≤ 3, Project ≤ 5 |
| Unsanitized `dangerouslySetInnerHTML` / `innerHTML` with user-controlled data | Security ≤ 4 |
| Server Action or route handler mutating data with **no** auth/authorization check (and not intentionally public) | Security ≤ 4 |
| Next.js line is end-of-life (no security patches) | Security ≤ 5, Dependencies ≤ 4 |
| Production build fails | Project ≤ 5 (Code Score unaffected) |
| `tsc` has errors, or `typescript.ignoreBuildErrors: true` with **no** other type gate before deploy | Types & Lint ≤ 5 (if `tsc` provably runs in CI/Docker before the build, `ignoreBuildErrors` is only a Low finding — say so) |
| `strict` off (explicitly false, or unset on TS < 6) | Types & Lint ≤ 6 |
| No tests at all | Testing ≤ 1 |
| Tests exist but CI never runs them | Testing ≤ 6 |
| UI skills consent **declined** | UI/UX = **5.0 (NOT AUDITED)** and counted as 5 in totals |
| Runtime checks declined/impossible | Performance and Accessibility scored from static evidence only; mark "static only" |

## 5. Metric anchors

### Type Safety & Lint
| `any` per 1k LOC | anchor |
|---|---|
| 0 | 10 |
| ≤ 0.5 | 9 |
| ≤ 1 | 8 |
| ≤ 2 | 7 |
| ≤ 4 | 5.5 |
| ≤ 8 | 4 |
| > 8 | 2.5 |

Each `@ts-nocheck` = Medium. `@ts-ignore` without comment = Low each (pattern-grouped).
No linter configured = High. Linter configured but not in CI = Medium.
Missing `noUncheckedIndexedAccess` = Low. oxlint `correctness` errors: 0 → no deduction; 1–10 Medium; >10 High.

### Duplication (jscpd, % lines)
≤ 3% → 10 · ≤ 5% → 8.5 · ≤ 8% → 7 · ≤ 12% → 5 · ≤ 20% → 3.5 · > 20% → 2

### Testing
| Evidence | anchor |
|---|---|
| No test files | 0–1 |
| A few unit tests, not in CI | 3 |
| Unit tests on utils only, CI runs them | 5 |
| Components + critical logic covered, CI | 7 |
| + e2e on critical flows (auth, checkout, forms) | 8.5 |
| + coverage thresholds / mutation testing, no `.only`/empty tests | 10 |

### Performance (client JS, gzip, from bundle_stats/build log)
Per-route First Load JS (Next build log): ≤ 130 kB → 10 · ≤ 180 → 8.5 · ≤ 250 → 7 · ≤ 350 → 5 · > 350 → 3.
If only total chunk size is available, judge the largest initial chunk: ≤ 70 kB → 10 · ≤ 120 → 8 · ≤ 200 → 6 · > 200 → 4.
Lighthouse Performance (mobile): use `score/10` as an anchor when measured.
`use client` in > 60% of components in an App Router app: High when pages/layouts themselves are client; Medium when pages and layouts stay server and the client boundaries sit in leaf components.

### Accessibility
Lighthouse a11y score/10 as anchor when measured; otherwise jsx-a11y error density + manual sample.

### Dependencies
Framework on latest patch of a supported line → 10 baseline. One minor behind with no advisories → −0.5.
Each high advisory in a runtime dep reachable by the app → High. No lockfile → High. No Dependabot/Renovate → Low.

## 6. Score anchors (meaning)

| Score | Meaning |
|---|---|
| 9.0–10 | Reference quality. Would use as an example for other teams. |
| 7.5–8.9 | Strong. A few medium issues. |
| 6.0–7.4 | Acceptable. Several medium or one high issue. |
| 4.0–5.9 | Weak. Multiple high issues or systemic smells. |
| 2.0–3.9 | Poor. Critical issues or near-absence of practice. |
| 0–1.9 | Absent or dangerous. |

## 7. Honesty rules for scoring

- Never score something you did not measure. Write `n/a (not measured: <reason>)` and exclude it from that headline's average **except** UI/UX-declined (fixed 5.0 by rule).
- When a category is excluded, renormalize the remaining weights and say so in one line.
- Show the arithmetic for the three headline scores in the "How scored" line of the report.
- Do not round up to be kind. Do not round down to look strict.
