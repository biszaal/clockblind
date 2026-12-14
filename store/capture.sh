#!/usr/bin/env bash
# Captures the store screenshots on one booted simulator or emulator.
#
#   store/capture.sh <ios-simulator-udid | android-serial> <folder name under store/screenshots>
#
# The Release build must already be installed on the device:
#   npx expo run:ios --configuration Release --device <udid>
#   npx expo run:android --variant release --device <avd>
# Sets dark mode and a clean status bar (9:41, full battery and signal), then runs
# the Maestro flows: screenshots.yaml on iOS (plus ipad-landscape.yaml on iPad),
# screenshots-android.yaml on Android. Needs ffmpeg. Maestro writes screenshots only into its
# own output folder, so the run goes to a temporary folder and the PNGs are copied out.
set -euo pipefail

device="$1"
name="$2"
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/store/screenshots/$name"
mkdir -p "$out"

flows=(screenshots.yaml)
if xcrun simctl list devices | grep -q "$device"; then
  case "$name" in ipad*) flows+=(ipad-landscape.yaml) ;; esac
  xcrun simctl ui "$device" appearance dark
  xcrun simctl status_bar "$device" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
    --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100
else
  adb="adb -s $device"
  $adb shell cmd uimode night yes
  $adb shell settings put global sysui_demo_allowed 1
  # Leave demo mode first: entering it again on top of an old session stacks extra network icons.
  $adb shell am broadcast -a com.android.systemui.demo -e command exit
  $adb shell am broadcast -a com.android.systemui.demo -e command enter
  $adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
  $adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
  $adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e fully true -e mobile hide -e airplane hide -e nosim hide
  $adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
  $adb shell am broadcast -a com.android.systemui.demo -e command status -e volume hide -e bluetooth hide -e location hide -e alarm hide -e sync hide -e mute hide -e speakerphone hide -e zen hide
  flows=(screenshots-android.yaml)
fi

run="$(mktemp -d)"
cd "$root/store/flows"
for flow in "${flows[@]}"; do
  MAESTRO_DRIVER_STARTUP_TIMEOUT="${MAESTRO_DRIVER_STARTUP_TIMEOUT:-300000}" \
    maestro --device "$device" test --test-output-dir "$run" "$flow"
done
# Maestro's iOS landscape shots are portrait pixels with an EXIF orientation tag.
# Re-encode with the rotation applied (ffmpeg applies it on read), then drop the tag.
find "$run" -name '0[0-9]-*.png' | while read -r shot; do
  ffmpeg -nostdin -loglevel error -y -i "$shot" -map_metadata -1 "$out/$(basename "$shot")"
done
python3 -I "$root/store/strip-exif.py" "$out"/*.png
echo "Saved to $out:"
ls "$out"
