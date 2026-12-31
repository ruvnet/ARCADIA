#!/bin/bash
# The full-quality bake, by itself, into its own build folder (nothing under assets/ is touched: package it when it is done).
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"; PY="${ARCADIA_PYTHON:-python3}"; B="${1:-$REPO/build/alley_full}"
mkdir -p "$B"; cd "$HERE"
"$PY" alley.py "$B" | tail -1 > "$B/build.log"
TOWARD=$("$PY" -c "import json; print(*json.load(open('$B/side.json'))['light']['sun']['toward'])")
"$PY" sky.py "$B/sky.hdr" $TOWARD >> "$B/build.log"
"$PY" bake.py "$B" --size "${2:-2048}" --samples "${3:-96}" --aux-samples "${4:-192}" --blend 2>&1 | grep "^\[" | grep -v "is over" >> "$B/build.log"
echo finished >> "$B/build.log"
