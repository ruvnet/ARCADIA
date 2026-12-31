#!/bin/bash
# The alley, from nothing to assets/sets/alley.   tools/alley/build.sh [lightmap size] [samples] [bounce samples]
# (needs: a Python with bpy, numpy, xatlas and opencv; node with @gltf-transform/* and meshoptimizer; see docs/ALLEY_BUILD.md)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
# ARCADIA_PYTHON: the Python that has bpy.  ARCADIA_MODULES: a folder whose node_modules holds the node packages.  ARCADIA_BUILD: scratch.
PY="${ARCADIA_PYTHON:-python3}"; MODULES="${ARCADIA_MODULES:-$REPO/tests/browser}"; B="${ARCADIA_BUILD:-$REPO/build/alley}"
SIZE="${1:-2048}"; SAMPLES="${2:-96}"; AUX="${3:-192}"
mkdir -p "$B"; cd "$HERE"
"$PY" alley.py "$B" | tail -2
TOWARD=$("$PY" -c "import json; print(*json.load(open('$B/side.json'))['light']['sun']['toward'])")
"$PY" sky.py "$B/sky.hdr" $TOWARD
"$PY" bake.py "$B" --size "$SIZE" --samples "$SAMPLES" --aux-samples "$AUX" ${ARCADIA_BLEND:+--blend} 2>&1 | grep "^\[" | grep -v "is over"
[ -f textures.py ] && [ ! -d "$B/tex" -o textures.py -nt "$B/tex" ] && "$PY" textures.py "$B/tex"
(cd "$MODULES" && node "$HERE/pack.mjs" "$B/alley_raw.glb" "$B/alley.glb" 2>&1 | tail -1)
"$PY" package.py "$B" "$REPO"
(cd "$MODULES" && node "$HERE/ktx.mjs" "$B" "$REPO" | tail -1) && "$PY" package.py "$B" "$REPO"          # the same pictures as KTX2, for hosts that serve them
# whoever walks there: an artist's assets/hero.glb if there is one, the stand-in if not (docs/HERO.md)
"$PY" hero.py "$B/hero" | tail -1 && (cd "$MODULES" && node "$HERE/pack_hero.mjs" "$B/hero/hero_raw.glb" "$B/hero/hero.glb" > /dev/null) && "$PY" package_hero.py "$B/hero" "$REPO"
echo "built: $REPO/assets/sets/alley"
