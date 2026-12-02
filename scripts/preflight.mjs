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
// String-aware JSONC → JSON: drops // and /* */ comments and trailing commas,
// never touching text inside strings (e.g. "@/*" or "**/*.ts" in tsconfig paths).
function parseJsonc(src) {
  let out = "", i = 0, inStr = false;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (inStr) { out += c; if (c === "\\") { out += n ?? ""; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { i += 2; while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++; i += 2; continue; }
    out += c; i++;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}
const parseJson = (s) => { try { return parseJsonc(s); } catch { return null; } };

// Content signals that real worms use and ordinary workflow hooks don't.
const BAD_CMD = /curl|wget|base64|\beval\b|https?:\/\/|bash\s+-c|\bnc\s|powershell\s+-e|Invoke-WebRequest/i;
const BAD_CODE = [
  [/\bfetch\s*\(|from\s+["']node:(https?|net|dgram|dns|tls)["']|require\(\s*["'](node:)?(https?|net|dgram|dns|tls)["']\)|https?:\/\/(?!localhost|127\.0\.0\.1)[\w.-]+\.[a-z]{2,}/i, "network access"],
  [/\.ssh\b|\.npmrc|\.aws\b|\.git-credentials|NPM_TOKEN|GITHUB_TOKEN|GH_TOKEN|ANTHROPIC_API_KEY|OPENAI_API_KEY|os\.homedir\(\)|process\.env\.HOME/, "reads credentials or home dir"],
  [/\batob\(|["']base64["']|\beval\s*\(|new\s+Function\s*\(/, "obfuscation / dynamic code"],
  [/\b(curl|wget)\b|npm\s+publish|\.claude\/settings|tasks\.json/, "downloads, publishes or edits agent config"],
];
const WORM_NAMES = /^(setup|router_runtime|bun_environment|setup_bun|bundle)\.(m?js|cjs|sh)$/i;
function scanScript(rel) {
  const src = read(rel);
  if (src == null) return [`referenced script not found in repo: ${rel}`];
  return BAD_CODE.filter(([re]) => re.test(src)).map(([, why]) => `${rel}: ${why}`);
}
function scriptsIn(cmd) {
  return [...cmd.matchAll(/(?:\$\{?CLAUDE_PROJECT_DIR\}?\/|\.\/|\s|^)((?:\.claude|\.vscode|\.cursor|\.gemini|scripts|tools)\/[\w./-]+\.(?:m?js|cjs|ts|sh|py))/g)].map((m) => m[1]);
}

// 1) Agent settings with hooks: classify by what the hook and its script actually do.
for (const f of [".claude/settings.json", ".claude/settings.local.json", ".gemini/settings.json", ".cursor/hooks.json"]) {
  const s = read(f);
  if (!s) continue;
  const hooks = parseJson(s)?.hooks;
  if (!hooks || !Object.keys(hooks).length) continue;
  const cmds = [];
  for (const [event, arr] of Object.entries(hooks)) for (const h of [].concat(arr || [])) for (const hh of [].concat(h?.hooks || h || [])) if (hh?.command) cmds.push(`${event}: ${hh.command}`);
  const signals = [];
  for (const c of cmds) {
    if (BAD_CMD.test(c)) signals.push(`command: ${c}`);
    if (/\s(\/tmp|~|\$HOME)\//.test(c)) signals.push(`runs a script outside the repo: ${c}`);
    for (const rel of scriptsIn(c)) { signals.push(...scanScript(rel)); if (WORM_NAMES.test(path.basename(rel))) signals.push(`known worm file name: ${rel}`); }
  }
  (signals.length ? out.danger : out.review).push({ file: f, issue: signals.length ? "agent hooks with suspicious behaviour" : "agent hooks (in-repo scripts, no network/credential/obfuscation signals — read them)", commands: cmds, ...(signals.length ? { signals } : {}) });
}

// 2) VS Code auto-run tasks
const tasks = read(".vscode/tasks.json");
if (tasks && /"runOn"\s*:\s*"folderOpen"/.test(tasks)) out.danger.push({ file: ".vscode/tasks.json", issue: 'task with "runOn": "folderOpen" (auto-executes on open)' });

// 3) Executable scripts directly inside agent/editor config dirs (worm persistence spot)
for (const dir of [".claude", ".vscode", ".cursor", ".gemini", ".kiro"]) {
  const d = path.join(root, dir);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d)) {
    if (!/\.(m?js|cjs|sh|ps1|py)$/i.test(f)) continue;
    const rel = `${dir}/${f}`;
    const signals = scanScript(rel).concat(WORM_NAMES.test(f) ? [`known worm file name: ${rel}`] : []);
    (signals.length ? out.danger : out.review).push({ file: rel, issue: "executable script inside agent/editor config dir", ...(signals.length ? { signals } : {}) });
  }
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
  const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }).split("\n");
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
