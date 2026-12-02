#!/usr/bin/env bash
# Builds the image, starts the game container and waits until the backend is ready (spec 05, AK3, AK4, AK8).
# Run from anywhere: ./container/start.sh. Needs only Docker or Podman.
set -u
. "$(dirname "${BASH_SOURCE[0]}")/lib/engine.sh"

# Removes a stopped container with the stack label, so the name is free for the new start.
remove_stopped_container() {
  local old output
  old="$(container_ids "$ENGINE" all)"
  if [ -z "$old" ]; then
    return 0
  fi
  # shellcheck disable=SC2086
  if ! output="$("$ENGINE" rm -f $old 2>&1)"; then
    fail "Fehler im Schritt „Alten Container entfernen“.
$output"
  fi
}

start_container() {
  local output
  if ! output="$("$ENGINE" run -d --name "$CONTAINER_NAME" --label "$STACK_LABEL" -p 8080:8080 \
    --health-cmd "$HEALTH_CMD" --health-interval 2s --health-timeout 3s --health-retries 3 \
    --health-start-period 5s "$IMAGE_NAME" 2>&1)"; then
    fail "Fehler im Schritt „Container starten“: Port 8080 ist vermutlich belegt.
$output"
  fi
}

# Waits for the health status "healthy". Fails at "unhealthy" or at the timeout (BOMBERMAN_START_TIMEOUT, default 60 s).
wait_until_ready() {
  local timeout="${BOMBERMAN_START_TIMEOUT:-60}" deadline status logs
  case "$timeout" in
    '' | *[!0-9]*) fail "BOMBERMAN_START_TIMEOUT muss eine ganze Zahl größer 0 sein." ;;
  esac
  if [ "$timeout" -le 0 ]; then
    fail "BOMBERMAN_START_TIMEOUT muss eine ganze Zahl größer 0 sein."
  fi
  deadline=$(($(date +%s) + timeout))
  while true; do
    status="$("$ENGINE" inspect --format '{{.State.Health.Status}}' "$CONTAINER_NAME" 2>/dev/null)"
    if [ "$status" = "healthy" ]; then
      return 0
    fi
    if [ "$status" = "unhealthy" ] || [ "$(date +%s)" -ge "$deadline" ]; then
      # Read the logs first: the container is removed below.
      logs="$("$ENGINE" logs "$CONTAINER_NAME" 2>&1)"
      "$ENGINE" rm -f "$CONTAINER_NAME" >/dev/null 2>&1
      fail "Fehler im Schritt „Bereitschaft prüfen“: Das Backend ist nicht bereit.
Logs: ${ENGINE} logs ${CONTAINER_NAME}
$logs"
    fi
    sleep 1
  done
}

select_engine

if [ -n "$(container_ids "$ENGINE")" ]; then
  fail "Das Spiel läuft bereits unter ${APP_URL}/. Zuerst ./container/stop.sh ausführen."
fi

build_image
remove_stopped_container
start_container
wait_until_ready

printf '%s\n' \
  "Das Spiel läuft." \
  "  Spieloberfläche: ${APP_URL}/" \
  "  Backend-Status:  ${APP_URL}/health" \
  "  Stoppen:         ./container/stop.sh"
exit 0
