#!/usr/bin/env bash
# Local preview candidate check. Never publishes or needs a cloud credential.
set -euo pipefail
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export GITHUB_SHA="${GITHUB_SHA:-$(git rev-parse HEAD)}"
node build.mjs
node review-release-gate.mjs ../review-dist
node ../launch/namespace/namespace-build.mjs ../review-dist "$tmp/scoped-preview"
node gallery-build.test.mjs ../review-dist "$tmp/scoped-preview/free-tools-next"
mapfile -t cases < <(find . -maxdepth 2 -name '*.test.mjs' ! -name gallery-build.test.mjs | sort)
node --test "${cases[@]}"
