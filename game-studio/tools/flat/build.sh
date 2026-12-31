#!/bin/bash
# The flat, from nothing to assets/sets/flat.   tools/flat/build.sh [lightmap size = 2048] [samples = 96]
#
# Needs: Rust (cargo) for the path tracer; a Python with numpy, xatlas, opencv and scipy; node with @gltf-transform/* and
# meshoptimizer. No Blender. Paths come from ARCADIA_PYTHON, ARCADIA_MODULES (a folder whose node_modules holds the node
# packages) and ARCADIA_BUILD (scratch).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
PY="${ARCADIA_PYTHON:-python3}"; MODULES="${ARCADIA_MODULES:-$REPO/tests/browser}"; B="${ARCADIA_BUILD:-$REPO/build/flat}"
SIZE="${1:-2048}"; SAMPLES="${2:-96}"
mkdir -p "$B"; cd "$HERE"
(cd "$HERE/../trace" && cargo build --release 2>&1 | tail -1)
"$PY" flat.py "$B" | head -1
TOWARD=$("$PY" -c "import json; print(*json.load(open('$B/side.json'))['light']['sun']['toward'])")
"$PY" sky.py "$B/sky.hdr" $TOWARD | tail -1
[ ! -d "$B/tex" -o textures.py -nt "$B/tex" ] && "$PY" textures.py "$B/tex" | tail -15
"$PY" light.py "$B" --size "$SIZE" --samples "$SAMPLES" ${ARCADIA_THREADS:+--threads $ARCADIA_THREADS} | grep -v "% of the texels"
(cd "$MODULES" && node "$HERE/pack.mjs" "$B/flat_raw.glb" "$B/flat.glb" | tail -c 400); echo
"$PY" package.py "$B" "$REPO" | tail -1
if [ -f "$HERE/../alley/ktx.mjs" ] && [ -d "$MODULES/node_modules/ktx2-encoder" ]; then (cd "$MODULES" && node "$HERE/../alley/ktx.mjs" "$B" "$REPO" flat | tail -1) && "$PY" package.py "$B" "$REPO" | tail -1; fi      # the same pictures as KTX2, for hosts that serve them
echo "built: $REPO/assets/sets/flat"
