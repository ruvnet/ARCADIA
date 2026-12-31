#!/bin/sh
# Clips from a phone to moves in the game, in five steps:   tools/mocap/capture.sh <session folder> <pose_landmarker_heavy.task> [--add]
# The folder holds the clips and a session.json that names them (session.py says what may be in it). ARCADIA_PYTHON has numpy, scipy,
# OpenCV and mediapipe; ffmpeg is on the path. The model is Google's, from https://storage.googleapis.com/mediapipe-models/ (Apache-2.0).
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd); PY=${ARCADIA_PYTHON:-python3}; S=$1; cd "$HERE"
node "$ROOT/tools/people/rig_json.mjs" > "$S/rig.json"
$PY track.py "$S" "$2"
grep -q '"down"' "$S/session.json" || $PY lens.py "$S"
$PY fit.py "$S"
$PY retarget.py "$S" "$S/rig.json"
$PY pack.py "$S" "$S/rig.json" "$ROOT/engine/figure/moves-data.js" $3
echo "Now say in engine/figure/moves.js which frames of which clip are which move."
