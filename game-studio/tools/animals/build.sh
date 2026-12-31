#!/bin/sh
# A generated animal on Arcadia's four-legged skeleton, from the maker's file to the files a page fetches:
#   tools/animals/build.sh <id> <maker's file.glb>        (the recipe is tools/animals/<id>.json; ARCADIA_PYTHON has bpy, numpy, scipy and OpenCV; ARCADIA_MODULES has meshoptimizer)
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd); PY=${ARCADIA_PYTHON:-python3}; B=${ARCADIA_BUILD:-/tmp/animals}/$1; mkdir -p "$B"
[ -n "$KEEP_THIN" ] || $PY "$HERE/thin.py" "$HERE/$1.json" "$2" "$B/thin"
node "$HERE/skeleton_json.mjs" > "$B/skeleton.json"
$PY "$HERE/rig.py" "$HERE/$1.json" "$B/thin" "$B/skeleton.json" "$B/rigged"
$PY "$HERE/bare.py" "$HERE/$1.json" "$B/thin" "$B/rigged" "$ROOT/assets/animals/$1"
$PY "$HERE/pictures.py" "$B/thin" "$B/rigged" "$ROOT/assets/animals/$1"
node "$HERE/pack.mjs" "$B/rigged" "$ROOT" "$1"
