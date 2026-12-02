# Security Audit (React / Next.js)

> **The advisory table below is a seed, not the truth.** It was last verified on **2026-12-02**.
> New Next.js/React advisories ship roughly monthly. Every audit MUST re-verify live (Step A)
> and must cite the advisory ID + source URL fetched **during this run** for every CVE claim.

## Step A — Live vulnerability research (mandatory, every run)

1. **Package-manager audit** (needs lockfile): `npm audit --json` · `pnpm audit --json` · `yarn npm audit --json` · `bun audit --json` → save as `audit.json`.
2. **OSV**: `node scripts/osv_check.mjs <repo> > osv.json` (uses installed versions; falls back to declared).
3. **Web research** (WebSearch/WebFetch), for the exact installed versions of `next`, `react`, `react-dom`, the main UI libs and any RSC package:
   - `https://github.com/vercel/next.js/security/advisories`
   - React advisories: `https://github.com/facebook/react/security/advisories` (the React repo may also appear as `github.com/react/react`)
   - Search: `Next.js security release <current month> <current year>` and `<package> <version> vulnerability`
   - Support status: `https://endoflife.date/nextjs` (is this release line still patched?)
4. **Reconcile** the three sources. Report each advisory once: `ID · severity · preconditions · installed → fixed-in · source`.

### Pitfalls that make audits lie
- **Canary / RC / prerelease versions** (e.g. `15.6.0-canary.60`) often fall outside semver advisory ranges, so `npm audit` stays silent. For prereleases, read each advisory's affected-range text manually. If you cannot prove it is patched, mark it **"Likely affected (prerelease, unverifiable)"**.
- **Next.js App Router vendors its own React server runtime.** For Next apps, the `next` version decides RSC exposure, not the app's `react` version. `react-server-dom-*` packages matter for non-Next RSC setups (Vite RSC plugin, Waku, React Router RSC, Parcel).
- **Being in a version range does not by itself make the app exploitable.** Many advisories need a precondition (self-hosted, `cacheComponents`, `remotePatterns`, Windows server, glibc + sharp, Turbopack, i18n single locale…). Check the precondition in code/config and say which one applies. If you cannot rule it out, call it "affected (precondition not ruled out)".
- Advisory fixes can be incomplete. React2Shell's first patches were superseded. Always compare against the **latest** fixed version, not the first.
- Lockfile vs installed: audit the **installed** tree when `node_modules` exists. If you only have `package.json`, say "declared-range only".

## Seed: landmark advisories (verified 2026-12-02)

| When | ID | Severity | What / precondition | Fixed in (minimum) |
|---|---|---|---|---|
| Mar 2025 | CVE-2025-29927 | Critical | Middleware auth bypass via `x-middleware-subrequest` header | 12.3.5 / 13.5.9 / 14.2.25 / 15.2.3 |
| Dec 2025 | CVE-2025-55182 "React2Shell" (+ CVE-2025-55183/55184 follow-ups) | Critical 10.0 | Unauthenticated RCE through RSC Flight deserialization, App Router. React 19.0.0–19.2.0 RSC packages. Exploited in the wild (CISA KEV) | Next 15.0.5, 15.1.9, 15.2.6, 15.3.6, 15.4.8, 15.5.7, 16.0.7; React RSC: use latest patch (first patches were incomplete) |
| Jan–May 2026 | CVE-2026-23864, CVE-2026-23869, CVE-2026-23870 + 13 Next advisories (May) | High | RSC/Server Function DoS; May release: authorization & middleware bypasses, SSRF via WebSocket upgrade, cache poisoning, XSS | Next 15.5.18 / 16.2.6; React RSC 19.0.6 / 19.1.7 / 19.2.6 |
| Jul 2026 | 9 advisories incl. CVE-2026-64641…64649 | High | Server Actions DoS, middleware bypass (Turbopack, single locale), SSRF via rewrites/Server Actions | 15.5.21 / 16.2.11 |
| Aug 2026 | GHSA-2xp9-vwfh-vxw4, CVE-2026-75604 | Critical | RCE via AVIF image optimization (libheif); path traversal on Windows-hosted servers | 15.5.24 / 16.3.3 |
| Sep 2026 | CVE-2026-94545 | Critical 9.5 | RCE in `next/og` `ImageResponse` when attacker-controlled values reach the SVG (16.2.0–16.3.5) | 16.3.6 |
| Sep 2026 | CVE-2026-94483, CVE-2026-94486 | High / Low | Image Optimizer SSRF with `images.remotePatterns`; `next dev` MCP endpoint readable by any site the developer visits | 15.5.27 / 16.3.8 |
| Oct 2026 | CVE-2026-126187 (GHSA-xqc2-xf4c-x3h3), CVE-2026-96889 | Critical 9.5 | RSC RCE with typed arrays in `use cache`; SVG optimization RCE (librsvg via sharp, glibc Linux) | Next 15.5.28 / 16.4.1; React RSC 19.0.9 / 19.1.10 / 19.2.9 |
| Nov 2026 | 7 advisories incl. CVE-2026-119790 | High/Moderate | Cache Components cross-tenant disclosure, shell cache poisoning, response injection behind HTTP/1.1 proxies, Edge cookie exposure, SVG check bypass | **15.5.29 / 16.4.5** |
| — | Next.js ≤ 14 | — | No longer receives security patches | Upgrade to a supported line |
| Nov 2026 | CVE-2026-111497 "Brotli2Shell" (Node.js) | Critical | Self-hosted Next on unpatched Node.js; upgrading Next does not fix it | Node 22.23.4 / 24.22.1 / 26.12.1 or newer |

