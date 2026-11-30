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

## Placeholders Bishal still sets

| Constant | Value now | What to do |
| --- | --- | --- |
| `DAILY_START_DATE` | `2026-11-25` | The UTC date of daily #1. Set the real launch date. Earlier dates show no number. |
| `PRIVACY_POLICY_URL` | empty | Host `docs/PRIVACY.md` and paste the URL here. Until then, Settings opens the in-app note. |
| `STORE_URL` | empty | Paste the real store link when it exists. Until then the share card prints no URL. |

## Other plan decisions

- Store name Clockblind. Bundle id `com.biszaal.clockblind`. Portrait. iOS and Android. Do not put "TikTok" in the name, icon or store title.
- Show time to 0.01 s by truncation, like a stopwatch. Store whole milliseconds.
- Void the round if the app leaves the foreground, or if the stop is under 300 ms. The message is "Void, try again", with no fake result.
- Solo: default target 10.00, also 5.00, 15.00, or a custom 1.00–60.00. Visible, Peek (first 3 s) or Blind.
- Party: 2–6 players, one phone. No result until everyone has played. Ties on equal milliseconds share a place. A voided turn gets one retry. Names stay on the device except on a share card the group chooses to share.
- Daily: one Blind target per UTC date, from a seeded hash of `clockblind-daily-YYYY-MM-DD`, between 3.00 and 15.00 s. The same date always gives the same target. The first finished attempt counts; later ones are Practice. Streak is local. Changing the phone’s date changes the target (honour system, accepted for the MVP).
- Share card is a 1080 × 1920 PNG through the system share sheet. Cancelling the sheet is not an error. The temp file is deleted afterwards.
- On-device bests per target and visibility, and the last 50 attempts. No account, no ads, no purchases, no server, no leaderboard.
- Development builds, not Expo Go. Store submission is manual.

## Other readings Bishal can overrule

- **Leaving the foreground** includes iOS `inactive` (Control Centre, the notification shade, the app switcher, an incoming call), because those can show a clock.
- **Party reveal** prints the error to the millisecond (`+0.009 s`) so it matches the ranking. The time itself stays at 0.01 s.
- **Daily reroll.** If a day’s hash equals the previous day’s raw target, a fixed `…-reroll` seed is used, so two days in a row never match. That is about 1 day in 1,200. The first collision from `DAILY_START_DATE` (`2026-11-25`) is 2027-09-25: the raw seed is 3.33 s, the same as 2027-09-24, and the reroll publishes 10.49 s. Checked by walking the raw seed and `dailyTargetMs` for 20 years (7,305 days) in Node. The Notion decision log says 27 Sep 2027 (2027-09-27). That date is off by two days: 2027-09-27 does not reroll.
- **Personal best.** The smaller displayed error wins. The smaller raw error breaks a tie. An exact tie keeps the older best.
- **Peek** hides the digits on the UI thread once the display passes 3.00 s. **Blind** never mounts them.
- **Phase 2 on a phone** was skipped at Bishal’s call. The device checklist in `docs/DEVICE_TEST_CHECKLIST.md` is still outstanding.

## Phase 1 readings (25 Nov 2026)

Twenty runs on each phone, aiming at 10.00. These are what settled "touch timestamps, no fallback".

| Phone | Median gap | Worst gap | Handler delay |
| --- | --- | --- | --- |
| iPhone, iOS 27.2.1 | 3.0 ms | 90.1 ms | 14–21 ms |
| Samsung SM-S948B, Android 37 | 2.3 ms | 114.4 ms | 4–10 ms |

The clocks share a base on both phones. The median gap is inside about 5 ms. A few runs were worse than that; the decision was still to keep the touch timestamp. Full notes are in `docs/timing.md`.
