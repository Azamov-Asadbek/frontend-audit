#!/usr/bin/env node
// frontend-audit — turn raw tool outputs into one compact JSON summary.
// Usage: node summarize_tools.mjs <outDir>
// Reads (all optional): oxlint.json, jscpd/jscpd-report.json, knip.json, audit.json, tsc.txt,
// impeccable.json, react-doctor.txt, build.txt, osv.json, bundle.json, lighthouse.json
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] || ".");
const rd = (f) => { try { return fs.readFileSync(path.join(dir, f), "utf8"); } catch { return null; } };
const js = (f) => { const s = rd(f); if (s == null) return null; try { return JSON.parse(s); } catch { return { _unparsable: true, head: s.slice(0, 300) }; } };
const S = {};
const NM = (why) => ({ measured: false, reason: why });

// oxlint
const ox = js("oxlint.json");
if (ox?.diagnostics) {
  const by = {}; const sev = { error: 0, warning: 0 };
  for (const d of ox.diagnostics) { by[d.code] = (by[d.code] || 0) + 1; sev[d.severity] = (sev[d.severity] || 0) + 1; }
  S.oxlint = { measured: true, files: ox.number_of_files, rules: ox.number_of_rules, total: ox.diagnostics.length, ...sev,
    topRules: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([r, n]) => `${r} ×${n}`),
    samples: ox.diagnostics.filter((d) => d.severity === "error").slice(0, 10).map((d) => `${d.filename}:${d.labels?.[0]?.span?.line ?? "?"} ${d.code} — ${d.message}`) };
} else S.oxlint = NM("oxlint.json missing");

// jscpd
const cp = js("jscpd/jscpd-report.json");
if (cp?.statistics) {
  const t = cp.statistics.total;
  S.duplication = { measured: true, percentLines: +t.percentage.toFixed(2), percentTokens: +t.percentageTokens.toFixed(2), clones: t.clones, duplicatedLines: t.duplicatedLines,
    topClones: (cp.duplicates || []).sort((a, b) => b.lines - a.lines).slice(0, 8).map((d) => `${d.lines} lines: ${d.firstFile.name}:${d.firstFile.start} ↔ ${d.secondFile.name}:${d.secondFile.start}`) };
} else S.duplication = NM("jscpd report missing");

// knip
const kn = js("knip.json");
if (kn?.issues) {
  const keys = ["files", "dependencies", "devDependencies", "unlisted", "unresolved", "exports", "types", "enumMembers", "duplicates", "binaries"];
  const c = Object.fromEntries(keys.map((k) => [k, 0]));
  const samples = [];
  for (const i of kn.issues) for (const k of keys) { const v = i[k]; const n = Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : 0; c[k] += n; if (n && samples.length < 12) samples.push(`${i.file}: ${k} ${(Array.isArray(v) ? v : Object.values(v)).slice(0, 3).map((x) => x.name || x.symbol || x).join(", ")}`); }
  if (Array.isArray(kn.files)) c.files += kn.files.length;
  S.deadCode = { measured: true, unusedFiles: c.files, unusedExports: c.exports + c.types, unusedDependencies: c.dependencies + c.devDependencies, unlistedDependencies: c.unlisted, unresolvedImports: c.unresolved, samples };
} else S.deadCode = NM(kn?._unparsable ? "knip output unparsable" : "knip.json missing (needs installed deps)");

// package-manager audit (npm / pnpm / bun)
const au = js("audit.json");
if (au?.metadata?.vulnerabilities) {
  const list = [];
  if (au.vulnerabilities) for (const [n, v] of Object.entries(au.vulnerabilities)) for (const via of v.via || []) if (typeof via === "object") list.push({ pkg: n, severity: via.severity, title: via.title, url: via.url, range: via.range });
  if (au.advisories) for (const a of Object.values(au.advisories)) list.push({ pkg: a.module_name, severity: a.severity, title: a.title, url: a.url, range: a.vulnerable_versions, cves: a.cves });
  const order = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
  S.audit = { measured: true, counts: au.metadata.vulnerabilities, top: list.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 15).map((v) => `${v.severity.toUpperCase()} ${v.pkg} ${v.range || ""} — ${v.title} ${v.url || ""}`) };
} else S.audit = NM(au?._unparsable ? "audit output unparsable (yarn/bun NDJSON?) — read audit.json manually" : "audit.json missing");

// tsc
const tsc = rd("tsc.txt");
if (tsc != null) { const errs = tsc.split("\n").filter((l) => /error TS\d+/.test(l)); S.typecheck = { measured: true, errors: errs.length, samples: errs.slice(0, 8) }; }
else S.typecheck = NM("tsc.txt missing");

// impeccable detect
const im = js("impeccable.json");
if (Array.isArray(im)) { const by = {}; for (const f of im) by[f.antipattern || f.rule || f.id || "finding"] = (by[f.antipattern || f.rule || f.id || "finding"] || 0) + 1; S.impeccableDetect = { measured: true, findings: im.length, byRule: by, samples: im.slice(0, 8).map((f) => `${f.file || ""}:${f.line || ""} [${f.severity || ""}] ${f.antipattern || f.rule || f.id || ""} — ${f.snippet || f.name || f.message || ""}`.trim()) }; }
else if (im && !im._unparsable) S.impeccableDetect = { measured: true, raw: JSON.stringify(im).slice(0, 600) };
else S.impeccableDetect = NM("impeccable.json missing (no consent or tool failed)");

// react-doctor (text)
const rdoc = rd("react-doctor.txt");
if (rdoc) {
  const score = rdoc.match(/Score:?\s*(\d{1,3})/i)?.[1];
  const cats = [...rdoc.matchAll(/^(Performance|Security|Bugs|Accessibility|Architecture|Correctness|Dead code|Bundle size)[^:\n]*:\s*(.+)$/gim)].map((m) => `${m[1]}: ${m[2].trim()}`);
  S.reactDoctor = { measured: true, score: score ? +score : "unavailable (score API unreachable)", categories: cats };
} else S.reactDoctor = NM("react-doctor.txt missing");

// build
const build = rd("build.txt");
S.build = build == null ? NM("build not run") : { measured: true, succeeded: !/(Failed to compile|Build failed|error TS\d+|ELIFECYCLE|Command failed|Error:)/i.test(build) || /Compiled successfully|✓ Generating static pages|built in/i.test(build), tail: build.split("\n").filter(Boolean).slice(-12) };

for (const [k, f] of [["osv", "osv.json"], ["bundle", "bundle.json"]]) { const v = js(f); S[k] = v || NM(`${f} missing`); }

const lh = js("lighthouse.json");
S.lighthouse = lh?.categories ? { measured: true, url: lh.finalDisplayedUrl || lh.finalUrl, scores: Object.fromEntries(Object.entries(lh.categories).map(([k, v]) => [k, Math.round((v.score ?? 0) * 100)])),
  lcpMs: Math.round(lh.audits?.["largest-contentful-paint"]?.numericValue || 0), cls: +(lh.audits?.["cumulative-layout-shift"]?.numericValue || 0).toFixed(3), tbtMs: Math.round(lh.audits?.["total-blocking-time"]?.numericValue || 0) } : NM("lighthouse.json missing (no Chrome or app not running)");

console.log(JSON.stringify(S, null, 2));