Supply chain context (2025–2026): Shai-Hulud / Mini Shai-Hulud / Miasma / CanisterWorm / IronWorm npm worms
spread via stolen tokens and **install scripts**, and persist via `.claude/settings.json` `SessionStart` hooks and
`.vscode/tasks.json` `runOn: folderOpen`. npm 12 (Jul 2026) disables dependency install scripts by default;
pnpm 10+, Yarn Berry and Bun already did. `scripts/preflight.mjs` checks for these.

## Step B — Code & config checks

For every item: verify in code, cite `file:line`, assign severity.

### Auth & data boundary
- **Auth only in `middleware.ts` / `proxy.ts`** → High. Since CVE-2025-29927 and the 2026 middleware bypasses, auth must also be enforced where data is read/mutated (Server Components data layer, Server Actions, route handlers).
- **Every exported function in a `'use server'` file is a public POST endpoint.** Each needs: authentication, authorization (ownership check), input validation (zod/valibot). Missing on a mutating action → Critical/High. `collect_metrics` lists files with no auth-looking call: **read them**; some are intentionally public.
- Route handlers (`app/**/route.ts`, `pages/api/**`): same rules; webhooks must verify signatures.
- Passing full DB/user objects into Client Components → sensitive fields serialize to the browser. Look for `server-only` imports and React taint APIs.
- Open redirect: `redirect()` / `router.push()` with a URL taken from `searchParams` without allow-listing.
- Auth cookies set without `httpOnly`, `secure`, `sameSite`.
- Tokens in `localStorage`/`sessionStorage` → Medium (XSS-stealable).

### Injection / XSS
- `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML`, `document.write` with data not proven trusted → High/Critical. Sanitizer (DOMPurify) present? Markdown pipelines: `rehype-raw` without `rehype-sanitize`.
- `eval`, `new Function`, string `setTimeout`. `href={userValue}` allowing `javascript:`.
- `postMessage(..., "*")` and `message` listeners without origin check.

### Secrets
- Secret-looking literals in source or **client bundle** (`bundle_stats.mjs` scans chunks) → Critical if live.
- `NEXT_PUBLIC_*SECRET*/*SERVICE_ROLE*/*PRIVATE*` → Critical. `NEXT_PUBLIC_*API_KEY` → review (publishable keys are fine).
- `.env*` committed → Critical (preflight).
- `process.env.SERVER_VAR` inside `'use client'` files → bug (undefined) or leak attempt.

### Config & headers
- `next.config`: `productionBrowserSourceMaps: true` (Medium), `images.remotePatterns` hostname `**` (High: SSRF/cost), legacy `images.domains`, `dangerouslyAllowSVG: true` without CSP (Medium), `typescript.ignoreBuildErrors` / `eslint.ignoreDuringBuilds` (Medium).
- Security headers (next.config `headers()`, middleware, `vercel.json`, `_headers`): CSP (missing = Medium; `unsafe-inline` + `unsafe-eval` script-src = Low/Medium), HSTS, `frame-ancestors`/X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy.
- `next dev`/`vite --host` exposed on `0.0.0.0` in scripts → Low (dev data exposure).

### Supply chain
- No lockfile → High. Root `postinstall`/`prepare` scripts → review. Git/URL dependencies → Medium.
- Install-script policy: npm 12 `allowScripts`, pnpm `onlyBuiltDependencies`, pnpm 11 `minimumReleaseAge`. Absent on npm < 12 → Low.
- Typosquat glance: scan the dependency list for misspelled popular names.
- `.github/workflows` using `pull_request_target` with checkout of PR code, or unpinned third-party actions → Medium.

## Security score
Start 10, deduct per `scoring.md`, then apply caps. Name the top 3 risks in one line each.
