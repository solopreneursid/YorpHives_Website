# Match Free Tools to the production website

`align.cjs` accepts the verified Free Tools homepage-navigation release as input, verifies its complete manifest, and creates a separate candidate. It reads the Home/HQventures shell from that artifact rather than maintaining another set of nav buttons. The shared styles and script are first-party; the two npm dependencies are build-time only.

Build with `npm install` in this directory, then `node align.cjs VERIFIED_BASE OUTPUT`. The input fingerprint is pinned and OUTPUT must not exist. Review the 230 listed HTML pages, including the canonical and classic directories. Only those HTML files, two new first-party assets, and the release identity should differ.

The canonical directory retains the working file picker, responsive search, favorites, category filters, and direct tool links. The classic directory and every individual route retain their original functionality and URLs. Only the legacy privacy toggle, already supported by those pages, continues to use its existing consent path. New workbench pages link to their local settings instead.

Use `node verify-live.mjs APPROVED_MANIFEST BASELINE_MANIFEST` after an authorized deployment. The verifier checks exact bytes for the 230 pages and shared assets, unchanged homepage and public service files, existing indexing rules, and health. For a future source build, carry forward the shared shell and layout treatment rather than skipping the input identity check.
