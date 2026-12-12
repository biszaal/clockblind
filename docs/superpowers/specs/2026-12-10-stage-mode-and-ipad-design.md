# Stage mode and iPad support: design

Date: 10 Dec 2026. Status: draft for Bishal's approval.

## Why

Bishal wants Clockblind to be the game people film for TikTok challenge videos. The picture: an iPad stands facing a group, filming them with its front camera, with the timer drawn over the video. Each player holds their own phone. The iPad counts down "3, 2, 1, Go", everyone's clock starts at the same instant, and each player taps Stop on their phone when they think the target has passed. The iPad then reveals who got closest, live on camera. Joining has to be quick and painless, and the timing has to be as exact as solo play: a slow network must never change anyone's time.

This is two pieces of work, shipped in order:

1. **iPad support.** Small. Clockblind runs properly on iPad (and large Android screens) instead of as a scaled-up phone app. Stage mode needs it.
2. **Stage mode.** A project. The connected iPad-plus-phones game described above.

## Goals

- iPad is a first-class device: every existing screen looks deliberate on iPad, in any window size.
- Stage mode: one host device (designed for iPad) plus 2–6 player phones, iPhone and Android mixed, on the same Wi-Fi.
- Everyone's clock starts at the same synced "Go"; each player only taps Stop.
- A player's time is as exact as in solo play. Network delay or jitter can delay when a result shows up, never what it is.
- Joining takes one tap per phone once the host is open, with no codes, accounts or internet.
- The host screen is built to be filmed: front camera, timer and reveal on top, readable from a few metres away.

## Non-goals (v1)

- In-app recording or a record button. Players use the host's built-in screen recorder, which already captures the camera view and the overlay. A record button (for example ReplayKit on iOS) is a later step.
- Online play, room codes, or any server. Devices must be on the same local network.
- Apple-only peer-to-peer (MultipeerConnectivity) or Bluetooth links. They would leave Android phones out.
- Joining from a phone's web browser. Every player needs the app.
- A stage share card. The video is the share.
- Leaderboards, accounts, ads, in-app purchases.

## Anti-goals (failure even if it works)

- A player's time changes because of network lag, or a player could gain by having a worse connection.
- Anyone's running time or result appears on the host before the reveal.
- Camera frames are saved, sent anywhere or leave the host device.
- Setting up a game takes more than about 30 seconds for a group that already has the app.
- Android players are left out or get worse timing.

## Constraints

- Studio exception (Bishal, 12 Dec 2026): the studio's standing TikTok-first rule says "No in-app camera". Clockblind is an exception for Stage mode only: the host uses its front camera as a live preview, and the app never records, saves or sends the frames. Every other Clockblind mode stays camera-free.
- Expo SDK 58, React Native 0.88.1, Expo Router, development builds (no Expo Go), EAS builds. Native code goes in an Expo module or config plugin; `ios/` and `android/` stay generated.
- Timing rules from `docs/timing.md` still apply: elapsed time comes from `nativeEvent.timestamp` on press-in, never `Date.now()`; times are stored truncated to whole ms; grades use the displayed hundredths; the existing void rules apply where they make sense.
- Touch timestamps and `performance.now()` share a base on both platforms (iOS mach clock / `systemUptime`; Android `CLOCK_MONOTONIC`, `uptimeMillis`). Sync must use this same base.
- Privacy: no backend, analytics only through the allowlist in `src/analytics/events.ts`, no names or free text in analytics. Names now travel over the local network between the host and phones, so `docs/PRIVACY.md`, the in-app privacy screen and the store privacy answers must be updated. Names still never go to the internet.
- Do not put "TikTok" in the app name, icon or store title.
- Adding iPad support means App Store Connect needs iPad screenshots (13-inch) before the next store release.

## Approaches considered

**How the devices connect.** Bishal picked A.

