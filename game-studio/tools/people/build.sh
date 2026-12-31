#!/bin/sh
# A generated figure on Arcadia's skeleton, from the thinned mesh to the files a page fetches:
#   tools/people/build.sh <id> <thinned folder>        (the recipe is tools/people/<id>.json; ARCADIA_PYTHON has numpy and OpenCV; ARCADIA_MODULES has meshoptimizer)
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd); PY=${ARCADIA_PYTHON:-python3}; B=${ARCADIA_BUILD:-/tmp/people}/$1; mkdir -p "$B"
node "$HERE/rig.mjs" "$HERE/$1.json" "$2" "$B/rigged"
$PY "$HERE/pictures.py" "$2" "$B/rigged" "$ROOT/assets/people/$1"
node "$HERE/pack.mjs" "$B/rigged" "$ROOT" "$1"
