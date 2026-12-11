# Restore the original Home showcase grid
Run `node build.mjs CURRENT ORIGINAL OUTPUT CURRENT_TRANSFORMED_HOME`.
CURRENT is the v146 asset bundle and ORIGINAL is the v144 asset bundle with
the original design. Output changes only the Home HTML and three new
interface assets. The original Home section, styling, six-card desktop grid, and
automatic flips with Pause/Resume are reused, not recreated. A narrowly scoped
reduced-motion rule keeps the inactive card face from covering the front. The new
workbench and approved public app sources remain in use. Public pilots
stay correctly labeled, both current apps remain discoverable, and the app
slots are never replaced by tools while rotating. The rest of the site
is untouched.

With Playwright and Chromium, run
`node verify.cjs OUTPUT ORIGINAL candidate 320 390 768 1024 1536 1920`.
Set BROWSER_PATH if using a system Chromium, and save the public HQventures
helper assets beside OUTPUT as `public-pilot.js` and `public-pilot.css` for
a local run. Use `live` instead of `candidate` to test the publicly served
Home HTML and module bytes (verified by hash and content type).
Run the public manifest/page check with
`node verify-live.mjs OUTPUT/.well-known/yorphives-release.json CURRENT/.well-known/yorphives-release.json OUTPUT-transformed.html`.
