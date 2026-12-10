# Timing: what the clocks are based on

Checked against the React Native 0.88.1 source in `node_modules` on 25 Nov 2026 (New Architecture / Fabric, the default). The Phase 1 spike confirms it on real phones; record the results in the Notion decision log.

## `nativeEvent.timestamp` on a press event

| Platform | Source | Base | Resolution |
| --- | --- | --- | --- |
| iOS | `RCTSurfaceTouchHandler.mm`: `RCTHighResTimeStampFromSeconds(uiTouch.timestamp)`, sent to JS by `BaseTouch.cpp` as `timeStamp.toDOMHighResTimeStamp()` | `UITouch.timestamp`: seconds since boot on the mach clock (stops during sleep), × 1000 | Fractional ms |
| Android | `TouchEvent.kt`: `init(…, motionEvent.eventTime)`, sent by `TouchesHelper.kt` as `timestamp` | `MotionEvent.getEventTime()`: the `SystemClock.uptimeMillis()` base (CLOCK_MONOTONIC) | Whole ms |

## `performance.now()`

`NativePerformance::now()` returns `HighResTimeStamp::now()` (`ReactCommon/react/timing/primitives.h`). On Apple this reads the mach clock (`machAbsoluteTimeToSteadyClockTimePoint`). Elsewhere it is `std::chrono::steady_clock`, which is CLOCK_MONOTONIC on Android.

## So

- **The two clocks should share a base on both platforms**, which is why the spike can show a "handler delay" (performance.now() at the top of the handler minus the touch timestamp). If the spike shows a delay outside 0–5 s, it prints "n/c" (not comparable) instead of a number.
- Elapsed from touch timestamps does not depend on when the JS handler runs, so JS-thread jank can't change the result. Elapsed from `performance.now()` does: it carries the difference between the stop and start handler delays. With "Busy JS" on, expect perf elapsed to be off by up to ~200 ms while native elapsed stays put.
- Android timestamps are whole milliseconds, so expect about ±1 ms of quantisation in the native-vs-perf gap there.
- Touch sampling and display latency happen before the timestamp is taken, and are about the same for both taps, so they mostly cancel out in elapsed time. There is no calibration step in the MVP.
- Never use `Date.now()` for elapsed time: wall-clock time can jump (NTP, manual changes).

## Phase 1 result (25 Nov 2026, real phones, 20 runs each)

| Phone | Median gap | Worst gap | Handler delay |
| --- | --- | --- | --- |
| iPhone, iOS 27.2.1 | 3.0 ms | 90.1 ms | 14–21 ms |
| Samsung SM-S948B, Android 37 | 2.3 ms | 114.4 ms | 4–10 ms |

The clocks share a base on both phones. Decision: elapsed time comes from `nativeEvent.timestamp`, with no fallback.

## Phase 2 rules, as built

- **Stored value:** elapsed time is truncated to whole ms (`toWholeMs`) and stored. Every number on screen is derived from that stored value.
- **Error and grade use the displayed time.** `displayErrorHundredths` takes the truncated display minus the target. A 10,009 ms stop shows 10.00, so on a 10.00 target it is "Dead on" with an error of 0.00, even though the raw error is +9 ms. The grade bands (Dead on, then ≤ 0.05, ≤ 0.10, ≤ 0.25, then Off) apply to this displayed error, so the +/- on screen always agrees with the grade. The raw ms error is kept for tie-breaks and future analytics.
- **Personal best:** the smaller displayed error wins, the smaller raw ms error breaks a tie, and an exact tie keeps the older best. Bests are kept per target and visibility.
- **Voids** (`src/timing/round.ts`):
  - **too_fast:** a stop under 300 ms (a quick double tap).
  - **background:** the app state is anything but `active` mid-run. That includes iOS `inactive` (control centre, notification centre, app switcher, an incoming call), because each of these can show a clock.
  - **second_touch:** two fingers on the screen at once during a run, caught by the screen's `onTouchStart` and the button's `onPressIn` (`touches.length > 1`). A single stray tap elsewhere on the screen does not void, so an accidental brush doesn't cost a run.
- **Peek** hides the digits on the UI thread once the display passes 3.00 s. **Blind** never mounts the running digits at all, so there is nothing that could flash.
- **Debug log:** in development builds, each stop logs `[round] raw … ms -> stored … ms -> shows …` to the Metro console.

