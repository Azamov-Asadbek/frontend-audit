#!/usr/bin/env node
// frontend-audit — git history & PR process metrics (read-only).
// Usage: node git_metrics.mjs <repoPath> [--max 500]
// PR metrics need an authenticated `gh` CLI; otherwise reported as "not measured".
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(process.argv[2] || ".");
const maxIdx = process.argv.indexOf("--max");
const MAX = maxIdx > -1 ? Number(process.argv[maxIdx + 1]) : 500;
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 256 << 20, stdio: ["ignore", "pipe", "ignore"] });
const out = { commits: null, prs: null, notes: [] };

try {
  const SEP = "\x1e", FS = "\x1f";
  const log = run("git", ["log", `-n${MAX}`, "--no-merges", `--pretty=format:${SEP}%H${FS}%an${FS}%ae${FS}%aI${FS}%s${FS}%b`, "--numstat"]);
  const entries = log.split(SEP).filter(Boolean).map((chunk) => {
    const [head, ...rest] = chunk.split("\n");
    const [hash, an, ae, date, subject, ...bodyParts] = head.split(FS);
    const tail = (bodyParts.join(FS) + "\n" + rest.join("\n"));
    // numstat lines: "<added>\t<deleted>\t<path>" — lockfiles, snapshots and generated files are excluded from size
    let files = 0, changed = 0;
    for (const m of tail.matchAll(/^(\d+|-)\t(\d+|-)\t(.+)$/gm)) {
      if (/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|.*\.snap|.*\.min\.(js|css)|.*\.svg)$|(^|\/)(dist|build|\.next|generated)\//.test(m[3])) continue;
      files++; changed += (m[1] === "-" ? 0 : +m[1]) + (m[2] === "-" ? 0 : +m[2]);
    }
    return { hash, an, ae, date, subject: subject || "", body: tail.replace(/^(\d+|-)\t(\d+|-)\t.+$/gm, ""), files, changed };
  });
  const n = entries.length;
  const conventional = entries.filter((e) => /^(feat|fix|chore|docs|style|refactor|perf|test|build|ci|revert)(\([^)]+\))?!?: .{3,}/.test(e.subject)).length;
  const lowInfo = entries.filter((e) => /^(wip|fix|fixes|update|updates|changes|test|asd+|qwe|\.+|commit|minor|stuff|tmp|done|ok|save|edit|new)\.?$/i.test(e.subject.trim()) || e.subject.trim().length < 8);
  const huge = entries.filter((e) => e.changed > 1000);
  const aiTrailer = entries.filter((e) => /Co-Authored-By:.*(Claude|Copilot|Cursor|Codex|Gemini|Devin|Windsurf|noreply@anthropic|aider)|Generated with \[?(Claude|Cursor|Copilot)/i.test(e.body));
  const sizes = entries.map((e) => e.changed).sort((a, b) => a - b);
  const authors = {};
  for (const e of entries) authors[e.an] = (authors[e.an] || 0) + 1;
  let merges = 0, branches = 0, tags = 0, total = 0;
  try { merges = +run("git", ["rev-list", "--merges", "--count", "HEAD"]).trim(); } catch {}
  try { total = +run("git", ["rev-list", "--count", "HEAD"]).trim(); } catch {}
  try { branches = run("git", ["branch", "-a"]).split("\n").filter(Boolean).length; } catch {}
  try { tags = run("git", ["tag"]).split("\n").filter(Boolean).length; } catch {}
  const pct = (x) => (n ? Math.round((x / n) * 100) : 0);
  out.commits = {
    analyzed: n, totalInRepo: total, merges, branches, tags,
    authors: Object.entries(authors).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([a, c]) => `${a} (${c})`),
    firstDate: entries.at(-1)?.date, lastDate: entries[0]?.date,
    conventionalPct: pct(conventional),
    lowInformationPct: pct(lowInfo.length), lowInformationSamples: lowInfo.slice(0, 8).map((e) => `${e.hash.slice(0, 7)} "${e.subject}"`),
    hugeCommitPct: pct(huge.length), hugeCommitSamples: huge.slice(0, 5).map((e) => `${e.hash.slice(0, 7)} ${e.changed} lines "${e.subject.slice(0, 60)}"`),
    medianLinesChanged: sizes[Math.floor(sizes.length / 2)] || 0,
    p90LinesChanged: sizes[Math.floor(sizes.length * 0.9)] || 0,
    aiCoauthoredPct: pct(aiTrailer.length),
    directToDefaultBranchLikely: merges === 0 && n > 20,
  };
} catch { out.notes.push("not a git repository or git unavailable — commit metrics not measured"); }

try {
  const raw = run("gh", ["pr", "list", "--state", "all", "--limit", "100", "--json", "number,title,body,additions,deletions,reviews,createdAt,mergedAt,state,comments"]);
  const prs = JSON.parse(raw);
  const n = prs.length;
  if (n) {
    const merged = prs.filter((p) => p.mergedAt);
    const hours = merged.map((p) => (new Date(p.mergedAt) - new Date(p.createdAt)) / 36e5).sort((a, b) => a - b);
    const sizes = prs.map((p) => p.additions + p.deletions).sort((a, b) => a - b);
    out.prs = {
      analyzed: n, merged: merged.length,
      withDescriptionPct: Math.round((prs.filter((p) => (p.body || "").trim().length > 40).length / n) * 100),
      withReviewPct: Math.round((prs.filter((p) => (p.reviews || []).length > 0).length / n) * 100),
      selfMergedWithoutReviewPct: Math.round((merged.filter((p) => !(p.reviews || []).length).length / (merged.length || 1)) * 100),
      medianSize: sizes[Math.floor(n / 2)], p90Size: sizes[Math.floor(n * 0.9)],
      over400LinesPct: Math.round((prs.filter((p) => p.additions + p.deletions > 400).length / n) * 100),
      medianHoursToMerge: hours.length ? +hours[Math.floor(hours.length / 2)].toFixed(1) : null,
    };
  } else out.prs = { analyzed: 0 };
} catch { out.notes.push("gh CLI unavailable/unauthenticated or no GitHub remote — PR metrics not measured"); }

console.log(JSON.stringify(out, null, 2));
