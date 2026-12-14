#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
targets=(claude/code-server-usage/hooks/usage.ts paseo/shared/usage.ts)
rc=0
for t in "${targets[@]}"; do
  if [ "${1:-}" = "--check" ]; then
    [ -d "$(dirname "$t")" ] || continue
    cmp -s core/usage.ts "$t" || { echo "$t differs from core/usage.ts: run scripts/sync-core.sh" >&2; rc=1; }
  else
    mkdir -p "$(dirname "$t")"
    cp core/usage.ts "$t"
  fi
done
exit $rc
