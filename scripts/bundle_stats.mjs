#!/usr/bin/env node
// frontend-audit — client bundle size report from build output (run AFTER build).
// Supports Next.js (.next/static), Vite (dist/assets), CRA (build/static/js).
// Usage: node bundle_stats.mjs <repoPath>
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = path.resolve(process.argv[2] || ".");
const candidates = [".next/static", "dist/assets", "dist", "build/static/js", "out/_next/static"].map((d) => path.join(root, d)).filter((d) => fs.existsSync(d));
if (!candidates.length) { console.log(JSON.stringify({ measured: false, reason: "no build output found (.next/static, dist, build) — run the build first" })); process.exit(0); }

const dir = candidates[0];
const js = [], css = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(e.name) || /\.css$/.test(e.name)) {
      const buf = fs.readFileSync(p);
      const item = { file: path.relative(root, p), kb: +(buf.length / 1024).toFixed(1), gzipKb: +(zlib.gzipSync(buf, { level: 9 }).length / 1024).toFixed(1) };
      (/\.css$/.test(e.name) ? css : js).push(item);
    }
  }
})(dir);

const sum = (a, k) => +a.reduce((s, x) => s + x[k], 0).toFixed(1);
js.sort((a, b) => b.gzipKb - a.gzipKb);
const secretHits = [];
for (const f of js.slice(0, 400)) {
  const s = fs.readFileSync(path.join(root, f.file), "utf8");
  const m = s.match(/(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{16,}|sk-(?:proj-)?[A-Za-z0-9_-]{24,}|ghp_[A-Za-z0-9]{30,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|service_role)/);
  if (m) secretHits.push(`${f.file}: ${m[0].slice(0, 12)}…`);
}
const sourceMaps = (() => { let n = 0; (function w(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) w(p); else if (e.name.endsWith(".js.map")) n++; } })(dir); return n; })();

console.log(JSON.stringify({
  measured: true, outputDir: path.relative(root, dir),
  jsFiles: js.length, totalJsKb: sum(js, "kb"), totalJsGzipKb: sum(js, "gzipKb"),
  totalCssGzipKb: sum(css, "gzipKb"),
  largestChunks: js.slice(0, 10),
  chunksOver100KbGzip: js.filter((x) => x.gzipKb > 100).length,
  publicSourceMaps: sourceMaps,
  secretsInClientBundle: secretHits,
  note: "Totals are all emitted chunks, not per-route First Load JS. Use the framework build log for per-route numbers.",
}, null, 2));
