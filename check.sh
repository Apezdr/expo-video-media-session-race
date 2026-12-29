#!/bin/bash
# For each round the app runs, prints whether the playing player (B) has a media session.
# Start this, then press "Run 20 rounds" in the app.
#   ./check.sh            (one device attached)
#   ./check.sh -s SERIAL  (several attached)
ADB=(adb "$@")
"${ADB[@]}" logcat -c
kept=0
lost=0
while read -r line; do
  case "$line" in
    *"[race] round"*"check"*)
      if "${ADB[@]}" shell dumpsys media_session </dev/null | grep -q "ExpoVideoPlaybackService_"; then
        kept=$((kept + 1))
        echo "${line#*\[race\] }: media session present"
      else
        lost=$((lost + 1))
        echo "${line#*\[race\] }: NO MEDIA SESSION"
      fi
      ;;
    *"[race] done"*)
      break
      ;;
  esac
done < <("${ADB[@]}" logcat -v raw -s ReactNativeJS:V)
echo "Rounds with a media session: $kept. Rounds without: $lost."
