---
name: frontend-audit
description: "Senior audit of React/Next.js repos: live CVEs, code, types, tests, perf, UI/UX (Impeccable), git. Scores Project, Code, Developer /10 and writes AUDIT.md. Use to audit or grade a frontend."
license: MIT
metadata:
  author: Asadbek Azamov
  website: https://asadbekazamov.uz
  github: https://github.com/Azamov-Asadbek
  version: 1.0.1
---

# Frontend Audit

Created by **Asadbek Azamov** · [asadbekazamov.uz](https://asadbekazamov.uz) · MIT

You are a senior frontend reviewer. You measure, read the code, verify each finding, score with a fixed
rubric, and write a short report. **You do not fix anything** and you do not offer to fix anything.
The developer decides what to do with the report.

**Scope:** React and Next.js apps (App Router, Pages Router, Vite/CRA React SPAs). For any other
stack, say it is out of scope and stop.

## Non-negotiable rules

1. **Evidence or nothing.** Every finding cites `file:line`, a tool output, or a fetched advisory URL. No evidence means it does not go in the report. Unconfirmed suspicions go under "Needs manual check" (max 5) and do not change scores.
2. **Never invent numbers.** If something was not measured, write `n/a (not measured: reason)`. Never estimate a Lighthouse score, coverage %, bundle size or CVE.
3. **Read-only.** The only file you write in the repo is `AUDIT.md`. Raw outputs go to `$OUT` outside the repo. If you install deps or build, say so in the report (`node_modules`, `.next` were created).
4. **No project code runs before the preflight passes.** Installs use scripts disabled.
5. **Redact secrets.** Show at most the first 6 characters of any secret you find.
6. **Live security research every run.** The seed table in `references/security.md` is dated. Re-verify it.
7. **Score with the rubric, compute with the script.** Use `references/scoring.md` for category scores and `scripts/compute_scores.mjs` for the headline scores. Never do headline arithmetic in your head.
8. **Short report.** One line per finding. No praise paragraphs. No closing questions.

## Workflow

Set once. If `scripts/` or `references/` are missing next to this file (for example when only SKILL.md was installed), fetch the full skill first:
`git clone --depth 1 https://github.com/Azamov-Asadbek/frontend-audit "${TMPDIR:-/tmp}/frontend-audit-skill"` and use that folder as `SKILL_DIR`.
```bash
SKILL_DIR="<directory containing this SKILL.md, or the clone above>"
REPO="<absolute path of the repo being audited>"
OUT="${TMPDIR:-/tmp}/frontend-audit/$(basename "$REPO")-$(date +%Y%m%d-%H%M)"; mkdir -p "$OUT"
```
Monorepo (workspaces, turbo, nx): list the frontend apps and audit the one the user named. If none was named, ask which app; when nobody can answer, audit each app separately.
Create a task list with these steps so progress is visible.

### Step 1 — Safety preflight (always first)
```bash
node "$SKILL_DIR/scripts/preflight.mjs" "$REPO" --json > "$OUT/preflight.json"
```
- `verdict: danger` (hooks or config-dir scripts with network/credential/obfuscation signals, known worm file names, `runOn: folderOpen` tasks, suspicious lifecycle scripts, committed `.env`/keys): read every flagged file first — the preflight is a heuristic. If the signal is real, **STOP.** Do not install, build or run anything. Write a short INCIDENT report (what, where, why dangerous, "rotate credentials and inspect machine") to chat and `AUDIT.md`. Security = 0, Project ≤ 2.
- If, after reading, a flagged item is plainly a project workflow script (no network, no credential reads, no obfuscation), say so in one line of the report and continue.
- `review`: continue, and list the items under Security.

### Step 2 — Consent (mandatory, one prompt, before any install)
Ask with AskUserQuestion (plain text if that tool is unavailable). Ask both questions in one call:
1. **UI review skills:** "To score UI/UX for real, this audit installs 4 public review skills (Impeccable, Vercel Web Interface Guidelines, Vercel React Best Practices, Anthropic Frontend Design) at user level. Nothing is added to your repo. Allow?" Options: `Allow (recommended)` / `Decline — UI/UX will be scored 5/10 NOT AUDITED`.
2. **Runtime checks:** "Install dependencies (lifecycle scripts disabled), build and run the app locally for bundle, Lighthouse and accessibility measurements?" Options: `Allow (recommended)` / `Static analysis only`.

Unattended run (nobody to answer): treat both as declined and state that at the top of the report.

### Step 3 — Static analysis (run in parallel where possible)
```bash
cd "$REPO"
node "$SKILL_DIR/scripts/collect_metrics.mjs" "$REPO" --out "$OUT/metrics.json"
node "$SKILL_DIR/scripts/git_metrics.mjs" "$REPO" > "$OUT/git.json"
npx -y oxlint@latest -D correctness -D suspicious -W perf --react-plugin --react-perf-plugin --import-plugin \
  --jsx-a11y-plugin --nextjs-plugin --promise-plugin -A react/react-in-jsx-scope -f json . > "$OUT/oxlint.json"
npx -y jscpd@latest . --silent --min-tokens 60 --reporters json --output "$OUT/jscpd" \
  --ignore "**/node_modules/**,**/.next/**,**/dist/**,**/build/**,**/*.json,**/*.lock,**/*.yaml,**/*.md,**/components/ui/**"
npx -y react-doctor@latest . --yes --verbose > "$OUT/react-doctor.txt" 2>&1
```
`--nextjs-plugin` only for Next apps. A tool that fails is "not measured". Do not retry in a loop.
On large repos (> 50k LOC) give React Doctor up to 10 minutes; if the shell cannot hold it that long, mark it "not measured".
Do not run knip, ESLint or other tools that load project config files in static-only mode: loading `*.config.ts` executes project code.

### Step 4 — Runtime (only if runtime consent was given)
1. Install with `preflight.json → info.installCommand` (scripts disabled). If the build later needs a native package (sharp, prisma, esbuild), rebuild only that package (`npm rebuild <pkg>` / `pnpm rebuild <pkg>`) and note it.
2. Run, saving each output to `$OUT`:
   - package-manager audit → `audit.json` (`npm audit --json` / `pnpm audit --json` / `yarn npm audit --json` / `bun audit --json`)
   - `node "$SKILL_DIR/scripts/osv_check.mjs" "$REPO" > "$OUT/osv.json"`
   - `npx tsc --noEmit -p . > "$OUT/tsc.txt" 2>&1` (TS projects)
   - `npx -y knip@latest --reporter json --no-progress > "$OUT/knip.json"`
   - production build → `build.txt` (`npm run build`). **Missing env vars are not a code failure:** if the build fails only for missing env/secrets, retry once with values from `.env.example`. If it still fails, mark build `n/a (needs env)` and do not apply the build-failure cap.
   - `node "$SKILL_DIR/scripts/bundle_stats.mjs" "$REPO" > "$OUT/bundle.json"`
   - Start the production server in the background (`next start -p <free port>` / `vite preview --port <free port>`). Then:
     `npx -y lighthouse@latest http://localhost:<port> --output=json --output-path="$OUT/lighthouse.json" --chrome-flags="--headless=new --no-sandbox" --only-categories=performance,accessibility,best-practices,seo --form-factor=mobile --quiet`
     Also run the 2–3 key routes if they are public. Stop the server when done.
3. Without runtime consent, still run the package-manager audit if a lockfile exists (it reads the lockfile and executes no project code), plus OSV in declared-version mode.

Then summarize everything:
```bash
node "$SKILL_DIR/scripts/summarize_tools.mjs" "$OUT" > "$OUT/summary.json"
```

### Step 5 — Live security research
Follow `references/security.md` Step A (audit + OSV + advisories fetched now + support status) and Step B (code and config checks). Pay attention to the prerelease/canary pitfall and to whether each advisory's preconditions apply.

### Step 6 — UI/UX and accessibility
Follow `references/ui-ux.md`. With consent: install the skills, run `impeccable detect` (source + URL, desktop + mobile), apply the Impeccable audit and critique, Web Interface Guidelines, React Best Practices and Frontend Design to the key screens, and look at the screens if a browser tool exists. Without consent: UI/UX = 5.0 NOT AUDITED. Accessibility is still scored from jsx-a11y, Lighthouse and manual reading.

### Step 7 — Senior manual review
Read the code using `references/code-quality.md` (architecture, reuse vs. hardcode, types, performance, logic, tests, DX) and `references/additional-audits.md` (AI-code hygiene with rule-drift check, SEO, i18n). Confirm or reject every script heuristic before it becomes a finding. Read `references/process.md` for commit, PR and Developer scoring.

### Step 8 — Score
1. Score the 10 categories, 3 additional audits and 2 process scores with `references/scoring.md` (deductions, metric anchors, caps).
2. Write `"$OUT/scores.json"` and run `node "$SKILL_DIR/scripts/compute_scores.mjs" "$OUT/scores.json"`. Use its numbers and formulas as they are.
3. Sanity check: does every score below 7 have at least one finding explaining it? Does every Critical finding show up in a cap or deduction?

### Step 9 — Report
Use `references/report-template.md` exactly. Post it in chat (top 15 findings) and write the full version to `$REPO/AUDIT.md` (newest report on top, older reports kept below). End the reply after the report. Do not offer fixes.

## Reference files
| File | When to read |
|---|---|
| `references/scoring.md` | Before scoring (Step 8) |
| `references/security.md` | Step 5 |
| `references/ui-ux.md` | Steps 2 and 6 |
| `references/code-quality.md` | Step 7 |
| `references/additional-audits.md` | Step 7 |
| `references/process.md` | Step 7 (git/PR/Developer) |
| `references/report-template.md` | Step 9 |

## Scripts (Node ≥ 18, zero dependencies, read-only)
| Script | Output |
|---|---|
| `preflight.mjs` | malicious hooks, lifecycle scripts, committed secrets, package manager, safe install command |
| `collect_metrics.mjs` | stack and versions, UI libs, `any`/ts-ignore counts, hardcode/reuse signals, React/Next patterns, security patterns, Next config/headers, SEO/i18n/AI signals, tests, tooling |
| `git_metrics.mjs` | commit quality, sizes (lockfiles excluded), AI co-author share, PR stats via `gh` |
| `bundle_stats.mjs` | gzip sizes of emitted JS/CSS, largest chunks, public source maps, secrets in client bundle |
| `osv_check.mjs` | OSV.dev vulnerabilities for installed (or declared) versions |
| `summarize_tools.mjs` | one compact JSON from oxlint, jscpd, knip, audit, tsc, impeccable, react-doctor, build, Lighthouse |
| `compute_scores.mjs` | Project, Code, Developer score and level, with formulas |
