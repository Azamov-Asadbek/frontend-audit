# Process Scores & Developer Score

## Commit Quality (0–10) — from `git_metrics.commits`

| Signal | Good | Bad |
|---|---|---|
| `conventionalPct` (or another consistent convention) | ≥ 70% | < 20% and no other convention |
| `lowInformationPct` ("fix", "wip", "update", < 8 chars) | ≤ 5% | ≥ 25% |
| `medianLinesChanged` (lockfiles excluded) | 10–150 | > 400 |
| `hugeCommitPct` (> 1000 lines, lockfiles excluded) | ≤ 5% | ≥ 20% |
| Merges/branches | feature branches merged | everything committed straight to main (`directToDefaultBranchLikely`) |
| Secrets/env ever committed | never | yes (preflight) |

Start at 10; each "bad" signal −2, each "middle" −1. History < 15 commits → `n/a (too little history)`.
Squash-merge repos naturally show bigger commits: check PR sizes instead of penalizing twice.

## PR & Review Quality (0–10) — from `git_metrics.prs` (requires `gh`)

| Signal | Good | Bad |
|---|---|---|
| `withDescriptionPct` | ≥ 80% | < 30% |
| `withReviewPct` | ≥ 70% | < 20% |
| `selfMergedWithoutReviewPct` | ≤ 20% | ≥ 70% |
| `medianSize` / `over400LinesPct` | ≤ 250 / ≤ 20% | > 600 / ≥ 50% |
| CI checks on PRs | required | none |

Solo project with no PRs → `n/a (solo, no PR workflow)` and say so; do not invent a score.
`gh` unavailable → `n/a (not measured)`.

## Developer Score (0–10)

What it answers: *how strong is the engineering of whoever produced and accepted this code?*
For multi-author repos it is a **team** score — say so. AI-assisted code counts as the developer's
work: accepting unreviewed AI output is a developer decision.

```
Developer = Craft × 0.50 + TestingDiscipline × 0.15 + CommitQuality × 0.20 + PRQuality × 0.15
Craft = (CodeQuality + TypesLint + Logic + Security) / 4
TestingDiscipline = Testing score
```
If Commit or PR score is `n/a`, renormalize over the measured parts and state it.

Level label (shown next to the score, never instead of it):

| Score | Level |
|---|---|
| 9.0–10 | Staff / Principal |
| 8.0–8.9 | Senior |
| 6.5–7.9 | Strong Middle |
| 5.0–6.4 | Middle |
| 3.5–4.9 | Junior+ |
| < 3.5 | Junior |

One line of justification: the two strongest and two weakest signals.
