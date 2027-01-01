#!/bin/bash
# The whole tour of a world on a machine with a graphics card: every weather, WebGL 2 on a phone's settings and WebGPU on a computer's, two weathers to a job so that each is done
# within a few minutes and several can run beside each other; then the four faults that prove it. Everything is started at once and waited for.
#   ROOT=<a copy of the tree> tour_all.sh <outDir> [world, sown] [tiers, "low high"]        START: what a browser is started through (./gpu.sh by itself)
cd "$(dirname "$0")"; OUT=${1:-/tmp/arcadia-tour}; WORLD=${2:-sown}; TIERS=${3:-low high}; mkdir -p "$OUT"
for t in $TIERS; do for w in sun,dusk wind,rain fog,snow; do (${START-./gpu.sh} timeout ${LIMIT:-290} node tour.mjs "$OUT/$t-${w/,/-}" "$WORLD" "$w" "$t" > "$OUT/$t-${w/,/-}.log" 2>&1) & done; done
[ "$WORLD" = sown ] && for f in pop float fight sheet; do (FAULT=$f ONLY=walk ${START-./gpu.sh} timeout ${LIMIT:-290} node tour.mjs "$OUT/fault-$f" sown sun low > "$OUT/fault-$f.log" 2>&1) & done
wait; for d in "$OUT"/*/; do n=$(basename "$d"); echo "$n: $(grep -E '^(Nothing to say|[0-9]+ to look at)' "$d/tour.txt" 2>/dev/null || echo 'did not finish') $(grep -E '^a frame' "$d/tour.txt" 2>/dev/null)"; done | tee "$OUT/summary.txt"
