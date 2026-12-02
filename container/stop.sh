#!/usr/bin/env bash
# Stops and removes the game container in every engine that runs (spec 05, AK7). Idempotent.
# BOMBERMAN_ENGINE is not used here: a container may have been started with the other engine.
set -u
. "$(dirname "${BASH_SOURCE[0]}")/lib/engine.sh"

removed=0
for candidate in docker podman; do
  if ! engine_installed "$candidate" || ! engine_started "$candidate"; then
    continue
  fi
  ids="$(container_ids "$candidate" all)"
  if [ -z "$ids" ]; then
    continue
  fi
  # shellcheck disable=SC2086
  if ! output="$("$candidate" rm -f $ids 2>&1)"; then
    fail "Fehler im Schritt „Container entfernen“.
$output"
  fi
  removed=1
done

if [ "$removed" -eq 1 ]; then
  echo "Das Spiel ist gestoppt."
else
  echo "Das Spiel läuft nicht."
fi
exit 0
