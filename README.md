# Clockblind

A precision stopwatch party game for iOS and Android: start the clock, stop it at exactly the target (10.00 is the classic) and see how close you got.

- Source of truth: the Notion page "Clockblind — Game Design & Build Plan", built in five phases.
- Bundle id / package: `com.biszaal.clockblind`
- Stack: Expo SDK 58 (React Native 0.88), Expo Router, Reanimated 4, Jest (jest-expo), EAS development builds (not Expo Go).

## Status

- Phase 1, scaffold and timing spike: accepted 25 Nov 2026. The clock source is the touch timestamp (`nativeEvent.timestamp`).
- Phase 2, timing core, tests and solo mode: built, but the on-device check was skipped at Bishal's call. It covers Home, Solo setup, Round and Result, with bests and history kept on the device.
- Phase 3, pass-the-phone party and daily target: built. Party is a ranked reveal with one retry per void and rematch. The daily is one Blind target per UTC day, with the first attempt counted and a streak.
- Phase 4, share card, settings and polish: built. It adds a 1080 × 1920 result and party card shared through the system sheet (plain text if the picture cannot be shared), Settings (haptics, high contrast, filming mode, reset stats, version, privacy note), and large-text support.
- iPad: supported in portrait and landscape, including Split View. Phones stay portrait. Layout follows the window size (`src/ui/layout.ts`). Filming mode, in Settings, keeps the round and the result in a 9:16-safe frame and does not use the camera.
- Phase 5, analytics and store notes: built. PostHog is allowlisted, with replay and autocapture off, and is stubbed when `EXPO_PUBLIC_POSTHOG_API_KEY` or `EXPO_PUBLIC_POSTHOG_HOST` is unset. Store copy is in `docs/STORE_LISTING.md`, the privacy note in `docs/PRIVACY.md`, and the phone-only checks in `docs/DEVICE_TEST_CHECKLIST.md`.

The spike screen is still available in development builds (Home, then Spike) for the QA matrix. Timing rules are in `docs/timing.md`. Plan decisions and the readings taken while building are in `docs/DECISIONS.md`. Brand is in `docs/brand/` and `src/ui/theme.ts`.

| Folder | What |
| --- | --- |
| `src/app/` | Expo Router screens. See Routes. |
| `src/timing/` | Pure timing logic: elapsed, format, grade, round state machine, targets, daily seed and streak |
| `src/party/` | Pure party state machine and ranking |
| `src/storage/` | On-device bests, daily records and last-50 history (AsyncStorage); never names |
| `src/settings/` | Haptics, high contrast and filming mode, stored on the device. No sound setting |
| `src/ui/layout.ts` | Window breakpoints, type scale, touch size, and the filming safe area |
| `src/ui/` | Theme, fonts and components (MainButton, RunningClock, GradePill, MissMeter, …) |
| `src/analytics/` | PostHog wrapper. Allowlisted events only; stubbed with no key. Includes `result_shared` and `filming_mode_toggled` |
| `__tests__/` | Unit tests for timing, storage, party, settings, share text and analytics |

## Routes

| Route | Screen |
| --- | --- |
| `/` | Home |
| `/solo` | Solo setup |
| `/round` | Solo round |
| `/result` | Solo or daily result |
| `/daily` | Daily round |
| `/party` | Party setup |
| `/party/play` | Party turns and the reveal |
| `/settings` | Settings |
| `/privacy` | Privacy note, until a hosted URL is set |
| `/spike` | Timing spike, development builds only |

## Commands

```bash
npm test             # Jest
npm run typecheck    # tsc --noEmit
npx expo lint
npx expo start --dev-client
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npx tsc --noEmit`, `npx expo lint` and `npx jest --ci` on pull requests and on pushes to `main`. It uses no secrets.

## Analytics

PostHog starts only when both of these are set:

- `EXPO_PUBLIC_POSTHOG_API_KEY` — the public project token
- `EXPO_PUBLIC_POSTHOG_HOST` — `https://eu.i.posthog.com` or `https://us.i.posthog.com`

If either is missing, the client is not created and nothing is sent. The host is not guessed. Copy `.env.example` to `.env` for a local build. `.env` is gitignored; do not commit a key. For a store build, set the same two variables in the EAS environment. Replay and autocapture are off. The event list is in `docs/timing.md` and `docs/DECISIONS.md`.

## Development builds

```bash
eas init                                          # once: links the EAS project
eas build --profile development --platform ios
eas build --profile development --platform android
eas build --profile production --platform ios     # store build; set the PostHog env vars first if analytics should be on
eas build --profile production --platform android
```

Every iOS profile pins `macos-tahoe-26.6-xcode-27.1`, because App Store Connect requires the iOS 26 SDK.
