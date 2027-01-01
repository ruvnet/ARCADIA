#!/bin/bash
# every browser suite, one after another (one headless Chrome at a time), each to its own log   (ROOT, Q and PAGE pass through)
# the two cloud suites need the local server: (cd ../../cloud && npm run dev)
cd "$(dirname "$0")"
T=${1:-s8}; mkdir -p /tmp/$T
for job in "studio_test.mjs:studio:" "studio_test.mjs:studio_phone:phone" "chat_test.mjs:chat:" "game_test.mjs:game:" "game_test.mjs:game_phone:phone" "model_test.mjs:model:" "model_test.mjs:model_phone:phone" "char_test.mjs:char:" "char_test.mjs:char_phone:phone" "sound_test.mjs:sound:" "score_test.mjs:score:" "tow_test.mjs:tow:" "water_test.mjs:water:" "sound_test.mjs:sound_phone:phone" "audio_test.mjs:audio:" "learn_test.mjs:learn:" "learn_test.mjs:learn_phone:phone" "cycleb_test.mjs:cycleb:" "cycleb_test.mjs:cycleb_phone:phone" "player_test.mjs:player:" "player_test.mjs:player_phone:phone" "lessons_test.mjs:lessons:" "lessons_test.mjs:lessons_phone:phone" "cloud_test.mjs:cloud:" "cloud_test.mjs:cloud_phone:phone" "shelf_test.mjs:shelf:" "shelf_test.mjs:shelf_phone:phone" "talk_test.mjs:talk:" "talk_test.mjs:talk_phone:phone" "pad_test.mjs:pad:" "surf_test.mjs:surf:" "alley_test.mjs:alley:" "alley_test.mjs:alley_phone:phone"; do
  IFS=: read -r file name arg <<< "$job"
  ./gpu.sh timeout 1500 node $file /tmp/$T/$name $arg > /tmp/$T/$name.log 2>&1
  echo "$name: $(grep -E '^[0-9]+ passed' /tmp/$T/$name.log || echo 'did not finish') | $(tail -1 /tmp/$T/$name.log | cut -c1-120)" >> /tmp/$T/summary.txt
done
echo done >> /tmp/$T/summary.txt
