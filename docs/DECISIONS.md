# Decisions

Clockblind follows the handoff of 25 Nov 2026 and the Notion page "Clockblind — Game Design & Build Plan". This note records those decisions, the phone readings that settled the clock, and the readings taken while building.

**Plan decision.** It is in the handoff. Change it only by changing the plan.

**Agent interpretation.** A reading of the plan made while building. Bishal can overrule it.

## The ones to check

| Topic | Kind | What was decided |
| --- | --- | --- |
| Touch timestamps | Plan decision | Elapsed time is `nativeEvent.timestamp` at finger down (`onPressIn`), for start and stop. Never `Date.now()`, and never the number on screen. The Phase 1 phones confirmed the two clocks share a base, so there is no fallback to `performance.now()`. See the readings below. |
| Displayed-error grading | Agent interpretation | Dead on means the truncated display equals the target (that part is the plan). The build also grades, prints the +/−, and picks the analytics band from that displayed error. 10,009 ms on a 10.00 target shows 10.00, error 0.00, Dead on. The raw milliseconds are kept for party ranking and for breaking a tie between bests. |
| Two-finger void | Agent interpretation | The plan voids "a second touch". The build voids when two fingers are on the screen at once. One stray tap away from the button does not void the round. A stop under 300 ms is still `too_fast`, which is the plan. |
| Rematch target | Agent interpretation | The plan says rematch keeps the same players and uses a new target. The build also keeps the visibility, and draws the new target at random from 3.00–15.00 s, never equal to the one just played. |
| No sound toggle | Agent interpretation | The plan says sound off by default. The app plays no sounds, so Settings has no sound switch. Sound stays off. |
| Allowlisted PostHog | Plan decision | Free-plan PostHog only. Session replay off. Autocapture off (no touch, screen or lifecycle capture). Events and properties are the allowlist in the handoff. No names, no exact times, no free text. Keys come from env vars and are never committed. |
| PostHog extras | Agent interpretation | A missing key or a missing host means the client is never created, and the host is not guessed (EU and US are different projects). Also off: person profiles, feature flags, GeoIP lookup, push. `before_send` drops any event that is not on the allowlist. |
| `DAILY_START_DATE`, `PRIVACY_POLICY_URL`, `STORE_URL` | Plan decision | The plan says not to invent these. They are placeholders in `src/config.ts` until Bishal sets them. See below. |
| iPad orientation | Agent interpretation | Phones stay portrait. iPad supports portrait and landscape, and Split View stays on. See below. |
| No in-app camera | Agent interpretation | Filming mode does not open the camera or the microphone. Players use the system screen recorder or another phone. |
| TikTok safe area | Agent interpretation | Key play UI stays out of the bottom 20%, the right 15% and the top 8% of the frame. Filming mode letterboxes 9:16. |
| Share fallback | Agent interpretation | The result is a 1080 × 1920 PNG. If that cannot be shared, the system sheet gets plain text instead. |

## Placeholders Bishal still sets

| Constant | Value now | What to do |
| --- | --- | --- |
| `DAILY_START_DATE` | `2026-12-14` | The UTC date of daily #1: the 1.0 launch day, set by Bishal on 13 Dec 2026. Earlier dates show no number. |
| `PRIVACY_POLICY_URL` | <https://biszaal.github.io/clockblind/privacy/> | `site/privacy/index.html`, published by the Pages workflow. Settings opens it; the in-app note is the fallback if the constant is ever emptied. |
| `STORE_URL` | empty | Paste the real store link when it exists. Until then the share card prints no URL. |

## Other plan decisions

- Store name Clockblind. Bundle id `com.biszaal.clockblind`. Phones portrait, iPad portrait and landscape. iOS and Android. Do not put "TikTok" in the name, icon or store title.
- Show time to 0.01 s by truncation, like a stopwatch. Store whole milliseconds.
- Void the round if the app leaves the foreground, or if the stop is under 300 ms. The message is "Void, try again", with no fake result.
- Solo: default target 10.00, also 5.00, 15.00, or a custom 1.00–15.00. Visible, Peek (first 3 s) or Blind. The plan allowed a custom target up to 60.00. That was tightened so a full attempt fits a short recording. See below.
- Party: 2–6 players, one phone. No result until everyone has played. Ties on equal milliseconds share a place. A voided turn gets one retry. Names stay on the device except on a share card the group chooses to share.
- Daily: one Blind target per UTC date, from a seeded hash of `clockblind-daily-YYYY-MM-DD`, between 3.00 and 15.00 s. The same date always gives the same target. The first finished attempt counts; later ones are Practice. Streak is local. Changing the phone’s date changes the target (honour system, accepted for the MVP).
- Share card is a 1080 × 1920 PNG through the system share sheet. If the picture cannot be made, the same sheet opens with plain text. Cancelling the sheet is not an error. The temp file is deleted afterwards. `STORE_URL` is printed only when it is not empty.
- On-device bests per target and visibility, and the last 50 attempts. No account, no ads, no purchases, no server, no leaderboard.
- Development builds, not Expo Go. Store submission is manual.

## Other readings Bishal can overrule

