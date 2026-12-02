#!/usr/bin/env node
// frontend-audit — static metrics collector (zero dependencies, read-only).
// Usage: node collect_metrics.mjs <repoPath> [--out metrics.json]
// Every number is a HEURISTIC with file:line evidence. Verify before reporting.
// Author: Asadbek Azamov — https://asadbekazamov.uz — MIT

import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || ".");
const outIdx = process.argv.indexOf("--out");
const outFile = outIdx > -1 ? process.argv[outIdx + 1] : null;

const IGNORE_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", "out", "coverage", ".turbo", ".vercel", ".output", ".nuxt", "storybook-static", ".cache", "public", "vendor", "generated", "__generated__", ".svelte-kit", "android", "ios"]);
const CODE_EXT = /\.(tsx?|jsx?|mjs|cjs)$/;
const STYLE_EXT = /\.(css|scss|sass|less)$/;
const isTest = (f) => /(\.|\/)(test|spec|stories|e2e|cy)\.[tj]sx?$|\/(__tests__|__mocks__|tests?|e2e|cypress|playwright)\//.test(f);
const isGenerated = (f) => /\.d\.ts$|\.gen\.|generated|\.min\.js$/.test(f);

const files = [];
(function walk(dir) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.name.startsWith(".") && ![".storybook", ".github"].includes(e.name)) { if (e.isDirectory()) continue; }
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!IGNORE_DIRS.has(e.name)) walk(p); }
    else if (CODE_EXT.test(e.name) || STYLE_EXT.test(e.name)) files.push(path.relative(root, p).split(path.sep).join("/"));
  }
})(root);

const readF = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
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
const readJson = (f) => { try { return parseJsonc(readF(f)); } catch { return null; } };
const exists = (f) => fs.existsSync(path.join(root, f));
const firstExisting = (...fs_) => fs_.find(exists) || null;

// Strip comments (keep line structure) so type/security regexes don't hit comments.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:\\"'`])\/\/[^\n]*/g, (m, p1) => p1 + " ".repeat(m.length - p1.length));
}
const lineOf = (src, idx) => src.slice(0, idx).split("\n").length;

const M = {
  meta: { root, generatedAt: new Date().toISOString(), tool: "frontend-audit/collect_metrics 1.0.0" },
  stack: {}, size: {}, types: {}, lint: {}, structure: {}, react: {}, security: {}, next: {}, perf: {}, tests: {}, dx: {}, seo: {}, i18n: {}, ai: {},
};
const ev = (bucket, key, f, line, text) => {
  bucket[key] ??= { count: 0, samples: [] };
  bucket[key].count++;
  if (bucket[key].samples.length < 12) bucket[key].samples.push(`${f}:${line}${text ? "  " + text.trim().slice(0, 110) : ""}`);
};

