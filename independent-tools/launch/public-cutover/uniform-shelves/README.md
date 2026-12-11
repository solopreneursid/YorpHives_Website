# Uniform Free Tools shelves
The builder accepts the verified Free Tools steady-layout asset bundle
(fingerprint `a44ad1332c6aeb4eae6bc49988f7b7ab6f014e1a90f220a6780ec299113b742d`)
and writes a fresh bundle. It verifies each baseline digest before changing
the directory and tool styles. No engines, URLs, auth, payment, advertising,
personal data behavior, or Cloudflare settings change.

Run `npm install`, then `node shelves.cjs BASE OUTPUT`.
Only `parse5` is needed for a build. A visual regression run uses Playwright
and jpeg-js; with Chromium installed, run
`node verify-ui.cjs OUTPUT candidate 320 390 768 1024 1536`.
Set `BROWSER_PATH` for a system Chromium, or use Playwright's installed
Chromium. `OUTPUT_DIR` optionally sets the test artifact folder.
Use `verify-live.mjs OUTPUT/.well-known/yorphives-release.json BASE/.well-known/yorphives-release.json`
to compare the public deployment with the exact tested artifact.

Browsing uses native horizontal scrolling, with previous/next buttons and
optional Arrow/Home/End navigation. There is no auto-play or wheel capture.
Search results and A–Z stay vertical. Business tasks are not paginated or
cloned in the DOM; additional tools remain in the same-height shelf. Related
tools on individual pages use equal-height action links.
