#!/usr/bin/env bash
# CI-only local runner; accepts synthetic fixture inputs, not public uploads.
set -euo pipefail
test "$#" -eq 2
input="$(realpath "$1")"
output="$(realpath "$2")"
test -f "$input" && test -d "$output"
test -z "$(ls -A "$output")"
name="yh-office-reference-$(date +%s)-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
timeout 100s docker run --rm --name "$name" \
  --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --pids-limit 96 --memory 768m --memory-swap 768m --cpus 1 \
  --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,noexec,nosuid,nodev,size=256m,mode=1777 \
  --mount "type=bind,src=$input,dst=/input/$(basename "$input"),readonly" \
  --mount "type=bind,src=$output,dst=/output" \
  yorphives-office-reference:qualification "/input/$(basename "$input")"