// ---------- stack ----------
const pkg = readJson("package.json") || {};
const deps = { ...(pkg.dependencies || {}) };
const devDeps = { ...(pkg.devDependencies || {}) };
const all = { ...deps, ...devDeps };
const installed = (n) => readJson(`node_modules/${n}/package.json`)?.version || null;
const ver = (n) => (all[n] ? { declared: all[n], installed: installed(n) } : null);
M.stack = {
  name: pkg.name || path.basename(root),
  next: ver("next"), react: ver("react"), reactDom: ver("react-dom"), typescript: ver("typescript"), vite: ver("vite"),
  reactServerDom: ["react-server-dom-webpack", "react-server-dom-turbopack", "react-server-dom-parcel"].map((n) => installed(n) && `${n}@${installed(n)}`).filter(Boolean),
  router: exists("app") || exists("src/app") ? "app" : exists("pages") || exists("src/pages") ? "pages" : null,
  uiLibraries: Object.keys(all).filter((d) => /^(@radix-ui|@mui\/|antd$|@chakra-ui|@mantine|@headlessui|tailwindcss$|styled-components$|@emotion\/react|framer-motion$|motion$|@heroui|@nextui-org|react-bootstrap$|daisyui$|@ark-ui|react-aria|@base-ui|lucide-react$|react-icons$|@tanstack\/react-(query|table)|zustand$|@reduxjs|jotai$|swr$|react-hook-form$|zod$)/.test(d)).map((d) => `${d}@${all[d]}`),
  shadcn: exists("components.json"),
  reactCompiler: !!all["babel-plugin-react-compiler"] || /reactCompiler\s*:\s*true/.test(readF(firstExisting("next.config.ts", "next.config.mjs", "next.config.js") || "")),
  depsCount: Object.keys(deps).length, devDepsCount: Object.keys(devDeps).length,
  packageManager: pkg.packageManager || null, engines: pkg.engines || null,
};
const HEAVY = { moment: "date-fns/dayjs/Temporal", lodash: "lodash-es or native", jquery: "native DOM", "aws-sdk": "@aws-sdk/* v3 modular", "core-js": "targeted polyfills", "@fortawesome/fontawesome-free": "per-icon imports", "firebase": "modular imports only", "chart.js": "lazy-load", "three": "lazy-load", "monaco-editor": "lazy-load", "pdfjs-dist": "lazy-load", "@mui/icons-material": "path imports", "xlsx": "lazy-load", "highlight.js": "lazy-load / shiki on server" };
M.perf.heavyDeps = Object.keys(deps).filter((d) => HEAVY[d]).map((d) => `${d} → ${HEAVY[d]}`);

