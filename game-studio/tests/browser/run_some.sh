#!/bin/bash
# some of the browser suites, by name, one after another:   run_some.sh <tag> studio game_phone ...     (Q, ROOT and PAGE pass through)
cd "$(dirname "$0")"
T=$1; shift; mkdir -p /tmp/$T; : > /tmp/$T/summary.txt
declare -A FILE=( [fight]=fight_test.mjs [quality]=quality_test.mjs [steady]=steady_test.mjs [overlook]=overlook_test.mjs [controls]=controls_test.mjs [rules]=rules_test.mjs [soft]=soft_test.mjs [motion]=motion_test.mjs [studio]=studio_test.mjs [chat]=chat_test.mjs [game]=game_test.mjs [model]=model_test.mjs [char]=char_test.mjs [sound]=sound_test.mjs [score]=score_test.mjs [tow]=tow_test.mjs [water]=water_test.mjs [audio]=audio_test.mjs [learn]=learn_test.mjs [cycleb]=cycleb_test.mjs [player]=player_test.mjs [cloud]=cloud_test.mjs [lessons]=lessons_test.mjs [shelf]=shelf_test.mjs [talk]=talk_test.mjs [pad]=pad_test.mjs [alley]=alley_test.mjs [grass]=grass_test.mjs [setoff]=setoff_test.mjs [export]=export_test.mjs )
for name in "$@"; do
  base=${name%_phone}; arg=""; [ "$name" != "$base" ] && arg=phone
  ./gpu.sh timeout ${LIMIT:-1500} node ${FILE[$base]} /tmp/$T/$name $arg > /tmp/$T/$name.log 2>&1
  echo "$name: $(grep -E '^[0-9]+ passed' /tmp/$T/$name.log || echo 'did not finish') | $(tail -1 /tmp/$T/$name.log | cut -c1-120)" >> /tmp/$T/summary.txt
done
echo done >> /tmp/$T/summary.txt
