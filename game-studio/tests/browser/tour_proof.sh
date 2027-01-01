#!/bin/bash
# Does the tour find what is wrong? Four faults are put into the sown meadow, one at a time, and each must be found and called by its name; and with none put in, none of those may be said.
# Each is a short job of its own, with only the parts of the tour that are to find it.
#   ROOT=<a copy of the tree> tour_proof.sh <outDir> [tier]        (tour.mjs, FAULT; START: what a browser is started through, ./gpu.sh by itself)
cd "$(dirname "$0")"; OUT=${1:-/tmp/arcadia-tour-proof}; TIER=${2:-low}; mkdir -p "$OUT"; bad=0
# the fault, the word it must be called by, the parts of the tour, and of a stretch what is measured
for f in "none:jump|floating|flicker|vanishing:stretches,roots,shrink:levels,flicker" "pop:jump:stretches:levels" "float:floating:roots:" "fight:flicker:stretches:flicker" "sheet:vanishing:shrink:"; do
  IFS=: read -r fault word parts does <<< "$f"; [ "$fault" = none ] && put="" || put=$fault; rm -f "$OUT/$fault/tour.txt"
  FAULT=$put ONLY=${ONLY:-walk} PARTS=$parts DOES=$does ${START-./gpu.sh} timeout ${LIMIT:-118} node tour.mjs "$OUT/$fault" sown sun "$TIER" > "$OUT/$fault.log" 2>&1
  said=$(grep -E "^[0-9]+\. ($word) " "$OUT/$fault/tour.txt" 2>/dev/null | head -1)
  if [ ! -s "$OUT/$fault/tour.txt" ]; then echo "FAIL $fault: the tour did not finish"; bad=1
  elif [ "$fault" = none ]; then if [ -n "$said" ]; then echo "FAIL none: it said: $said"; bad=1; else echo "ok   with no fault put in it says none of them"; fi
  elif [ -n "$said" ]; then echo "ok   $fault: $said"; else echo "FAIL $fault: not found"; bad=1; fi
done
exit $bad
