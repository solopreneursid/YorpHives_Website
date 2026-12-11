# Home live showcase
Run `node build.mjs BASE OUTPUT BASE_TRANSFORMED_HOME`. The builder pins the
previous published asset set and homepage, verifies all content hashes, checks
the rebuilt tool registry against real static routes, and produces a new
bundle and an expected transformed homepage at `OUTPUT-transformed.html`.
Only the showcase and its versioned assets change.

The feature gets tools from the directory’s shared workbench registry. It
uses the public HQventures page's explicit live pilot/beta cards plus
founder-approved launched products from the official product catalogue.
Private projects, unpublished tools, legacy tool routes, and untrusted
external URLs are not home showcase links. The showcase selects up to six
unique cards on page load and again when the user chooses Shuffle. It
reserves up to two app slots and mixes tool categories; no timer swaps
links while users browse. A newly published workbench entry needs no
separate homepage entry. Existing tooling, other homepage sections, product
status gates, and the Home transformation worker are unchanged.

Run `node verify-ui.cjs OUTPUT candidate 320 390 768 1024 1536` with Playwright
and Chromium. Set `BROWSER_PATH` for an existing Chromium executable. For the
candidate test save the current public HQventures helper CSS and JS as
`public-pilot.css` and `public-pilot.js` next to OUTPUT. Live mode runs against
the public site's own bytes. Use `node verify-live.mjs OUTPUT/.well-known/yorphives-release.json BASE/.well-known/yorphives-release.json OUTPUT-transformed.html` after deployment.