**Scheduled start (Stage).** In Stage the host counts down and the round starts at an agreed instant instead of on a tap. `RoundStage` takes `goAtTs`, a local timestamp on the touch-timestamp base (comparable with `performance.now()`). The reducer goes `idle` → `armed` → `running`: `go` sets `startTs` to the scheduled `goAtTs`, not to when `go` happened to be dispatched, so a late `requestAnimationFrame` tick costs nothing. Elapsed is the stop tap's `nativeEvent.timestamp` minus `goAtTs`, then the same `toWholeMs` truncation and 300 ms too-fast rule. Presses while `armed` are ignored, and with `goAtTs` set a press never starts the clock (no press-to-start, no retry after a void). Leaving the app or a second finger voids during the countdown as well as mid-run. The 3-2-1 and the Go check poll `performance.now()` every animation frame. The running display counts from `goAtTs` using the UI-thread frame timestamp (`frame.timestamp`, the display link on iOS and the Choreographer frame time on Android, the same monotonic clocks); it is cosmetic only and the result never comes from it.

All three modes (solo, daily, party) run a round through the same `src/ui/RoundStage.tsx`, so the rules above apply everywhere.

## Phase 3 rules, as built

**Daily target** (`src/timing/daily.ts`)

- **Seed:** FNV-1a then the murmur3 finaliser over `clockblind-daily-YYYY-MM-DD`, using the UTC date. That gives 3.00–15.00 s in whole hundredths (1,201 possible values). It is plain 32-bit integer maths, so every phone computes the same number. Golden values are pinned in `__tests__/timing/daily.test.ts`; never change the algorithm.
- **Reroll:** if a day's hash equals the previous day's raw target, a fixed reroll seed (`…-reroll`) is used, so the target never repeats two days running. This affects about 1 day in 1,200. The first is 2027-09-25, and the test checks ten years.
- **Counting:** always Blind. The first finished (not voided) attempt of a UTC day counts; later ones are labelled Practice. The UTC date is fixed when the daily screen opens.
- **Daily number:** #1 is `DAILY_START_DATE` in `src/config.ts`. It is a placeholder (2026-11-25) that Bishal sets at launch; dates before it show no number.
- **Streak:** consecutive UTC days with a counted daily, ending today. It stays alive through today if yesterday was played.
- **Honour system:** changing the phone's date changes the target. This was accepted for the MVP.

**Party** (`src/party/party.ts`)

- **Turn flow:** pass, then play, then locked in, repeated for each player, then the reveal. The result is never on screen before the reveal: the round screen is replaced by "Locked in" in the same render, and the running display is reset rather than frozen on the result.
- **Retry:** a voided turn gets one retry. A second void records no time, and that player is listed last as "No time".
- **Ranking:** by absolute whole-ms error, closest first. Equal ms share a place (1, 1, 3), and early and late count the same. Because ranking is per ms, the reveal shows the error to the millisecond (`+0.009 s`); times are still truncated to 0.01 s.
- **Rematch:** keeps the same players and visibility, with a new random target from 3.00–15.00 s that is never the same as the last one. "Change players" goes back to setup with the names still filled in.
- **Names:** kept only in memory and route params. They are never written to storage or analytics. Party rounds are not saved to history.

## Phase 4: sharing, settings and accessibility, as built

**Share card** (`src/share/`)

- **Capture:** the card is laid out off-screen at exactly `1080 / PixelRatio` dp wide, so react-native-view-shot captures a pixel-exact 1080 × 1920 PNG (9:16) on every phone. It then goes to the system share sheet through expo-sharing. If the file cannot be shared, the React Native `Share` API opens the sheet with the same facts as plain text. Closing the sheet is not treated as an error, and the temp PNG is always released (`releaseCapture`) afterwards.
- **Solo and daily card:** the challenge, the target, the stopped time, the miss in milliseconds, a short verdict, the error ("+0.04 s late on 8.37" or "Dead on 10.00"), the grade, a visibility badge, "Solo", "Daily #N" or "Daily #N · Practice", the UTC date, the app name and a challenge line. It always uses the dark brand palette, whatever the phone's theme. `STORE_URL` is printed only when it is not empty.
- **Party card:** the ranked list with the names players typed. Those names only leave the phone if the group chooses to share.
- **No URL yet:** `STORE_URL` in `src/config.ts` is empty until real store links exist.

