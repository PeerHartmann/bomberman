#!/usr/bin/env bash
# Builds the image bomberman:local (spec 05, AK1 and AK2). Run from anywhere: ./container/build.sh
set -u
. "$(dirname "${BASH_SOURCE[0]}")/lib/engine.sh"

select_engine
build_image
echo "Image ${IMAGE_NAME} gebaut."
