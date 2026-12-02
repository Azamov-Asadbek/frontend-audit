# frontend-audit

**A senior-level audit skill for React and Next.js repositories.** It measures the code, reads it, checks for live CVEs, and grades the project out of 10 with a fixed rubric. The report is short: what is wrong, where, and how many points it cost.

Made by **[Asadbek Azamov](https://asadbekazamov.uz)** · [GitHub](https://github.com/Azamov-Asadbek) · MIT License

```
Project 5.6/10 · Code 5.8/10 · Developer 5.8/10 (Middle)
🔴 CRITICAL · Security · app/actions/project.ts:22 — deleteProject has no auth/ownership check → verify session + owner
🟠 HIGH · Security · package.json — next 16.2.3 in range of CVE-2026-126187 (RSC RCE) → upgrade to ≥ 16.4.5
🟠 HIGH · Code · 14 files — raw <button className=…> despite components/ui/button.tsx → use <Button variant>
```
*(illustrative output, see [`references/report-template.md`](references/report-template.md))*

---

## What it audits

| Area | Weight | Examples of what is checked |
|---|---|---|
| Security | 20 | Live CVE research for your exact `next`/`react` versions (incl. canary pitfalls), Server Actions/route handlers without auth, middleware-only auth, XSS sinks, secrets in code and client bundle, CSP/headers, risky `next.config`, supply-chain hooks |
| Code Quality & Architecture | 15 | Layering, file/component size, **reuse vs. hardcode** (a `<Button>` exists but 14 raw buttons), duplicated class lists, duplicate helpers/components, dead code, over-engineering |
| Type Safety & Lint | 10 | `any` count and density per kLOC, `@ts-ignore`/`nocheck`, `as unknown as`, tsconfig strictness, strict **oxlint** run, `tsc` errors |
| Testing | 10 | Runners, meaningful assertions, e2e on critical flows, `.only`/empty tests, CI execution |
| Performance & Bundle | 10 | Chunk sizes, heavy deps, `'use client'` sprawl, images/fonts, effects and fetch waterfalls, memoization strategy, React Compiler, Lighthouse |
| UI/UX & Design | 10 | Through **Impeccable**, Vercel **Web Interface Guidelines**, **React Best Practices**, Anthropic **Frontend Design** |
| Accessibility | 8 | jsx-a11y, Lighthouse, Impeccable, manual keyboard/labels/contrast checks |
| Dependencies & Supply Chain | 7 | Version currency and support, advisories, lockfile, Dependabot/Renovate, install scripts |
| Logic, State & Errors | 5 | Race conditions, error boundaries, `error.tsx`, swallowed errors, form double-submit |
| DX, CI & Docs | 5 | CI gates, git hooks, README, `.env.example` |

**Scored separately:** SEO · i18n / Translation · AI-Code Hygiene (is AI-written code reviewed, consistent, and does it follow the repo's own `CLAUDE.md`/`AGENTS.md`/skills?) · Commit quality · PR & review quality.

**Headline scores:** **Project** (weighted 10 categories) · **Code** · **Developer** (craft, testing discipline, commits, PRs, with a level label from Junior to Staff).

## Design principles

- **Evidence or nothing.** Every finding has `file:line`, a tool output, or an advisory URL fetched during the run.
- **No invented numbers.** Anything not measured is shown as `n/a` with the reason.
- **Fixed rubric.** Deductions per severity, metric anchors, and hard caps (e.g. an exploitable critical CVE caps Security at 2). Headline arithmetic is done by a script.
- **Read-only.** It never edits your code and never offers to fix it. It writes only `AUDIT.md`.
- **Safe by default.** A preflight looks for Shai-Hulud-style persistence (`.claude/settings.json` hooks, `.vscode/tasks.json` `folderOpen`) before anything runs. Installs run with lifecycle scripts disabled.
- **Consent first.** It asks before installing UI skills and before building or running your app. If you decline the UI skills, UI/UX is reported as **5/10 — NOT AUDITED**.

## Install

**Claude Code (recommended), user level:**
```bash
git clone https://github.com/Azamov-Asadbek/frontend-audit ~/.claude/skills/frontend-audit
```
Project level: clone into `.claude/skills/frontend-audit` inside your repo.

**With the `skills` CLI (Claude Code, Cursor, Codex and other agents):**
```bash
npx skills add Azamov-Asadbek/frontend-audit -g
```

**Claude apps (claude.ai / desktop):** zip the `frontend-audit/` folder itself (the ZIP must contain `frontend-audit/SKILL.md`), then go to *Customize → Skills → + → Create skill → Upload a skill*. Code execution must be enabled. In chat, the skill can only audit code it can reach (an uploaded repo or a connected folder). Full runtime checks work best in Claude Code.

## Use

```
/frontend-audit
```
or just ask: *"audit this Next.js repo"*, *"grade this frontend out of 10"*.

You'll be asked two questions: whether it may install the UI review skills, and whether it may build and run the app. Then it runs on its own, posts the report in chat, and writes `AUDIT.md` to the repo root.

## Requirements

- Node.js ≥ 18 (the scripts have zero dependencies)
- Git (for history metrics); `gh` CLI authenticated (optional, for PR metrics)
- Network access to npm and the web (for analysis tools via `npx` and live CVE research)
- Chrome/Chromium (optional, for Lighthouse)

## Tools it orchestrates

[oxlint](https://oxc.rs) · [jscpd](https://github.com/kucherenko/jscpd) · [knip](https://knip.dev) · [React Doctor](https://github.com/millionco/react-doctor) · [Impeccable](https://github.com/pbakaus/impeccable) · [Vercel agent-skills](https://github.com/vercel-labs/agent-skills) · [Anthropic frontend-design](https://github.com/anthropics/skills) · [Lighthouse](https://github.com/GoogleChrome/lighthouse) · [OSV.dev](https://osv.dev) · your package manager's `audit`.

## Structure

```
frontend-audit/
├── SKILL.md                     # workflow and rules
├── references/
│   ├── scoring.md               # rubric, weights, anchors, caps
│   ├── security.md              # live CVE procedure + dated advisory seed + code checks
│   ├── code-quality.md          # architecture, hardcode/reuse, types, perf, logic, tests, DX
│   ├── ui-ux.md                 # UI skills, consent, a11y
│   ├── additional-audits.md     # AI-code hygiene, SEO, i18n
│   ├── process.md               # commits, PRs, Developer score
│   └── report-template.md       # chat + AUDIT.md format
└── scripts/                     # Node ≥ 18, zero deps, read-only
    ├── preflight.mjs
    ├── collect_metrics.mjs
    ├── git_metrics.mjs
    ├── bundle_stats.mjs
    ├── osv_check.mjs
    ├── summarize_tools.mjs
    └── compute_scores.mjs
```

## Limitations

- The script metrics are heuristics. The agent confirms each one by reading code before it becomes a finding.
- The advisory seed in `references/security.md` is dated. The skill re-verifies it live on every run, and PRs that update it are welcome.
- Scores are a structured expert opinion, not a certification.

## Contributing

Issues and PRs are welcome: new checks, false-positive reports, rubric calibration, advisory updates.

## License

[MIT](LICENSE) © 2026 Asadbek Azamov
