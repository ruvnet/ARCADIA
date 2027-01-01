#!/bin/bash
# One headless browser at a time on this two-core machine: every browser job goes through this lock and waits its turn, first come,
# first served (a queue of tickets in front of the lock: the lock alone lets whoever asks at the right moment in first).
#   ./gpu.sh node some_test.mjs args...
D=/tmp/arcadia-gpu.q; mkdir -p "$D"
exec 9>"$D/.lock"; flock 9; n=$(( $(cat "$D/.count" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$D/.count"; T="$D/t$(printf %09d "$n")"; echo $$ > "$T"; flock -u 9; exec 9>&-
while :; do
  ahead=0
  for f in "$D"/t*; do [ "$f" = "$T" ] && break; p=$(cat "$f" 2>/dev/null); if [ -n "$p" ] && kill -0 "$p" 2>/dev/null; then ahead=1; break; else rm -f "$f"; fi; done
  [ "$ahead" = 0 ] && break; sleep 0.5
done
exec flock /tmp/arcadia-gpu.lock "$@"
