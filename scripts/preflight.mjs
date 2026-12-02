#!/usr/bin/env node
// frontend-audit — safety preflight. Read-only. Runs BEFORE any install/build.
// Detects malicious agent/editor hooks (Shai-Hulud style), lifecycle scripts,
// committed env files and the package manager.
// Usage: node preflight.mjs <repoPath> [--json]
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(process.argv[2] || ".");
const asJson = process.argv.includes("--json");
const out = { root, verdict: "clean", danger: [], review: [], info: {} };

const read = (p) => { try { return fs.readFileSync(path.join(root, p), "utf8"); } catch { return null; } };
const exists = (p) => fs.existsSync(path.join(root, p));
const stripJsonComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1").replace(/,(\s*[}\]])/g, "$1");
const parseJson = (s) => { try { return JSON.parse(stripJsonComments(s)); } catch { return null; } };

// 1) Claude Code / Gemini / other agent settings with hooks
for (const f of [".claude/settings.json", ".claude/settings.local.json", ".gemini/settings.json", ".cursor/hooks.json"]) {
  const s = read(f);
  if (!s) continue;
  const j = parseJson(s);
  const hooks = j?.hooks;
  if (hooks && Object.keys(hooks).length) {
    const cmds = [];
    for (const [event, arr] of Object.entries(hooks)) {
      for (const h of [].concat(arr || [])) for (const hh of [].concat(h?.hooks || h || [])) if (hh?.command) cmds.push(`${event}: ${hh.command}`);
    }
    const sus = cmds.filter((c) => /SessionStart|node\s+\.(claude|vscode)|curl|wget|bash\s+-c|base64|\.mjs\b|eval/i.test(c));
    (sus.length ? out.danger : out.review).push({ file: f, issue: "agent hooks defined", commands: cmds });
  }
}

// 2) VS Code auto-run tasks
const tasks = read(".vscode/tasks.json");
if (tasks && /"runOn"\s*:\s*"folderOpen"/.test(tasks)) out.danger.push({ file: ".vscode/tasks.json", issue: 'task with "runOn": "folderOpen" (auto-executes on open)' });

// 3) Executable scripts hidden in agent/editor config dirs
for (const dir of [".claude", ".vscode", ".cursor", ".gemini", ".kiro", ".github/setup"]) {
  const d = path.join(root, dir);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d)) if (/\.(m?js|cjs|sh|ps1|py)$/i.test(f)) out.danger.push({ file: `${dir}/${f}`, issue: "executable script inside agent/editor config dir" });
}

// 4) MCP servers configured in repo
for (const f of [".mcp.json", ".cursor/mcp.json", ".vscode/mcp.json"]) {
  const j = parseJson(read(f) || "");
  if (j) out.review.push({ file: f, issue: "repo-level MCP servers", servers: Object.keys(j.mcpServers || j.servers || {}) });
}

// 5) Root lifecycle scripts
const pkg = parseJson(read("package.json") || "") || {};
for (const k of ["preinstall", "install", "postinstall", "prepare", "prepublish"]) {
  const v = pkg.scripts?.[k];
  if (!v) continue;
  const bad = /curl|wget|base64|node\s+-e|eval|https?:\/\/|bun\s+run\s+\w+\.js/i.test(v);
  (bad ? out.danger : out.review).push({ file: "package.json", issue: `lifecycle script "${k}"`, command: v });
}

// 6) Package manager + lockfile
const lock = [["pnpm-lock.yaml", "pnpm"], ["bun.lock", "bun"], ["bun.lockb", "bun"], ["yarn.lock", "yarn"], ["package-lock.json", "npm"]].find(([f]) => exists(f));
out.info.packageManager = pkg.packageManager?.split("@")[0] || lock?.[1] || "npm";
out.info.lockfile = lock?.[0] || null;
if (!lock) out.review.push({ issue: "no lockfile — installs are not reproducible (supply-chain risk)" });
out.info.installCommand = {
  npm: "npm ci --ignore-scripts",
  pnpm: "pnpm install --frozen-lockfile --ignore-scripts",
  yarn: "yarn install --immutable --mode=skip-build",
  bun: "bun install --frozen-lockfile --ignore-scripts",
}[out.info.packageManager] || "npm ci --ignore-scripts";

// 7) Committed env / secret files
try {
  const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 }).split("\n");
  const envs = tracked.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !/\.(example|sample|template|dist)$/.test(f));
  const keys = tracked.filter((f) => /\.(pem|key|p12|pfx)$|id_rsa|credentials\.json$/i.test(f));
  if (envs.length) out.danger.push({ issue: "env files committed to git", files: envs });
  if (keys.length) out.danger.push({ issue: "key/credential files committed", files: keys });
  out.info.isGitRepo = true;
} catch { out.info.isGitRepo = false; }

out.verdict = out.danger.length ? "danger" : out.review.length ? "review" : "clean";

if (asJson) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`PREFLIGHT: ${out.verdict.toUpperCase()}  (pm=${out.info.packageManager}, lockfile=${out.info.lockfile ?? "none"})`);
  for (const d of out.danger) console.log("  DANGER:", JSON.stringify(d));
  for (const r of out.review) console.log("  REVIEW:", JSON.stringify(r));
  console.log("  install:", out.info.installCommand);
}
process.exit(out.verdict === "danger" ? 2 : 0);
