# Free Tools public cutover candidate

This is an assembly and verification process, not an alternate deployment path. It replaces the main directory at `/tools/` and leaves the 143 legacy tool URLs byte-for-byte unchanged, reachable from the original A–Z list at `/tools/classic/`. The new workspaces are isolated under `/tools/workbench/`; only the directory is indexable at first, avoiding duplicate search listings while equivalent pages remain live. No routes, DNS, database, account, tracking, ads, payment or provider changes are needed. The new workspaces do not send files to a processing service.

## Reproduce the release artifact

Use the live-source checkout from the independently confirmed public release manifest, not the repository default branch. Rebuild the production source in a separate directory, reconcile the build-generated `activity.json` only if the published bytes match the manifest, and compare all baseline asset hashes. Use Node 22 or later and the exact toolkit commit you intend to approve.

```sh
export GITHUB_SHA="$(git rev-parse HEAD)"
bash independent-tools/review/verify-candidate.sh
node independent-tools/launch/namespace/namespace-build.mjs \
  independent-tools/review-dist /tmp/yh-workbench-overlay --production-candidate
node independent-tools/launch/public-cutover/build.mjs \
  /path/to/verified/live/dist /tmp/yh-workbench-overlay /tmp/yh-public-candidate "$GITHUB_SHA"
```

The assembler fails closed on baseline drift, overlapping paths, extra files, digest failures, or an unexpected number of routes. Save the generated manifest and its asset fingerprint with the immutable bundle. Reuse the established production artifact verification script for this output and the public cutover HTTP verifier for the HTTP stage. The two Pages projects are not the production runtime for this cutover.

## Required before promotion

- Run the official immutable readiness workflow for the integrated source and share its green run, full commit and asset fingerprint for founder approval. Do not loosen the production workflow's release pin, artifact provenance or required reviewer check.
- Confirm the designated founder remains a required reviewer in `yorphives-production` and that the workflow has its existing narrow Cloudflare credential. Never paste the credential into chat or add direct deploy routes.
- On real devices, exercise file selection, processing and output download. iPhone Safari and Android Chrome are particularly important; finish the project's device acceptance checklist. Offline installation and service workers are not included in this candidate. Do not mark other required device checks complete based on emulation.
- Snapshot the exact Worker version still serving all production traffic and retain the original verified assets. Do not deploy to Pages as a substitute. After founder promotion, rerun public route checks and the existing API/homepage checks; on any failed critical check, restore the known-good Worker version using the protected release workflow and verify it. The builder does not perform a live rollback or change any bindings.
