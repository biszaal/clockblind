# Store art

Screenshots and the Play feature graphic for App Store Connect and Play Console. Listing text is in `docs/STORE_LISTING.md`.

| Folder or file | Device | Size | Store slot |
| --- | --- | --- | --- |
| `screenshots/iphone-6.9/` | iPhone 18 Pro Max simulator | 1320 × 2868 | App Store, iPhone 6.9" |
| `screenshots/ipad-13/` | iPad Pro 13-inch (M5) simulator | 2064 × 2752, and 2752 × 2064 for the landscape shot | App Store, iPad 13" |
| `screenshots/android-phone/` | not yet: see below | 1080 × 1920 or larger | Play, phone screenshots |
| `feature-graphic.png` | rendered from `docs/brand/clockblind-feature-graphic.svg` | 1024 × 500, opaque | Play, feature graphic |

All shots are from a Release build in dark mode, with the status bar set to 9:41, full battery and full signal. The numbers in the file names are the order to upload them in.

## What each shot shows

1. Home. On iPad the solo bests sit beside the modes.
2. A Blind round while the clock runs: the digits are hidden.
3. A result: 10.00 target, stopped at 10.01. This one is opened with a deep link to the result screen, so the score is chosen rather than played.
4. A Visible round while the clock runs.
5. A party of four, played through to the ranked reveal.
6. Solo setup: the target and the clock choice.
7. iPad only: Home in landscape, two columns.

Everything except shot 3 is played for real by the flow, so the times change from run to run.

**Android is not captured yet.** The flow is ready (`flows/screenshots-android.yaml`); run `capture.sh` on Android when the emulator is free. On a 411 × 731 dp phone (the Pixel emulator with a 1080 × 1920 display override), some content starts below the fold: Home's Solo and Party rows, the fourth player on the party reveal, and the result's meter and grade. All of it scrolls into view, so this is not a bug, but those shots show less than the iPhone ones. The iPad landscape result has its Best row below the fold for the same reason, so it is not in the set.

Home shows "Daily #20" because `DAILY_START_DATE` is still the placeholder. Re-capture after the launch date is set if the daily number should read low.

## Re-capture

Install a Release build on the simulator or emulator, then run the script with its id and the folder name:

```bash
npx expo run:ios --configuration Release --device <simulator-udid>
store/capture.sh <simulator-udid> iphone-6.9

xcrun simctl install <ipad-udid> <path to the Release-iphonesimulator Clockblind.app>
store/capture.sh <ipad-udid> ipad-13

ORG_GRADLE_PROJECT_reactNativeArchitectures=arm64-v8a npx expo run:android --variant release --device Pixel_10_Pro_XL
store/capture.sh emulator-5554 android-phone
```

`capture.sh` needs [Maestro](https://maestro.dev) and ffmpeg. The flows are in `flows/`. Re-render the feature graphic with `npm run brand`.

Things the flows work around, in case a run fails:

- Maestro waits for the screen to stop moving before it taps or takes a picture. A running Visible clock never stops, so a Visible round stops seconds late. The seed rounds are Blind for that reason.
- iOS 27 can ask "Open in “Clockblind”?" before following a `clockblind://` link. `flows/open-prompt.yaml` taps Open by position, because a tap on it by text is ignored.
- The first tap after STOP is lost under automation, so the party flow taps the "Locked in" heading first. The device checklist has a row to check this on real phones.
- Maestro's iOS landscape screenshots are portrait pixels with an EXIF rotation. `capture.sh` re-encodes them upright with ffmpeg and strips the tag (`strip-exif.py`).
- Under heavy load the iOS driver can take minutes to start. Set `MAESTRO_DRIVER_STARTUP_TIMEOUT` (milliseconds) higher if it times out.

Do not put "TikTok" on any store image.