- **A. Local Wi-Fi (picked).** The host advertises a Bonjour service; phones on the same network see it and join with one tap. Works between iPhone, iPad and Android, with no internet. Clock sync over a LAN is good to a few ms. Costs: a small native module for discovery and messaging; a one-time local network permission prompt on iOS; networks that isolate clients (hotels, some public Wi-Fi) block it, so the fallback is the host's personal hotspot.
- **B. Apple peer-to-peer (MultipeerConnectivity).** Works with no Wi-Fi network at all, but iPhone and iPad only. Rejected: Android players couldn't join.
- **C. Online relay server with room codes.** Works anywhere, but needs a backend and running costs, sends names over the internet, and sync is looser (10–30 ms, enough to move the hundredths). Rejected: breaks the no-server decision and the timing goal.

**How a round starts.** Bishal picked a host countdown with everyone starting together, over each player starting on their own tap: more dramatic on camera and a real race, at the cost of needing clock sync.

**How players join.** Bishal picked "the app on every phone" over joining from a browser via QR code: native tap timing and haptics on every phone, and every video brings installs; the cost is that a new friend installs the app first.

## Part 1: iPad support

Decided:

- `ios.supportsTablet: true`.
- Every existing screen (home, solo, round, result, daily, party, settings, privacy) lays out well from iPhone SE to a 13-inch iPad and in resizable iPad windows. My call: content sits in a centred column with a sensible max width, and the big round digits and buttons scale up with the screen rather than staying phone-sized.
- My call: support all orientations on iPad. Recent iPadOS releases let users resize app windows freely and Apple is phasing out the full-screen opt-out, so a portrait-only iPad app is fragile. Phones stay portrait.
- Large Android screens (tablets, foldables) get the same layouts.
- The share card is unchanged (it renders off-screen at a fixed 1080 × 1920).

Left to the builder: the exact max widths and scale steps; whether `orientation` needs per-platform settings to keep phones in portrait while iPad rotates (verify against current Expo and Apple docs, including whether App Store validation still requires all four iPad orientations); how to test resizable windows.

## Part 2: Stage mode

My call: the mode is called **Stage** in the app ("Host a stage", "Join a stage"). Easy to rename.

### Roles

- **Host:** the device that films and shows the game. Designed for iPad, but any device can host (the layout adapts).
- **Player:** a phone running Clockblind that has joined the host. 2–6 players. The host is not a player.

### The flow

1. **Host opens Stage.** It asks for camera permission once (front camera), then shows the live camera view, the target picker and "Waiting for players". It advertises itself on the local network.
2. **Players join.** On a phone, "Join a stage" lists nearby hosts by device name. One tap joins. The phone remembers the player's name from last time (asked once, editable). The host shows each player's name as they join. The host can remove a player.
3. **Host sets the round.** Target (presets or custom, as in solo) and visibility (visible, peek, blind) for what players see on their own phones. Then "Start".
4. **Countdown.** The host shows "3, 2, 1, Go" over the camera view, large. Each phone shows the same countdown, in step, and the Stop button becomes live at Go. A tap before Go does nothing.
5. **Running.** Each phone shows its own clock according to the visibility setting. The host shows no running times: only each player's name and a state ("running", then "locked in").
6. **Stop.** The player taps Stop. The phone computes elapsed time from Go to the tap, shows "Locked in", and sends the result to the host.
7. **Reveal.** When every player has locked in (or timed out), the host reveals: each player's time and error, ranked closest first, with the grade, built to be the payoff of the clip. Phones show their own result at the same time.
8. **Next round** of the match (see below), until someone wins the match.

### Matches (Bishal's call: first to 3 round wins)

- A stage game is a match. The round winner scores a point; the first player to 3 points wins the match.
- The host shows a running scoreboard (names and points) between rounds, over the camera view, and ends with a match-winner reveal that is the final payoff of the clip. Then "Rematch" (same players, scores reset) or "New players".
- My calls, each easy to change:
  - **Round winner:** the smallest displayed error, as in party. The raw ms error breaks a tie on the display; an exact tie on raw ms gives each tied player a point.
  - **No winner:** if every player voids or has no time, nobody scores and the round is replayed.
  - **A player who voids or has no time** can't win that round.
  - **Match point:** if a round gives two or more players their third point at once (an exact tie), they play a sudden-death round between them.
  - **Target:** stays the same for the whole match by default; the host can change it between rounds.
  - **Joining:** players join between matches, not mid-match. A player who drops out keeps their points and gets "No time" for rounds they miss; they can rejoin mid-match on the same name.

