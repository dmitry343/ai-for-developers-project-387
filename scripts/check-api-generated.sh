#!/usr/bin/env bash
# Fails when api/openapi.yaml or frontend/app/api/generated is out of date with api/main.tsp.
# Regenerates both into a temporary directory and compares, so the working tree is never modified.
# Reports modified, deleted and new generated files. Run from the repository root: `mise run check:api`.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

(cd "$root/api" && npx --no-install tsp compile . \
  --option "@typespec/openapi3.emitter-output-dir=$tmp/api" >"$tmp/tsp.log" 2>&1) \
  || { cat "$tmp/tsp.log"; echo "TypeSpec compilation failed"; exit 1; }

(cd "$root/frontend" && OPENAPI_TS_INPUT="$tmp/api/openapi.yaml" OPENAPI_TS_OUTPUT="$tmp/sdk" \
  npx --no-install openapi-ts >"$tmp/sdk.log" 2>&1) \
  || { cat "$tmp/sdk.log"; echo "SDK generation failed"; exit 1; }
[ -f "$tmp/sdk/sdk.gen.ts" ] || { cat "$tmp/sdk.log"; echo "SDK generation produced no files"; exit 1; }

status=0
compare() {
  local label=$1 committed=$2 fresh=$3
  if ! diff -r -u "$committed" "$fresh" >"$tmp/diff.txt"; then
    echo "$label is out of date with api/main.tsp:"
    diff -r -q "$committed" "$fresh" \
      | sed -e "s|$tmp/api|<regenerated>|g; s|$tmp/sdk|<regenerated>|g; s|$root/||g" \
      | sed -e 's/^/  /' || true
    grep -v '^Only in ' "$tmp/diff.txt" | head -n 60 | sed -e "s|$tmp/api|<regenerated>|g; s|$tmp/sdk|<regenerated>|g; s|$root/||g"
    status=1
  fi
}

compare "api/openapi.yaml" "$root/api/openapi.yaml" "$tmp/api/openapi.yaml"
compare "frontend/app/api/generated" "$root/frontend/app/api/generated" "$tmp/sdk"

if [ "$status" -ne 0 ]; then
  echo "Run 'mise run generate' and commit the result."
  exit 1
fi
echo "OpenAPI and SDK are up to date with api/main.tsp"
