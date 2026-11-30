#!/usr/bin/env bash
# Stub container engine for the script tests of story 05 (spec 05, section 6, testfixtures).
# The sandbox writes one wrapper per engine ("docker", "podman") that exports the STUB_* variables
# and then runs this file. Every call is appended to $STUB_LOG as "<engine> <arguments>".
# Exit codes and outputs come from these variables:
#   STUB_INFO          exit code of "info" (non-zero: engine installed but not started)
#   STUB_IMAGE_EXISTS  "1": image bomberman:local exists, anything else: it does not
#   STUB_BUILD_EXIT    exit code of "build"
#   STUB_RUN_EXIT      exit code of "run"
#   STUB_RM_EXIT       exit code of "rm"
#   STUB_HEALTH        output of the health status query (healthy, starting, unhealthy)
#   STUB_PS_IDS        IDs listed by "ps" without -a (running containers)
#   STUB_PS_ALL_IDS    IDs listed by "ps -a" (running and stopped); defaults to STUB_PS_IDS
engine="${STUB_ENGINE_NAME:?STUB_ENGINE_NAME fehlt}"
printf '%s %s\n' "$engine" "$*" >> "${STUB_LOG:?STUB_LOG fehlt}"

all=0
for arg in "$@"; do
  case "$arg" in
    --all | -[a-zA-Z]*a*) all=1 ;;
  esac
done

image_check() {
  if [ "${STUB_IMAGE_EXISTS:-0}" = "1" ]; then
    exit 0
  fi
  echo "Error: No such image" >&2
  exit 1
}

case "$1" in
  info)
    code="${STUB_INFO:-0}"
    if [ "$code" != "0" ]; then
      echo "Cannot connect to the $engine daemon at unix:///var/run/$engine.sock. Is the $engine daemon running?" >&2
      exit "$code"
    fi
    echo "Stub $engine info"
    exit 0
    ;;
  build)
    code="${STUB_BUILD_EXIT:-0}"
    if [ "$code" != "0" ]; then
      echo "boom" >&2
    fi
    exit "$code"
    ;;
  run)
    code="${STUB_RUN_EXIT:-0}"
    if [ "$code" != "0" ]; then
      echo "Bind for 0.0.0.0:8080 failed: port is already allocated" >&2
      exit "$code"
    fi
    echo "stub-container-id"
    exit 0
    ;;
  rm)
    code="${STUB_RM_EXIT:-0}"
    if [ "$code" != "0" ]; then
      echo "Error response from daemon: stub rm failed" >&2
    fi
    exit "$code"
    ;;
  ps)
    if [ "$all" = "1" ]; then
      ids="${STUB_PS_ALL_IDS:-${STUB_PS_IDS:-}}"
    else
      ids="${STUB_PS_IDS:-}"
    fi
    if [ -n "$ids" ]; then
      printf '%s\n' "$ids"
    fi
    exit 0
    ;;
  inspect)
    case "$*" in
      *Health*)
        echo "${STUB_HEALTH:-healthy}"
        exit 0
        ;;
      *)
        image_check
        ;;
    esac
    ;;
  image)
    case "$2" in
      inspect) image_check ;;
      *) exit 0 ;;
    esac
    ;;
  logs)
    echo "stub logs"
    exit 0
    ;;
  *)
    echo "stub: unbekannter Befehl: $*" >&2
    exit 2
    ;;
esac