**Settings** (`src/app/settings.tsx`, stored under `clockblind:settings:v1`)

- **Haptics:** on by default. Every haptic goes through `useHaptics`.
- **High contrast:** off by default. It swaps in `highContrastDark` and `highContrastLight`.
- **Filming mode:** off by default. It hides extra controls and enlarges the clock and the result. It does not use the camera.
- **No sound setting:** the MVP plays no sounds, so there is nothing to switch. That is the “sound off by default” decision.
- **Privacy policy:** `PRIVACY_POLICY_URL` is empty until the note in `docs/PRIVACY.md` is hosted. Settings opens an in-app copy of that note in the meantime, and opens the hosted page once the constant is set.
- **Version** comes from `app.json`.
- **Reset my stats** asks for confirmation, then clears bests, history and daily records. Settings are kept.

**Accessibility**

- All text scales with the system font size except the big timer and result digits (`allowFontScaling={false}`, and results shrink to fit). The share card is fixed size.
- The main button has an accessibility label ("Start the clock" or "Stop the clock") and the hint "Counts the moment you touch".
- The main button sits in a fixed slot at the bottom of the round screen, so it is in the same place every round.

## Phase 5: analytics, as built

**PostHog** (`src/analytics/`)

- **Stub:** if `EXPO_PUBLIC_POSTHOG_API_KEY` or `EXPO_PUBLIC_POSTHOG_HOST` is missing, PostHog is never constructed and no event is sent. The host is not guessed.
- **Replay and autocapture:** `enableSessionReplay` is false, and the app does not use `PostHogProvider` (that provider is what turns on touch and screen capture). Lifecycle events are off. A `before_send` hook drops any event that is not on the allowlist, and strips names and device-name identifiers. The project `token` property is kept because PostHog ingest rejects events without it.
- **Allowlist:** `app_opened`, `round_started`, `round_finished`, `round_voided`, `party_finished`, `daily_finished`, `share_opened`, `result_shared`, `filming_mode_toggled`, `settings_changed`. Error bands use the displayed hundredths, so a 10,009 ms stop on a 10.00 target is band `0`. No exact times, no names, no free text. `result_shared` carries `card` and `via` (`image` or `text`). `filming_mode_toggled` carries `enabled`.
- **Not sent:** person profiles, feature flags, GeoIP lookup, push tokens, session replay. The session-replay package is not installed.

## Stage sync check — how to run it

The dev-only screen `src/app/stage-sync.tsx` (open `clockblind://stage-sync` in a development build) checks that Stage starts every device's clock at the same instant. Nothing in the real Stage UI is built until it passes.

- **Setup:** an iPad as host plus at least one iPhone and one Android phone. Run it twice: once with everyone on the home Wi-Fi, then with the phones on the iPad's personal hotspot. Turn auto-lock off and brightness up on every device.
- **On the iPad:** tap Host. **On each phone:** check the name, tap Find hosts, then tap the iPad. Wait until the phone shows `syncOk true` and the iPad lists it as `sync ok`. Fire needs only one synced player, so iPad plus one phone also works.
- **Each trial:** start filming all screens together at 240 fps (one frame is 4.17 ms), then tap Fire. Three seconds later every screen turns white for about 100 ms and shows `frameLateMs`: how far after the scheduled Go the flashing frame was (display refresh, not sync). Each screen keeps its last 10 values. Each phone then reports "no time", so the round closes and Fire works again.
- **Skew per trial**, for each pair of devices A and B: count the frames from A's flash to B's flash (negative if B flashed first), then skew = |frames × 4.17 ms − (B's `frameLateMs` − A's `frameLateMs`)|. Subtracting the `frameLateMs` difference takes out where each display happened to be in its refresh cycle, leaving the sync error. The worst pair is that trial's skew. Expect ±4 ms of video quantisation on top.
- **Repeat** 10 trials per setup.
- **Pass:** worst corrected skew ≤ 8 ms and median ≤ 4 ms, in both setups. If it fails, stop and revisit the sync design before building the Stage screens.

## Stage sync result

To be filled in after the device check.

| Setup | Devices | Trials | Median skew | Worst skew | Pass? |
| --- | --- | --- | --- | --- | --- |
| Home Wi-Fi | | | | | |
| iPad personal hotspot | | | | | |