// ---------- per-file scan ----------
const srcFiles = files.filter((f) => CODE_EXT.test(f) && !isGenerated(f));
const prodFiles = srcFiles.filter((f) => !isTest(f) && !/(^|\/)(scripts|config)\//.test(f) && !/\.config\.[cm]?[jt]s$/.test(f));
const testFiles = srcFiles.filter(isTest);
const styleFiles = files.filter((f) => STYLE_EXT.test(f));
let loc = 0;
const bigFiles = [];
const classNameMap = new Map();
const fnDefs = new Map();
const compBasenames = new Map();
const COMMON_FN = new Set(["default", "Page", "Layout", "RootLayout", "Loading", "Error", "NotFound", "GET", "POST", "PUT", "PATCH", "DELETE", "generateMetadata", "generateStaticParams", "middleware", "proxy", "handler", "Template", "Providers", "Provider", "Home", "App", "cn", "config", "loader", "action", "meta", "links", "Wrapper", "Icon", "render", "setup", "main", "init", "Image", "alt", "size", "contentType", "revalidate", "dynamic", "runtime", "viewport", "sitemap", "robots", "manifest"]);

const buttonComp = srcFiles.find((f) => /(^|\/)(ui\/)?button\.(t|j)sx$/i.test(f));
const clientFiles = [];
const serverActionFiles = [];
const routeHandlers = [];
let jsxTextNodes = 0;

for (const f of prodFiles) {
  const raw = readF(f);
  const src = stripComments(raw);
  const lines = raw.split("\n").length;
  loc += lines;
  const isTsx = /\.(t|j)sx$/.test(f);
  const isTs = /\.tsx?$/.test(f);
  if (lines > 300) bigFiles.push({ file: f, lines });
  const firstLines = raw.slice(0, 300);
  if (/^\s*["']use client["']/m.test(firstLines)) clientFiles.push(f);
  if (/^\s*["']use server["']/m.test(firstLines)) serverActionFiles.push(f);
  if (/(^|\/)app\/.*\/route\.[tj]s$/.test(f) || /(^|\/)pages\/api\//.test(f)) routeHandlers.push(f);

  const scan = (bucket, key, re, s = src) => { for (const m of s.matchAll(re)) ev(bucket, key, f, lineOf(s, m.index), raw.split("\n")[lineOf(s, m.index) - 1]); };

  // ---- types ----
  if (isTs) {
    scan(M.types, "any", /(?::\s*any\b(?!\w))|(?:\bas\s+any\b)|(?:<any>)|(?:\bany\[\])|(?:<any\s*[,>])|(?:,\s*any\s*>)|(?:Record<[^>]+,\s*any>)/g);
    scan(M.types, "asUnknownAs", /\bas\s+unknown\s+as\b/g);
    scan(M.types, "nonNullAssertion", /[\w)\]]!(?=\.|\)|;|,|\[)(?!=)/g);
  }
  scan(M.types, "tsIgnore", /@ts-ignore/g, raw);
  scan(M.types, "tsExpectError", /@ts-expect-error/g, raw);
  scan(M.types, "tsNocheck", /@ts-nocheck/g, raw);
  scan(M.lint, "lintDisable", /(eslint|oxlint|biome-ignore)[- ]disable|biome-ignore/g, raw);
  scan(M.lint, "consoleLog", /\bconsole\.(log|debug|info)\s*\(/g);
  scan(M.lint, "todoFixme", /\b(TODO|FIXME|HACK|XXX)\b/g, raw);
  scan(M.lint, "debugger", /\bdebugger\s*;/g);

  // ---- structure / hardcode ----
  if (isTsx) {
    if (buttonComp && f !== buttonComp) scan(M.structure, "rawButtonWhileButtonComponentExists", /<button\b[^>]*className=/g);
    if (!buttonComp) scan(M.structure, "rawStyledButtonNoComponent", /<button\b[^>]*className=/g);
    scan(M.structure, "inlineStyle", /style=\{\{/g);
    scan(M.structure, "tailwindArbitraryColor", /\b(?:bg|text|border|fill|stroke|ring|from|to|via)-\[#[0-9a-fA-F]{3,8}\]/g);
    scan(M.structure, "tailwindArbitraryPx", /-\[\d+(?:\.\d+)?px\]/g);
    for (const m of src.matchAll(/className=(?:"([^"]{30,})"|\{`([^`$]{30,})`\})/g)) {
      const cls = (m[1] || m[2]).trim().split(/\s+/).sort().join(" ");
      if (!classNameMap.has(cls)) classNameMap.set(cls, []);
      classNameMap.get(cls).push(`${f}:${lineOf(src, m.index)}`);
    }
    for (const m of src.matchAll(/>\s*([A-Za-zÀ-ɏЀ-ӿ][^<>{}\n]{2,}?[a-zA-ZЀ-ӿ.!?:])\s*</g)) {
      if (m[1].trim().split(/\s+/).length >= 2 && !/[=();&|?`]|=>|\b(return|if|const|await)\b/.test(m[1])) { jsxTextNodes++; ev(M.i18n, "hardcodedJsxText", f, lineOf(src, m.index), m[1]); }
    }
    scan(M.react, "keyIndex", /key=\{\s*(?:i|idx|index)\s*\}/g);
    scan(M.react, "imgTag", /<img\b/g);
    const useStates = (src.match(/\buseState\s*[<(]/g) || []).length;
    if (useStates >= 8) ev(M.react, "godComponent(>=8 useState)", f, 1, `${useStates} useState`);
    const base = path.basename(f).replace(/\.[tj]sx$/, "");
    if (/^[A-Z]/.test(base)) { if (!compBasenames.has(base)) compBasenames.set(base, []); compBasenames.get(base).push(f); }
  }
  scan(M.structure, "hexColorInCode", /["'`]#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?["'`]|\brgba?\(\s*\d/g);
  scan(M.structure, "hardcodedUrl", /["'`]https?:\/\/(?!www\.w3\.org|schema\.org|json-schema\.org)[^"'`\s]+["'`]/g);
  scan(M.structure, "localhostUrl", /["'`]https?:\/\/(localhost|127\.0\.0\.1)[:/]/g);
  for (const m of src.matchAll(/(?:^|\n)(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|(?:^|\n)(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g)) {
    const name = m[1] || m[2];
    if (!name || COMMON_FN.has(name) || name.length < 4 || /^(on|handle)[A-Z]/.test(name)) continue;
    if (!fnDefs.has(name)) fnDefs.set(name, new Set());
    fnDefs.get(name).add(f);
  }

  // ---- react ----
  scan(M.react, "useEffect", /\buseEffect\s*\(/g);
  for (const m of src.matchAll(/useEffect\s*\(\s*(?:async\s*)?\(\)\s*=>\s*\{([\s\S]{0,600}?)\}\s*,/g)) if (/\bfetch\(|axios\.|\.get\(/.test(m[1])) ev(M.react, "fetchInUseEffect", f, lineOf(src, m.index));
  scan(M.react, "useMemo", /\buseMemo\s*\(/g);
  scan(M.react, "useCallback", /\buseCallback\s*\(/g);
  scan(M.react, "reactMemo", /\b(?:React\.)?memo\s*\(/g);
  scan(M.react, "anchorInternalHref", /<a\s[^>]*href=["']\/[^"']*["']/g);

  // ---- security ----
  for (const m of src.matchAll(/dangerouslySetInnerHTML/g)) ev(M.security, /DOMPurify|sanitize|xss|isomorphic-dompurify|sanitize-html/i.test(raw) ? "dangerouslySetInnerHTML(sanitizer-in-file)" : "dangerouslySetInnerHTML(NO-sanitizer)", f, lineOf(src, m.index), raw.split("\n")[lineOf(src, m.index) - 1]);
  scan(M.security, "innerHTMLAssign", /\.(inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/g);
  scan(M.security, "evalLike", /\beval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*["'`]/g);
  scan(M.security, "javascriptHref", /href=\{?["'`]javascript:/g);
  scan(M.security, "tokenInWebStorage", /(local|session)Storage\.setItem\s*\(\s*["'`][^"'`]*(token|jwt|auth|session|password|secret)/gi);
  scan(M.security, "publicEnvSecretName", /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|PRIVATE|PASSWORD|SERVICE_ROLE|ADMIN)[A-Z0-9_]*/g, raw);
  scan(M.security, "publicEnvKeyName(review)", /(NEXT_PUBLIC|VITE|REACT_APP)_[A-Z0-9_]*(API_KEY|TOKEN)[A-Z0-9_]*/g, raw);
  scan(M.security, "possibleSecretLiteral", /(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{16,}|sk-(?:proj-)?[A-Za-z0-9_-]{24,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})/g, raw);
  scan(M.security, "hardcodedPassword", /(password|passwd|secret|apiKey|api_key)\s*[:=]\s*["'`][^"'`\s]{6,}["'`]/gi);
  if (clientFiles.at(-1) === f) scan(M.security, "serverEnvInClientFile", /process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)[A-Z_]+/g);
  scan(M.security, "targetBlankNoRel(low)", /target=["']_blank["'](?![^>]*rel=)/g);
  scan(M.security, "postMessageStar", /postMessage\([^)]*,\s*["']\*["']\)/g);

  // ---- AI hygiene ----
  scan(M.ai, "placeholderCode", /\/\/\s*\.\.\.\s*(rest|existing|other|more)|\/\/\s*(implement|add) (this|logic|later)|TODO:\s*implement|lorem ipsum/gi, raw);
  scan(M.ai, "mockDataInProd", /\b(?:const|let)\s+(mock|dummy|fake|sample)[A-Z]\w*\s*[:=]/g);
  scan(M.ai, "emojiInCode", /(console\.\w+\([^)]*|\/\/[^\n]*)[\u{1F300}-\u{1FAFF}✅❌✨]/gu, raw);
  scan(M.ai, "exampleDomain", /example\.(com|org)|test@test|john\.?doe/gi);
}

// Styles: hex colors outside custom-property definitions
for (const f of styleFiles) {
  const raw = readF(f);
  raw.split("\n").forEach((l, i) => { if (/#[0-9a-fA-F]{3,8}\b/.test(l) && !/^\s*--[\w-]+\s*:/.test(l)) ev(M.structure, "hexColorInCssOutsideTokens", f, i + 1, l); });
  loc += raw.split("\n").length;
}

// ---------- aggregate ----------
const tsFiles = prodFiles.filter((f) => /\.tsx?$/.test(f)).length;
const kloc = loc / 1000 || 1;
M.size = { prodFiles: prodFiles.length, tsFilesPct: Math.round((tsFiles / (prodFiles.length || 1)) * 100), testFiles: testFiles.length, styleFiles: styleFiles.length, loc, bigFiles: bigFiles.sort((a, b) => b.lines - a.lines).slice(0, 15) };
M.types.anyPerKloc = +(((M.types.any?.count || 0) / kloc).toFixed(2));
M.types.escapeHatchesTotal = ["any", "asUnknownAs", "tsIgnore", "tsExpectError", "tsNocheck"].reduce((s, k) => s + (M.types[k]?.count || 0), 0);

M.structure.duplicatedClassNames = [...classNameMap.entries()].filter(([, v]) => v.length >= 3).sort((a, b) => b[1].length - a[1].length).slice(0, 10).map(([cls, locs]) => ({ times: locs.length, classes: cls.slice(0, 90), at: locs.slice(0, 5) }));
M.structure.duplicateFunctionNames = [...fnDefs.entries()].filter(([, s]) => s.size >= 2).sort((a, b) => b[1].size - a[1].size).slice(0, 15).map(([n, s]) => ({ name: n, files: [...s].slice(0, 5), count: s.size }));
M.structure.duplicateComponentFiles = [...compBasenames.entries()].filter(([, v]) => v.length >= 2 && !/^(index|page|layout)$/i.test(v[0])).map(([n, v]) => ({ name: n, files: v }));
M.structure.buttonComponent = buttonComp || null;

M.react.clientComponents = clientFiles.length;
M.react.clientComponentPct = Math.round((clientFiles.length / (prodFiles.filter((f) => /\.(t|j)sx$/.test(f)).length || 1)) * 100);
M.react.memoTotal = ["useMemo", "useCallback", "reactMemo"].reduce((s, k) => s + (M.react[k]?.count || 0), 0);

// ---------- next.js specifics ----------
const nextCfgFile = firstExisting("next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs");
const nextCfg = nextCfgFile ? readF(nextCfgFile) : "";
const proxyFile = ["middleware.ts", "middleware.js", "src/middleware.ts", "src/middleware.js", "proxy.ts", "proxy.js", "src/proxy.ts", "src/proxy.js"].find(exists);
const headerSources = [nextCfg, proxyFile ? readF(proxyFile) : "", readF("vercel.json"), readF("netlify.toml"), readF("public/_headers"), readF("_headers")].join("\n");
const authRe = /\b(auth|getServerSession|currentUser|getUser|getSession|verifySession|requireUser|requireAuth|clerk|validateRequest|cookies\(\)|headers\(\)|jwtVerify|verifyToken)\b/;
M.next = M.stack.next ? {
  configFile: nextCfgFile,
  flags: {
    productionBrowserSourceMaps: /productionBrowserSourceMaps\s*:\s*true/.test(nextCfg),
    ignoreBuildErrors: /ignoreBuildErrors\s*:\s*true/.test(nextCfg),
    ignoreDuringBuilds: /ignoreDuringBuilds\s*:\s*true/.test(nextCfg),
    dangerouslyAllowSVG: /dangerouslyAllowSVG\s*:\s*true/.test(nextCfg),
    wildcardRemotePattern: /hostname\s*:\s*["'`]\*\*?["'`]/.test(nextCfg),
    domainsLegacy: /images\s*:\s*\{[^}]*domains\s*:/.test(nextCfg),
    poweredByHeaderOff: /poweredByHeader\s*:\s*false/.test(nextCfg),
    cacheComponents: /cacheComponents\s*:\s*true/.test(nextCfg),
  },
  middlewareOrProxy: proxyFile || null,
  middlewareDoesAuth: proxyFile ? authRe.test(readF(proxyFile)) : false,
  securityHeaders: {
    csp: /Content-Security-Policy/i.test(headerSources),
    hsts: /Strict-Transport-Security/i.test(headerSources),
    xFrame: /X-Frame-Options|frame-ancestors/i.test(headerSources),
    xContentType: /X-Content-Type-Options/i.test(headerSources),
    referrer: /Referrer-Policy/i.test(headerSources),
    permissions: /Permissions-Policy/i.test(headerSources),
  },
  serverActionFiles: serverActionFiles.length,
  serverActionFilesWithoutAuthCall: serverActionFiles.filter((f) => !authRe.test(readF(f))),
  routeHandlers: routeHandlers.length,
  routeHandlersWithoutAuthCall: routeHandlers.filter((f) => !authRe.test(readF(f))).slice(0, 20),
  pages: prodFiles.filter((f) => /(^|\/)app\/(.*\/)?page\.[tj]sx?$/.test(f)).length,
  usesNextImage: prodFiles.some((f) => /from\s+["']next\/image["']/.test(readF(f))),
  usesNextFont: prodFiles.some((f) => /from\s+["']next\/font/.test(readF(f))),
  loadingFiles: prodFiles.filter((f) => /\/loading\.[tj]sx$/.test(f)).length,
  errorFiles: prodFiles.filter((f) => /\/(error|global-error)\.[tj]sx$/.test(f)).length,
  notFound: prodFiles.some((f) => /\/not-found\.[tj]sx$/.test(f)),
} : null;

// ---------- perf: heavy static assets ----------
const heavyAssets = [];
let fontFiles = 0;
(function walkPublic(dir) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkPublic(p);
    else {
      const sz = fs.statSync(p).size;
      if (/\.(woff2?|ttf|otf)$/i.test(e.name)) fontFiles++;
      if (/\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|woff2?|ttf|otf|json)$/i.test(e.name) && sz > 250 * 1024) heavyAssets.push({ file: path.relative(root, p), kb: Math.round(sz / 1024) });
    }
  }
})(path.join(root, "public"));
M.perf.heavyPublicAssets = heavyAssets.sort((a, b) => b.kb - a.kb).slice(0, 15);
M.perf.fontFilesInPublic = fontFiles;
M.perf.legacyImageFormats = heavyAssets.filter((a) => /\.(png|jpe?g|gif)$/i.test(a.file)).length;

// ---------- tests ----------
M.tests = {
  files: testFiles.length,
  ratio: +(testFiles.length / (prodFiles.length || 1)).toFixed(2),
  runners: Object.keys(all).filter((d) => /^(vitest|jest|@playwright\/test|playwright|cypress|@testing-library\/react|msw|@storybook\/react|@vitest\/coverage|happy-dom|jsdom|@stryker-mutator\/core)$/.test(d)),
  e2e: testFiles.filter((f) => /e2e|playwright|cypress/.test(f)).length,
  hasTestScript: !!pkg.scripts?.test && !/no test specified/.test(pkg.scripts.test),
  skippedOrFocused: (() => { let n = 0; for (const f of testFiles) n += (readF(f).match(/\b(it|test|describe)\.(skip|only)\(|\bx(it|describe)\(/g) || []).length; return n; })(),
  emptyAssertions: (() => { let n = 0; for (const f of testFiles) { const s = readF(f); const t = (s.match(/\b(it|test)\(/g) || []).length; const e = (s.match(/\bexpect\(/g) || []).length; if (t > 0 && e === 0) n++; } return n; })(),
};

// ---------- DX / tooling ----------
// Resolve tsconfig: follows local/package "extends" and project "references" (Vite: tsconfig.app.json).
function loadTsconfig(rel, depth = 0) {
  const j = readJson(rel);
  if (!j || depth > 5) return { compilerOptions: {} };
  let base = { compilerOptions: {} };
  for (const ext of [].concat(j.extends || [])) {
    const cand = ext.startsWith(".") ? path.posix.join(path.posix.dirname(rel), ext.endsWith(".json") ? ext : ext + ".json") : `node_modules/${ext}${ext.endsWith(".json") ? "" : "/tsconfig.json"}`;
    const b = loadTsconfig(cand, depth + 1);
    base = { ...base, ...b, compilerOptions: { ...base.compilerOptions, ...b.compilerOptions } };
  }
  return { ...base, ...j, compilerOptions: { ...base.compilerOptions, ...(j.compilerOptions || {}) } };
}
let tsconfig = loadTsconfig("tsconfig.json");
const tsRefs = (readJson("tsconfig.json")?.references || []).map((r) => r.path.replace(/^\.\//, "")).map((p) => (p.endsWith(".json") ? p : `${p}/tsconfig.json`));
const appRef = tsRefs.find((p) => /app|src|web|client/.test(p)) || tsRefs[0];
if (appRef) tsconfig = { ...tsconfig, compilerOptions: { ...tsconfig.compilerOptions, ...loadTsconfig(appRef).compilerOptions }, resolvedFrom: appRef };
const co = tsconfig.compilerOptions || {};
const tsMajor = parseInt((M.stack.typescript?.installed || M.stack.typescript?.declared || "0").replace(/^[^\d]*/, ""), 10) || 0;
const ciDir = path.join(root, ".github/workflows");
let ciText = "";
try { for (const f of fs.readdirSync(ciDir)) ciText += readF(`.github/workflows/${f}`); } catch {}
ciText += readF(".gitlab-ci.yml") + readF("bitbucket-pipelines.yml");
M.dx = {
  tsconfig: { file: tsconfig.resolvedFrom || "tsconfig.json", extends: tsconfig.extends || null, strict: co.strict === true || (co.strict === undefined && tsMajor >= 6), strictSource: co.strict !== undefined ? "explicit" : tsMajor >= 6 ? `default (TypeScript ${tsMajor}+ is strict by default)` : "off (not set, TS<6)", noUncheckedIndexedAccess: !!co.noUncheckedIndexedAccess, exactOptionalPropertyTypes: !!co.exactOptionalPropertyTypes, noImplicitOverride: !!co.noImplicitOverride, noFallthroughCasesInSwitch: !!co.noFallthroughCasesInSwitch, allowJs: !!co.allowJs, noImplicitAny: co.noImplicitAny },
  linters: ["oxlint.config.ts", ".oxlintrc.json", "eslint.config.js", "eslint.config.mjs", "eslint.config.ts", ".eslintrc", ".eslintrc.json", ".eslintrc.js", ".eslintrc.cjs", "biome.json", "biome.jsonc"].filter(exists),
  formatter: [".prettierrc", ".prettierrc.json", "prettier.config.js", "prettier.config.mjs", ".prettierrc.js", "biome.json", "dprint.json"].filter(exists),
  gitHooks: [".husky", "lefthook.yml", ".lefthook.yml", ".simple-git-hooks.json"].filter(exists).concat(all["lint-staged"] ? ["lint-staged"] : []),
  ci: { present: ciText.length > 0, lint: /\blint\b|oxlint|eslint|biome/.test(ciText), typecheck: /tsc|typecheck|type-check/.test(ciText), test: /\btest\b|vitest|jest|playwright/.test(ciText), build: /\bbuild\b/.test(ciText), audit: /audit|osv|snyk|socket|codeql/i.test(ciText) },
  depBot: [".github/dependabot.yml", ".github/dependabot.yaml", "renovate.json", ".renovaterc", ".renovaterc.json", ".github/renovate.json"].filter(exists),
  scripts: Object.keys(pkg.scripts || {}),
  readmeLines: readF("README.md").split("\n").length,
  envExample: [".env.example", ".env.sample", ".env.template"].filter(exists),
  nodeVersionPinned: exists(".nvmrc") || exists(".node-version") || !!pkg.engines?.node || !!pkg.volta,
};

// ---------- SEO ----------
const layoutFiles = prodFiles.filter((f) => /(^|\/)app\/(.*\/)?(layout|page)\.[tj]sx?$/.test(f));
M.seo = {
  metadataExports: layoutFiles.filter((f) => /export\s+(const\s+metadata|(async\s+)?function\s+generateMetadata)/.test(readF(f))).length,
  pagesAndLayouts: layoutFiles.length,
  robots: ["app/robots.ts", "src/app/robots.ts", "public/robots.txt", "app/robots.txt", "src/app/robots.txt"].some(exists),
  sitemap: ["app/sitemap.ts", "src/app/sitemap.ts", "public/sitemap.xml", "app/sitemap.xml", "src/app/sitemap.xml"].some(exists) || !!all["next-sitemap"],
  ogImage: files.some((f) => /opengraph-image|twitter-image/.test(f)) || /openGraph/.test(layoutFiles.map(readF).join("")),
  jsonLd: prodFiles.some((f) => /application\/ld\+json/.test(readF(f))),
  htmlLang: prodFiles.some((f) => /<html[^>]*\blang=/.test(readF(f))) || /<html[^>]*\blang=/.test(readF("index.html")),
  viteIndexMeta: exists("index.html") ? { title: /<title>[^<]+<\/title>/.test(readF("index.html")), description: /name=["']description["']/.test(readF("index.html")) } : null,
  helmet: !!(all["react-helmet"] || all["react-helmet-async"]),
};

// ---------- i18n ----------
const i18nLibs = Object.keys(all).filter((d) => /^(next-intl|react-i18next|i18next|next-i18next|@lingui\/|react-intl|@inlang\/paraglide|typesafe-i18n|rosetta|@formatjs)/.test(d));
const localeDirs = ["messages", "locales", "src/messages", "src/locales", "public/locales", "i18n", "src/i18n", "lang", "src/lang"].filter(exists);
M.i18n.libraries = i18nLibs;
M.i18n.localeDirs = localeDirs;
M.i18n.hardcodedJsxTextTotal = jsxTextNodes;
M.i18n.localeFiles = localeDirs.flatMap((d) => { try { return fs.readdirSync(path.join(root, d)).map((x) => `${d}/${x}`); } catch { return []; } }).slice(0, 20);

// ---------- AI agent context ----------
M.ai.agentRuleFiles = ["CLAUDE.md", "AGENTS.md", "GEMINI.md", ".cursorrules", ".windsurfrules", ".github/copilot-instructions.md", ".cursor/rules", ".claude/skills", ".claude/commands", ".agents", "DESIGN.md", ".impeccable.md"].filter(exists);

// ---------- headline summary ----------
const c = (o, k) => o[k]?.count || 0;
M.summary = {
  loc, prodFiles: prodFiles.length, testFiles: testFiles.length,
  any: c(M.types, "any"), anyPerKloc: M.types.anyPerKloc, tsIgnore: c(M.types, "tsIgnore") + c(M.types, "tsNocheck"), lintDisables: c(M.lint, "lintDisable"),
  consoleLogs: c(M.lint, "consoleLog"), todos: c(M.lint, "todoFixme"),
  rawButtonsDespiteComponent: c(M.structure, "rawButtonWhileButtonComponentExists"),
  duplicatedClassNameGroups: M.structure.duplicatedClassNames.length,
  duplicateFunctionNames: M.structure.duplicateFunctionNames.length,
  hardcodedColors: c(M.structure, "hexColorInCode") + c(M.structure, "hexColorInCssOutsideTokens") + c(M.structure, "tailwindArbitraryColor"),
  hardcodedUrls: c(M.structure, "hardcodedUrl"),
  dangerousHtmlUnsanitized: c(M.security, "dangerouslySetInnerHTML(NO-sanitizer)"),
  possibleSecrets: c(M.security, "possibleSecretLiteral") + c(M.security, "hardcodedPassword") + c(M.security, "publicEnvSecretName"),
  clientComponentPct: M.react.clientComponentPct, useEffect: c(M.react, "useEffect"), fetchInUseEffect: c(M.react, "fetchInUseEffect"),
  bigFiles: bigFiles.length, hardcodedJsxText: jsxTextNodes,
  tsStrict: M.dx.tsconfig.strict,
};

const json = JSON.stringify(M, null, 2);
if (outFile) { fs.writeFileSync(outFile, json); console.log(`metrics written: ${outFile}`); }
else console.log(json);
console.error("SUMMARY " + JSON.stringify(M.summary));
