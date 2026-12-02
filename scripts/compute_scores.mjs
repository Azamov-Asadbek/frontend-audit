#!/usr/bin/env node
// frontend-audit — deterministic headline score calculator. Never compute headline scores by hand.
// Usage: node compute_scores.mjs scores.json
// scores.json example:
// { "security": 4, "codeQuality": 6.5, "typesLint": 7, "testing": 3, "performance": 6,
//   "uiux": 7.5, "accessibility": 6, "dependencies": 5, "logic": 7, "dx": 6,
//   "commits": 7, "prs": null }
// Use null for "not measured". uiux must be 5 when UI skills were declined (by rule).
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import fs from "node:fs";

const s = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const W = { security: 20, codeQuality: 15, typesLint: 10, testing: 10, performance: 10, uiux: 10, accessibility: 8, dependencies: 7, logic: 5, dx: 5 };
const r1 = (x) => Math.round(x * 10) / 10;

function weighted(parts) {
  const used = parts.filter(([v]) => typeof v === "number");
  const wsum = used.reduce((a, [, w]) => a + w, 0);
  if (!wsum) return { value: null, formula: "n/a" };
  const total = used.reduce((a, [v, w]) => a + v * w, 0);
  const excluded = parts.length - used.length;
  return { value: r1(total / wsum), formula: `${used.map(([v, w]) => `${v}×${w}`).join(" + ")} = ${r1(total)} / ${r1(wsum * 100) / 100}${excluded ? ` (renormalized, ${excluded} part(s) n/a)` : ""}` };
}

for (const k of Object.keys(W)) if (!(k in s)) { console.error(`missing key: ${k} (use null if not measured)`); process.exit(1); }

const project = weighted(Object.entries(W).map(([k, w]) => [s[k], w]));
const code = weighted([[s.codeQuality, 15], [s.typesLint, 10], [s.logic, 5], [s.testing, 10], [s.performance, 5]]);
const craftParts = [s.codeQuality, s.typesLint, s.logic, s.security].filter((x) => typeof x === "number");
const craft = craftParts.length ? r1(craftParts.reduce((a, b) => a + b, 0) / craftParts.length) : null;
const developer = weighted([[craft, 0.5], [s.testing, 0.15], [s.commits ?? null, 0.2], [s.prs ?? null, 0.15]]);
const level = (x) => x == null ? "n/a" : x >= 9 ? "Staff / Principal" : x >= 8 ? "Senior" : x >= 6.5 ? "Strong Middle" : x >= 5 ? "Middle" : x >= 3.5 ? "Junior+" : "Junior";

console.log(JSON.stringify({
  project: project.value, code: code.value, developer: developer.value, developerLevel: level(developer.value), craft,
  formulas: { project: project.formula, code: code.formula, developer: `Craft ${craft}×0.5, Tests ×0.15, Commits ×0.2, PRs ×0.15 → ${developer.formula}` },
}, null, 2));
