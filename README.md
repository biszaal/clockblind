# Clockblind

A precision stopwatch party game for iOS and Android: start the clock, stop it at exactly the target (10.00 is the classic) and see how close you got.

- Source of truth: the Notion page "Clockblind — Game Design & Build Plan", built in five phases.
- Bundle id / package: `com.biszaal.clockblind`
- Stack: Expo SDK 58 (React Native 0.88), Expo Router, Reanimated 4, Jest (jest-expo), EAS development builds (not Expo Go).

## Status

- Phase 1, scaffold and timing spike: accepted 25 Nov 2026. The clock source is the touch timestamp (`nativeEvent.timestamp`).
- Phase 2, timing core, tests and solo mode: built, but the on-device check was skipped at Bishal's call. It covers Home, Solo setup, Round and Result, with bests and history kept on the device.
- Phase 3, pass-the-phone party and daily target: built. Party is a ranked reveal with one retry per void and rematch. The daily is one Blind target per UTC day, with the first attempt counted and a streak.
- Phase 4, share card, settings and polish: built. It adds a 1080 × 1920 result and party card shared through the system sheet, Settings (haptics, high contrast, reset stats, version, privacy placeholder), and large-text support.

The spike screen is still available in dev builds (Home, then "Timing spike") for the QA matrix. Timing rules are in `docs/timing.md`; brand is in `docs/brand/` and `src/ui/theme.ts`.

| Folder | What |
| --- | --- |
| `src/app/` | Routes: `index` (Home), `solo`, `round`, `daily`, `result`, `party/index` (setup), `party/play`, `spike` (dev only) |
| `src/timing/` | Pure timing logic: elapsed, format, grade, round state machine, targets, daily seed and streak |
| `src/party/` | Pure party state machine and ranking |
| `src/storage/` | On-device bests, daily records and last-50 history (AsyncStorage); never names |
| `src/ui/` | Theme, fonts and components (MainButton, RunningClock, GradePill, MissMeter, …) |
| `__tests__/` | Unit tests for `src/timing` and `src/storage` |

## Commands

```bash
npm test             # unit tests (src/timing)
npm run typecheck    # tsc --noEmit
npx expo lint
npx expo start --dev-client
```

## Development builds

```bash
eas init                                          # once: links the EAS project
eas build --profile development --platform ios
eas build --profile development --platform android
```

Every iOS profile pins `macos-tahoe-26.6-xcode-27.1`, because App Store Connect requires the iOS 26 SDK.