### Timing and clock sync

- Each phone and the host keep their own monotonic clock (the touch-timestamp base). No device ever uses another's raw times without converting.
- **Sync:** each phone estimates its offset to the host's clock with repeated ping exchanges (phone send time, host receive time, phone receive time), keeping the samples with the smallest round trip. It re-syncs when joining and just before each round.
- **Timestamps for sync are taken in native code** at send and receive, on the same clock as touch timestamps, so JS-thread delay doesn't skew them.
- **Go is scheduled, not sent at the instant.** When the host taps Start, it picks Go = its clock now + the countdown length (about 3 s) and sends that time to every phone. Each phone converts it to its own clock. Message delay during the countdown doesn't matter.
- **Elapsed on a phone** = stop tap's `nativeEvent.timestamp` − Go converted to the phone's clock. Then the existing truncation, display, grade and error rules apply.
- **Sync quality gate:** if a phone can't get a good sync (round trips too long or too variable), the host shows that player as "weak connection" and won't start until it's fixed or the player is removed. Thresholds are the builder's, chosen so sync error stays well under 10 ms (one hundredth).
- **Measure before building the rest.** Like the Phase 1 spike: build the sync on its own first, then check it on real devices. Method: at Go, host and phones all flash the screen and play a click; film them together in 240 fps slow motion and compare frames (about 4 ms per frame). Record the results in `docs/timing.md` and the Notion decision log.

### Voids and edge cases

- **Too fast:** a stop under 300 ms after Go voids, as now.
- **Background:** a phone leaving the app mid-round voids that player's round, as now.
- **Second touch:** as now.
- **Disconnect mid-round:** the phone keeps timing and sends its result when it reconnects. If no result arrives within a time limit after the target, that player shows "No time".
- **Host leaves or loses the network:** phones show "Stage ended" and return to the menu.
- **App version mismatch:** the join handshake carries a protocol version; a phone on an older version is told to update.
- **Network blocks discovery:** the join screen explains how to use the host's personal hotspot instead.

### The host screen (built to be filmed)

- Front camera, mirrored preview, full screen.
- My call: on iPad, the key overlay elements (countdown, names, reveal) stay inside a central vertical 9:16 strip, so a portrait screen recording crops cleanly to TikTok's 9:16 frame. In landscape, the host shows a gentle "turn to portrait for vertical video" hint.
- Large, high-contrast type over the video, legible from a few metres away. Same brand palette and Geist fonts.
- The host's own UI chrome (buttons, settings) hides during the countdown, the run and the reveal, so recordings stay clean.

### Privacy and permissions

- Host: camera permission (front camera, preview only, never recorded or stored by the app), local network permission.
- Players: local network permission.
- Names go only between devices on the local network, never to the internet. Update `docs/PRIVACY.md`, the privacy screen and the store privacy answers.
- Android: whatever local network, Wi-Fi and multicast permissions discovery needs on current Android versions (verify against current docs; `blockedPermissions` must not block them).

### Analytics

My call: add a `stage` value where `Mode` is used and a `stage_finished { player_count }` event, following the existing allowlist rules. No names, no times.

## Left to the builder

- Native module design: my lean is a small custom Expo module (Network.framework `NWListener`/`NWBrowser`/`NWConnection` on iOS, `NsdManager` plus sockets on Android) over third-party socket libraries whose support for RN 0.88's New Architecture is unknown. Transport details (one TCP connection with Nagle off, or UDP for sync pings) are the builder's call.
- Message format and protocol versioning.
- Sync algorithm details and quality thresholds, within the goal above.
- Screen structure and routes for host and player, within Expo Router.
- Test strategy beyond the on-device sync check (unit tests for offset maths and the round state machine are expected).
