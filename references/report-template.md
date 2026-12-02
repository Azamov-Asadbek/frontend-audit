# Report Template

Two outputs, same content:
1. **Chat** — the report below, Findings section capped at the top 15.
2. **`AUDIT.md`** in the repo root — the full report with all findings (still one line each).
   If `AUDIT.md` already exists, append the new dated report at the top under `---`, keeping the old reports for history.

Style rules: English. Short and dense. One line per finding. No praise paragraphs, no
"great job", no fix offers, no closing questions. Every finding has a location and a fix
direction. Numbers come only from measured evidence.

---

```markdown
# Frontend Audit — <project name>
<YYYY-MM-DD> · <commit short sha / branch> · frontend-audit v1.0.1 by Asadbek Azamov (asadbekazamov.uz)
**Stack:** Next 16.4.5 (App Router) · React 19.2.9 · TS 6.x strict · Tailwind 4 · shadcn/ui · TanStack Query · pnpm
**Checks run:** static ✓ · build ✓ · runtime ✓ (Lighthouse, axe) · UI skills ✓ · live CVE research ✓ · git ✓ · PRs ✗ (gh not authenticated)

## Scores
| | Score | |
|---|---|---|
| **Project** | **5.6 / 10** | weighted, 10 categories |
| **Code** | **5.8 / 10** | |
| **Developer** | **5.8 / 10** | Middle (solo author) |

| Category | W | Score | Why (one line) |
|---|---|---|---|
| Security | 20 | 4.0 | next 16.2.3 → 4 high advisories (May–Nov 2026); auth only in proxy.ts |
| Code Quality & Architecture | 15 | 6.5 | `<Button>` exists but 14 raw styled buttons; 2× `formatDate` |
| Type Safety & Lint | 10 | 7.0 | any: 37 (1.8/kLOC), strict ✓, no CI lint |
| Testing | 10 | 3.0 | 6 unit tests on utils, none on flows, not in CI |
| Performance & Bundle | 10 | 6.0 | 71% `'use client'`; largest chunk 182 kB gz; moment.js |
| UI/UX & Design | 10 | 7.5 | consistent tokens; missing empty/error states |
| Accessibility | 8 | 6.0 | Lighthouse a11y 84; 9 icon buttons without labels |
| Dependencies & Supply Chain | 7 | 5.0 | 2 majors behind on 3 deps; no Renovate |
| Logic, State & Errors | 5 | 7.0 | no `error.tsx`; double-submit on checkout |
| DX, CI & Docs | 5 | 6.0 | CI builds only; no `.env.example` |

**Additional:** SEO 8.0 · i18n 3.0 · AI-Code Hygiene 5.5
**Process:** Commits 7.0 · PRs n/a (solo)
**Caps applied:** Security ≤ 4 (unauthenticated Server Action `deleteProject`).
**How scored:** Project = Σ(score×W)/100 = 560.5/100 = 5.6 · Code = (6.5×15+7×10+7×5+3×10+6×5)/45 = 5.8 · Developer = (Craft 6.1×.5 + Tests 3×.15 + Commits 7×.2)/.85 (PR n/a, renormalized) = 5.8

## Findings
🔴 CRITICAL · Security · `app/actions/project.ts:22` — `deleteProject` has no auth/ownership check → verify session + owner before mutation
🟠 HIGH · Security · `package.json` — next 16.2.3 is in range of CVE-2026-126187 (RSC RCE, `use cache`) [source] → upgrade to ≥ 16.4.5
🟠 HIGH · Code · 14 files — raw `<button className=…>` despite `components/ui/button.tsx` (e.g. `app/cart/page.tsx:41`) → use `<Button variant>`
🟡 MEDIUM · Perf · `lib/date.ts:1` — `moment` (≈70 kB gz) for 3 formatters → `Intl.DateTimeFormat`/date-fns
⚪ LOW · A11y · `components/nav.tsx:18` — icon-only button without `aria-label`
…

## Key metrics
LOC 18.4k · files 212 · tests 6 · any 37 (1.8/kLOC) · ts-ignore 4 · lint 0 err/41 warn (oxlint strict) · tsc 0 errors ·
duplication 4.1% · unused: 7 files, 23 exports, 2 deps · client comps 71% · largest chunk 182 kB gz · Lighthouse P71 A84 BP96 SEO92 ·
React Doctor 78/100 · audit: 0 crit / 4 high / 3 mod · commits 312 (conventional 64%, huge 6%)

## Not measured
- PR metrics — `gh` not authenticated.
- Lighthouse on authenticated pages — no test credentials.
```

---

Severity icons: 🔴 CRITICAL · 🟠 HIGH · 🟡 MEDIUM · ⚪ LOW. Category tag: Security, Code, Types, Tests, Perf, UI, A11y, Deps, Logic, DX, SEO, i18n, AI, Process.
For "suspected" items that could not be confirmed, add a final `## Needs manual check` section (max 5 lines). They do not affect scores.
