#!/usr/bin/env node
// frontend-audit — query OSV.dev for known vulnerabilities in installed framework-critical packages
// and every direct dependency. Needs Node 18+ (global fetch) and network access to api.osv.dev.
// Usage: node osv_check.mjs <repoPath>
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || ".");
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), "utf8")); } catch { return null; } };
const pkg = readJson("package.json") || {};
const names = new Set([...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.devDependencies || {}),
  "react-server-dom-webpack", "react-server-dom-turbopack", "react-server-dom-parcel", "sharp", "@next/swc-linux-x64-gnu", "postcss", "vite", "esbuild"]);

const queries = [];
for (const n of names) {
  const installed = readJson(`node_modules/${n}/package.json`)?.version;
  let version = installed;
  let source = "installed";
  if (!version) {
    const declared = (pkg.dependencies || {})[n] || (pkg.devDependencies || {})[n];
    const m = declared && declared.match(/\d+\.\d+\.\d+[\w.-]*/);
    if (!m) continue;
    version = m[0]; source = "declared-min (approximate: install deps for exact results)";
  }
  queries.push({ name: n, version, source });
}

try {
  const res = await fetch("https://api.osv.dev/v1/querybatch", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ queries: queries.map((q) => ({ package: { name: q.name, ecosystem: "npm" }, version: q.version })) }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const findings = [];
  const ids = new Set();
  data.results.forEach((r, i) => { for (const v of r.vulns || []) { findings.push({ package: queries[i].name, version: queries[i].version, versionSource: queries[i].source, id: v.id }); ids.add(v.id); } });
  // Enrich with summary/severity/aliases (bounded)
  const details = {};
  for (const id of [...ids].slice(0, 60)) {
    try {
      const d = await (await fetch(`https://api.osv.dev/v1/vulns/${id}`, { signal: AbortSignal.timeout(15000) })).json();
      details[id] = { summary: d.summary, aliases: d.aliases, severity: d.database_specific?.severity || d.severity?.[0]?.score, published: d.published };
    } catch {}
  }
  console.log(JSON.stringify({ measured: true, queried: queries.length, vulnerable: findings.map((f) => ({ ...f, ...details[f.id] })) }, null, 2));
} catch (e) {
  console.log(JSON.stringify({ measured: false, reason: `OSV API unreachable (${e.message}). Fall back to the package manager audit + web research.` }));
}