- **Leaving the foreground** includes iOS `inactive` (Control Centre, the notification shade, the app switcher, an incoming call), because those can show a clock.
- **Party reveal** prints the error to the millisecond (`+0.009 s`) so it matches the ranking. The time itself stays at 0.01 s.
- **Daily reroll.** If a day’s hash equals the previous day’s raw target, a fixed `…-reroll` seed is used, so two days in a row never match. That is about 1 day in 1,200. The first collision after `DAILY_START_DATE` is 2027-09-25 (checked from `2026-11-25`, the earlier placeholder, so it holds for `2026-12-14` too): the raw seed is 3.33 s, the same as 2027-09-24, and the reroll publishes 10.49 s. Checked by walking the raw seed and `dailyTargetMs` for 20 years (7,305 days) in Node. The Notion decision log says 27 Sep 2027 (2027-09-27). That date is off by two days: 2027-09-27 does not reroll.
- **Personal best.** The smaller displayed error wins. The smaller raw error breaks a tie. An exact tie keeps the older best.
- **Peek** hides the digits on the UI thread once the display passes 3.00 s. **Blind** never mounts them.
- **Phase 2 on a phone** was skipped at Bishal’s call. The device checklist in `docs/DEVICE_TEST_CHECKLIST.md` is still outstanding.
- **Round length.** Custom targets stop at 15.00 s, the same cap as the daily and a party rematch. The filmed challenge stays “Stop it on exactly 10.00. Blind.” A 60 s custom round does not fit a short recording. Presets are still 5.00, 10.00 and 15.00.
- **The result stays.** Nothing dismisses a result, a party reveal, or “Locked in” on a timer. The player leaves with a button. That is so a recording can hold on the score.

## iPad layout and filming

**Orientation.** `app.json` sets `orientation` to `portrait` and `ios.supportsTablet` to true. `ios.requireFullScreen` is left unset, so prebuild writes `UIRequiresFullScreen` false and fills `UISupportedInterfaceOrientations~ipad` with all four orientations (portrait, upside down, landscape left, landscape right). Apple rejects an iPad app that supports multitasking without those four (ITMS-90474). The iPhone mask follows Expo’s portrait setting, which is portrait and upside down. At launch, `expo-screen-orientation` locks phones to portrait-up. Android tablets are unlocked, because the activity starts portrait with the phones. The iPad is not locked at runtime.

**Trade-off.** Split View and Slide Over stay available, so the window can be a narrow column or a short landscape pane, and it can change mid-round. The layout reads `useWindowDimensions` and lays out again. A runtime orientation lock on iPad does not stick unless the app is full screen. On iOS 27, `UIRequiresFullScreen` no longer opts an app out of being resized, and Apple has deprecated it, so turning it on would drop Split View on older iPadOS and still not lock the window. If iOS 27 refuses the phone lock while the window is resizable (iPhone Mirroring, or an iPhone-sized window), the screen still follows the space it is given. The phone plist does not include landscape, so a normal iPhone stays portrait even when the lock is refused.

**No camera.** Filming mode is a setting. It hides extra controls, enlarges the clock and the result, and keeps them in the safe area. It does not request the camera or the microphone, and the app does not record. Players use the system screen recorder or another phone. Android `blockedPermissions` is unchanged: no read or write of external storage, and no system alert window. `expo-sharing` shares a cache file through a FileProvider. `react-native-view-shot` and `expo-screen-orientation` add no permissions.

**Safe area.** Fractions of the frame, in `src/ui/layout.ts`: top 8% (status and username), right 15% (like, comment, share), bottom 20% (captions), left 4% (breathing room only). Home, the round, the result and the party screens use these on the whole window, so the stop button and the score sit above the caption band. Filming mode instead centres a 9:16 frame and applies the same fractions inside it, which matters when a landscape iPad recording is cropped.

**Sharing.** “Share result” captures the off-screen card at 1080 × 1920 with `react-native-view-shot` and opens the system sheet with `expo-sharing`. The card shows the name, the challenge, the score, the miss in milliseconds, the verdict, and the UTC date. A daily card also shows the daily number. `STORE_URL` is included only when `src/config.ts` has a non-empty value. If sharing a file is unavailable, or the capture throws, the React Native `Share` API opens the sheet with the same facts as plain text. Cancelling is not an error. The temp PNG is deleted. No server, no account, no ads, no purchases.

**Analytics.** `result_shared` (`card`, `via` of `image` or `text`) and `filming_mode_toggled` (`enabled`) go through the allowlist. The picture path also sends the existing `share_opened`. Replay and autocapture stay off. No names and no exact times.

## Phase 1 readings (25 Nov 2026)

Twenty runs on each phone, aiming at 10.00. These are what settled "touch timestamps, no fallback".

| Phone | Median gap | Worst gap | Handler delay |
| --- | --- | --- | --- |
| iPhone, iOS 27.2.1 | 3.0 ms | 90.1 ms | 14–21 ms |
| Samsung SM-S948B, Android 37 | 2.3 ms | 114.4 ms | 4–10 ms |

The clocks share a base on both phones. The median gap is inside about 5 ms. A few runs were worse than that; the decision was still to keep the touch timestamp. Full notes are in `docs/timing.md`.
