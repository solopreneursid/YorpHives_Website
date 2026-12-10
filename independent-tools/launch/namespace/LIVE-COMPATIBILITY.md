# Free Tools preview compatibility

This is a **preview only**, not a replacement for the public `/tools/`. It uses the brand, navigation and footer from live yorphives.com throughout the new toolkit, while keeping file processing on the user's device. The live site does not serve `/free-tools-next/` yet.

## Verified release baseline

- Live release source: `08c982fc025e3836992b9c2b7cde63b3db16927f`.
- Published artifact fingerprint: `c50f9a82fbff79d8130238af50594ff7ae738d6d16dc367b68616aed5977431b`.
- The live asset manifest matched all 474 files in the local fixture, including 143 existing tool pages. The build-generated `activity.json` was replaced **only in the local fixture** with the actual public file after checking its SHA-256 against the manifest.
- The preview adds 85 HTML routes under `/free-tools-next/`. The browser test verifies the original homepage and directory routes, legacy redirect, mobile navigation, a drag-and-drop file handoff with a real JSON download, storage isolation, and no outgoing requests while processing that file.
- Chromium also passed all six business-tool accuracy and sample workflows, 27 converter pairs, and PDF compression at the scoped address. PDF validation compared text, page dimensions, bookmarks, links and rendering with independent tools.
- The owner-only Sites preview exposes the new toolkit both at its root and under `/free-tools-next/`; it does not include the legacy site artifact. Both copies are noindex.

## Rehearse locally, not on the live site

Run from the repository root with Node.js. Use an exact published-release asset directory (with the matching public release manifest), not a checkout of the repository's default branch as a substitute. Choose fresh output paths.

```sh
node independent-tools/review/build.mjs
node independent-tools/review/review-release-gate.mjs independent-tools/review-dist
node independent-tools/launch/namespace/namespace-build.mjs independent-tools/review-dist /tmp/yh-scoped
node independent-tools/launch/namespace/coexist-local.mjs /path/to/exact-live-assets /tmp/yh-scoped /tmp/yh-coexist
```

For the browser rehearsal, make `miniflare`, `esbuild`, and `playwright` available in the local Node module path. In one terminal run:

```sh
node independent-tools/launch/namespace/worker-local.cjs /path/to/exact-live-source /tmp/yh-coexist
```

Then run:

```sh
node independent-tools/launch/namespace/branded-coexist-browser.test.cjs
```

The assembler deliberately does not change the live release's root routing, headers or manifest. The scoped headers patch is a separate output for any later, approved integration. If the live release changes, repeat the artifact check and browser rehearsal against the new release before any production approval. Do not merge to the production release branch or deploy based on this rehearsal alone. No payments, advertising, or remote analytics have been added to the new toolkit.
