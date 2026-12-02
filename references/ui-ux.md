# UI/UX & Accessibility Audit — with external UI skills

UI quality cannot be judged honestly from metrics alone. This audit **requires** these public
skills and tools. They are installed **at user level (`-g`)**, never into the audited repo.

| Tool | Source | Used for |
|---|---|---|
| Impeccable skill | `pbakaus/impeccable` (Apache-2.0) | `audit` (a11y, perf, theming, responsive, anti-patterns, P0–P3) and `critique` (scored UX heuristics) |
| Impeccable detector CLI | `npx -y impeccable@latest detect` | deterministic UI anti-pattern scan of source dirs and the running URL, no LLM |
| Web Interface Guidelines | `vercel-labs/agent-skills` → `web-design-guidelines` | 100+ rules for UI/UX/a11y compliance |
| React Best Practices | `vercel-labs/agent-skills` → `vercel-react-best-practices` | React/Next perf & composition rules (feeds Performance too) |
| Frontend Design | `anthropics/skills` → `frontend-design` | aesthetic direction, typography, "templated default" detection |
| React Doctor CLI | `npx -y react-doctor@latest` | 0–100 React health scan (security, perf, a11y, architecture) |

## Consent (mandatory — never skip, never assume)

Ask once, at the start, with AskUserQuestion (or plain text if unavailable). Exact meaning to convey:

> To score UI/UX for real, this audit installs 4 public review skills (Impeccable, Vercel Web
> Interface Guidelines, Vercel React Best Practices, Anthropic Frontend Design) at user level —
> nothing is added to your repo. Allow?
> - **Allow (recommended)** — real UI/UX score
> - **Decline** — UI/UX is set to **5/10 (NOT AUDITED)** in the report

If declined or nobody can answer (unattended run): do not install. Still run the zero-install
`impeccable detect` CLI only if runtime/static consent allows `npx` — otherwise nothing.
The report must show: `UI/UX: 5.0 ⚠ NOT AUDITED — UI skills not permitted. Allow them and re-run for a real score.`

## Install (after consent)

```bash
npx -y skills@latest add pbakaus/impeccable -s impeccable -g -y
npx -y skills@latest add vercel-labs/agent-skills -s web-design-guidelines -g -y
npx -y skills@latest add vercel-labs/agent-skills -s vercel-react-best-practices -g -y
npx -y skills@latest add anthropics/skills -s frontend-design -g -y   # skip if already available
```
Skills already installed → do not reinstall. Installed skills may not be loadable until the agent
restarts: if the Skill tool cannot find them, **read their SKILL.md files directly** from the
user-level skills directory (e.g. `~/.claude/skills/<name>/SKILL.md` or `~/.agents/skills/<name>/`)
and follow them. Never pretend a skill ran.

## Run

1. Static: `npx -y impeccable@latest detect --json <src dirs> > $OUT/impeccable.json`
2. React Doctor: `npx -y react-doctor@latest . --yes --verbose > $OUT/react-doctor.txt 2>&1`
3. If the app runs (see SKILL.md runtime step): `npx -y impeccable@latest detect --json http://localhost:<port>` (desktop) and again with `--viewport 390x844` (mobile); Lighthouse mobile (a11y/SEO/perf); optional `npx -y @axe-core/cli <url>`.
4. Apply **impeccable → audit** and **impeccable → critique** to the 3–5 most important screens (home/landing, main dashboard/list, a form, a detail page, auth).
5. Apply **web-design-guidelines** to the same screens' source files.
6. Apply **vercel-react-best-practices** to the data layer and the 3 heaviest client components (findings go to Performance/Code Quality, not UI/UX).
7. Use **frontend-design** to judge visual identity: generic/templated look, typography scale, spacing rhythm, color system.
8. If a browser tool is available, look at the screens at 390px and 1280px widths. Trust what you see over what the code suggests.

## Merge & score

- Map Impeccable P0→Critical, P1→High, P2→Medium, P3→Low. Map other tools by impact.
- De-duplicate across tools: one finding per issue, list the tools that agree (`[impeccable, wig]`).
- **UI/UX & Design (weight 10):** consistency with the design system, visual hierarchy, typography and spacing scale, color/token usage, loading/empty/error states, responsive behavior, interaction feedback (hover/focus/pending), motion restraint, copy clarity. Use the Impeccable critique score as an anchor when it gives one.
- **Accessibility (weight 8):** Lighthouse a11y score/10 as anchor when measured; jsx-a11y errors; Impeccable a11y findings; manual: keyboard reachability, visible focus, labels for inputs, alt text, landmarks, color contrast, `prefers-reduced-motion`, ARIA misuse (hardcoded `aria-expanded`).
- Tool scores are inputs, not the answer. Report e.g. "React Doctor 78/100" in metrics, but your category score follows `scoring.md`.
