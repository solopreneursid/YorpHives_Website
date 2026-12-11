#!/usr/bin/env bash
# Rebuild and qualify the pinned public release candidate. No deployments.
set -euo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
legacy="$1"
scratch="$2"
mkdir -p "$scratch"
baseline="$scratch/live-baseline.json"
source_sha=51fc6d830c92fa3e48fa3c8942a1b912b18c81ef
baseline_sha=08c982fc025e3836992b9c2b7cde63b3db16927f
fingerprint=813b16c35a800fb2565e0d3f733eb9221d9946d729ce616fa1a4d2c40431bfd8
[[ $(git -C "$legacy" rev-parse HEAD) == "$baseline_sha" ]]
git diff --exit-code "$source_sha" -- independent-tools/review
curl -fsS --max-time 30 https://yorphives.com/.well-known/yorphives-release.json -o "$baseline"
curl -fsS --max-time 30 https://yorphives.com/activity.json -o "$scratch/activity.json"
(
 cd "$legacy"
 npm ci --ignore-scripts --no-audit --no-fund
 YORPHIVES_SOURCE_SHA="$baseline_sha" node scripts/build-site.mjs --target=production
)
node --input-type=module - "$baseline" "$scratch/activity.json" "$legacy/dist" <<'NODE'
import assert from 'node:assert/strict';
import {readFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const [manifest,activity,base]=process.argv.slice(2);
const m=JSON.parse(await readFile(manifest,'utf8'));
assert.equal(createHash('sha256').update(await readFile(activity)).digest('hex'),m.assets['activity.json']);
await copyFile(activity,join(base,'activity.json'));
await copyFile(manifest,join(base,'.well-known/yorphives-release.json'));
NODE
GITHUB_SHA="$source_sha" bash independent-tools/review/verify-candidate.sh
node independent-tools/launch/namespace/namespace-build.mjs independent-tools/review-dist "$scratch/staged" --production-candidate
node independent-tools/launch/public-cutover/build.mjs "$legacy/dist" "$scratch/staged" "$scratch/dist" "$source_sha"
candidate="$scratch/dist/.well-known/yorphives-release.json"
node "$legacy/scripts/release-verify-local.mjs" "$scratch/dist" "$source_sha" "$fingerprint" production
cp "$candidate" "$scratch/candidate-manifest.json"
chmod 0444 "$scratch/candidate-manifest.json"
