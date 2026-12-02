#!/usr/bin/env bash
# Shared logic of build.sh, start.sh and stop.sh (spec 05, sections 2, 4.2 and 4.5).
# Sourced by the scripts, not run on its own. Uses only the engine command and basic shell tools.

IMAGE_NAME="bomberman:local"
CONTAINER_NAME="bomberman"
STACK_LABEL="bomberman.stack=local"
APP_URL="http://localhost:8080"
# Health command inside the container, see container/healthcheck.mjs.
HEALTH_CMD="/app/healthcheck.mjs"

LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$LIB_DIR/../.." && pwd)"
ENGINE=""

cd "$REPO_ROOT" || exit 1

# Prints the message to stderr and ends the script with exit code 1.
fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

engine_installed() {
  command -v "$1" >/dev/null 2>&1
}

# True if the engine answers "info". Its output appears only with BOMBERMAN_DEBUG=1.
engine_started() {
  local output
  if output="$("$1" info 2>&1)"; then
    return 0
  fi
  if [ "${BOMBERMAN_DEBUG:-0}" = "1" ]; then
    printf '%s\n' "$output" >&2
  fi
  return 1
}

not_installed_message() {
  case "$1" in
    docker) echo "Docker ist nicht installiert. Bitte Docker installieren." ;;
    podman) echo "Podman ist nicht installiert. Bitte Podman installieren." ;;
  esac
}

not_started_message() {
  case "$1" in
    docker) echo "Docker ist nicht gestartet. Bitte Docker starten, zum Beispiel Docker Desktop." ;;
    podman) echo "Podman ist nicht gestartet. Bitte Podman starten, auf macOS mit „podman machine start“." ;;
  esac
}

# Sets ENGINE: BOMBERMAN_ENGINE if given, otherwise Docker if it runs, otherwise Podman.
select_engine() {
  local candidate count=0 lines=""
  if [ -n "${BOMBERMAN_ENGINE:-}" ]; then
    case "$BOMBERMAN_ENGINE" in
      docker | podman) ;;
      *) fail "BOMBERMAN_ENGINE muss docker oder podman sein." ;;
    esac
    if ! engine_installed "$BOMBERMAN_ENGINE"; then
      fail "$(not_installed_message "$BOMBERMAN_ENGINE")"
    fi
    if ! engine_started "$BOMBERMAN_ENGINE"; then
      fail "$(not_started_message "$BOMBERMAN_ENGINE")"
    fi
    ENGINE="$BOMBERMAN_ENGINE"
    return 0
  fi

  for candidate in docker podman; do
    if engine_installed "$candidate" && engine_started "$candidate"; then
      ENGINE="$candidate"
      return 0
    fi
  done

  for candidate in docker podman; do
    if engine_installed "$candidate"; then
      count=$((count + 1))
      lines="${lines}$(not_started_message "$candidate")
"
    fi
  done
  if [ "$count" -eq 0 ]; then
    fail "Weder Docker noch Podman ist installiert. Bitte eines der beiden installieren."
  fi
  if [ "$count" -eq 1 ]; then
    fail "${lines%$'\n'}"
  fi
  fail "${lines}Bitte Docker oder Podman starten und den Befehl erneut ausführen."
}

# IDs of containers with the stack label. The second argument "all" includes stopped containers.
container_ids() {
  if [ "${2:-}" = "all" ]; then
    "$1" ps --all -q --filter "label=$STACK_LABEL" 2>/dev/null
  else
    "$1" ps -q --filter "label=$STACK_LABEL" 2>/dev/null
  fi
}

# Builds the image from the repository root. Engine output appears only on failure.
build_image() {
  local output
  echo "Image ${IMAGE_NAME} wird gebaut. Das dauert beim ersten Mal einige Minuten."
  if ! output="$("$ENGINE" build -t "$IMAGE_NAME" -f container/Dockerfile . 2>&1)"; then
    fail "Fehler im Schritt „Image bauen“.
$output"
  fi
}
