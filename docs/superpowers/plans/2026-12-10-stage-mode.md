# Stage Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An iPad (or any device) hosts a filmed match: its front camera shows 2–6 players, it counts down and starts every player's clock at the same synced instant, each player taps Stop on their own phone, and the host reveals the round and keeps score until someone wins 3 rounds.

**Architecture:** A small Expo module (`modules/clockblind-link`) does Bonjour discovery and TCP messaging on iOS and Android, and stamps every send and receive on the same monotonic clock as touch timestamps. Pure TypeScript in `src/stage/` handles the protocol, clock sync, match rules, and host/player session controllers, tested against a fake transport. Screens live in `src/app/stage/`; the phone's round reuses `RoundStage` with a scheduled start.

**Tech Stack:** Expo SDK 58, React Native 0.88.1 (New Architecture), Expo Router, Expo Modules API (Swift: Network.framework; Kotlin: NsdManager + java.net sockets), expo-camera, jest-expo.

**Spec:** `docs/superpowers/specs/2026-12-10-stage-mode-and-ipad-design.md`

## Global Constraints

- Before touching any Expo API, read the `expo` major in `package.json` and check `https://docs.expo.dev/versions/v58.0.0/` (AGENTS.md). Install with `npx expo install`.
- Elapsed time comes from `nativeEvent.timestamp` on press-in, never `Date.now()`. Stored times are `toWholeMs`; error and grade use `displayErrorHundredths` (`docs/timing.md`).
- Every clock value that crosses devices is on the touch-timestamp base: iOS `ProcessInfo.processInfo.systemUptime × 1000`; Android `System.nanoTime() / 1e6` (CLOCK_MONOTONIC, same base as `MotionEvent.getEventTime()`).
- Players 2–6 (`MIN_PLAYERS`, `MAX_PLAYERS` from `src/party/party.ts`). Host is not a player. Match: first to 3 round wins.
- Countdown 3 s. Go is scheduled on the host clock, never "sent at the instant".
- Sync error must stay well under 10 ms. The sync gate (Task 7) is a hard stop for Bishal's device check before Tasks 8–10.
- Camera: front, preview only; the app never records, saves or sends frames.
- Names go only between devices on the local network, never to the internet, never into analytics.
- Analytics only through `src/analytics/events.ts` allowlist.
- No "TikTok" in the app name, icon or store title (code identifiers are fine).
- `ios/` and `android/` stay generated; native config goes through the module's config plugin.
- Work on a branch `stage-mode` cut from `main` after PR #2 is merged. Commits only with Bishal's go-ahead, no Claude references or co-author lines. Run `npx tsc --noEmit`, `npx expo lint`, `npx jest --ci` before any task is called done.

## Review Focus

1. **Host goes `inactive` when someone opens Control Center to start screen recording.** The host must keep the match running through `inactive` and `background` (only the phones void on leaving the app). Test in Task 6.
2. **No hosts appear because the Wi-Fi isolates devices.** After 8 s with no host found, the join screen shows the personal-hotspot help. Test in Task 9.
3. **A result arrives after the round's timeout, or for an old round.** It is ignored (the player stays "No time" for that round); a result for the current round arriving late but before timeout counts. Test in Task 6.
4. **Two players join with the same name.** The host makes them unique ("Sam", "Sam 2") and phones show the name the host assigned. Test in Task 6.
5. **A phone leaves the app during the countdown.** That player's round voids as `background`, exactly as mid-run. Test in Task 4.

---

## Task 0: Land iPad support (Cursor's PR #2)

Part 1 of the spec is implemented by Cursor in PR #2 (`cursor/ipad-tiktok-framing-6d75`). This plan does not rebuild it.

- [ ] **Step 1:** Review PR #2 against spec Part 1: `ios.supportsTablet: true`; phones portrait, iPad all orientations with `UIRequiresFullScreen` false; centred max-width column; scaled digits and buttons; share card unchanged at 1080 × 1920.
- [ ] **Step 2:** Bishal decides on the parts of PR #2 that go beyond the spec (Filming mode, the 15.00 s cap on custom targets, the new home copy, `result_shared` and `filming_mode_toggled` events).
- [ ] **Step 3:** Run the PR's iPad items in `docs/DEVICE_TEST_CHECKLIST.md` on a development build, then merge.
- [ ] **Step 4:** `git checkout main && git pull && git checkout -b stage-mode`.

Tasks 8 and 9 use from PR #2: `useLayout(): Layout`, `TIKTOK_SAFE`, `tiktokFilmingInsets(width, height, safe): Insets`, `clockFontSize(contentWidth, scale)`, `scaleFont(size, scale)` in `src/ui/layout.ts`.

---

### Task 1: Clock sync maths

**Files:**
- Create: `src/stage/clockSync.ts`
- Test: `__tests__/stage/clockSync.test.ts`

**Interfaces:**
- Produces:
  - `type SyncSample = { t0: number; t1: number; t2: number }` (t0 phone send, t1 host receive, t2 phone receive; all ms on each device's monotonic clock)
  - `sampleOffset(s: SyncSample): { offsetMs: number; rttMs: number }` where `offsetMs = t1 − (t0 + t2) / 2` (host clock minus phone clock) and `rttMs = t2 − t0`
  - `estimateOffset(samples: readonly SyncSample[]): SyncEstimate | null` with `type SyncEstimate = { offsetMs: number; bestRttMs: number; spreadMs: number; used: number }`: keep the 5 samples with the smallest RTT, `offsetMs` is their median offset, `spreadMs` is max − min offset among them; null when fewer than 5 samples
  - `syncIsGood(e: SyncEstimate): boolean`: `bestRttMs <= 30 && spreadMs <= 4`
  - `hostToLocal(hostMs: number, offsetMs: number): number` = `hostMs − offsetMs`
  - Constants `SYNC_SAMPLES = 20`, `SYNC_KEEP = 5`

- [ ] **Step 1: Write the failing tests**

```ts
describe('sampleOffset', () => {
  it('finds the offset from a symmetric exchange', () => {
    // phone clock is 1000 ms behind host; 4 ms each way
    expect(sampleOffset({ t0: 0, t1: 1004, t2: 8 })).toEqual({ offsetMs: 1000, rttMs: 8 });
  });
});
describe('estimateOffset', () => {
  it('trusts the fastest exchanges and ignores slow outliers', () => {
    const fast = [2, 3, 2, 4, 3].map((h) => ({ t0: 0, t1: 1000 + h, t2: 2 * h }));
    const slow = { t0: 0, t1: 1090, t2: 100 }; // asymmetric 90/10, would say 1040
    const e = estimateOffset([...fast, slow])!;
    expect(e.offsetMs).toBe(1000);
    expect(e.bestRttMs).toBe(4);
    expect(e.spreadMs).toBe(0);
    expect(e.used).toBe(5);
  });
  it('needs at least five samples', () => {
    expect(estimateOffset([{ t0: 0, t1: 1, t2: 2 }])).toBeNull();
  });
});
describe('syncIsGood', () => {
  it('rejects slow or noisy links', () => {
    expect(syncIsGood({ offsetMs: 0, bestRttMs: 12, spreadMs: 2, used: 5 })).toBe(true);
    expect(syncIsGood({ offsetMs: 0, bestRttMs: 45, spreadMs: 2, used: 5 })).toBe(false);
    expect(syncIsGood({ offsetMs: 0, bestRttMs: 12, spreadMs: 9, used: 5 })).toBe(false);
  });
});
it('hostToLocal converts the scheduled Go', () => {
  expect(hostToLocal(51000, 1000)).toBe(50000);
});
```

- [ ] **Step 2:** Run `npx jest __tests__/stage/clockSync.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `src/stage/clockSync.ts` with the signatures above. Pure functions, no imports from React Native.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/stage __tests__/stage && git commit -m "Add clock sync maths for Stage"`

---

### Task 2: Wire protocol

**Files:**
- Create: `src/stage/protocol.ts`
- Test: `__tests__/stage/protocol.test.ts`

**Interfaces:**
- Produces:
  - `PROTOCOL_VERSION = 1`
  - `type PlayerId = string`
  - `type ToHost =`
    `| { t: 'hello'; v: number; name: string }`
    `| { t: 'ping'; t0: number }`
    `| { t: 'result'; roundId: number; elapsedMs: number | null; voidReason: VoidReason | null }`
    `| { t: 'bye' }`
  - `type ToPlayer =`
    `| { t: 'welcome'; playerId: PlayerId; name: string }`
    `| { t: 'reject'; reason: 'version' | 'full' | 'in_match' }`
    `| { t: 'pong'; t0: number; t1: number }`
    `| { t: 'round'; roundId: number; targetMs: number; visibility: Visibility; goAtHostMs: number }`
    `| { t: 'reveal'; roundId: number; mine: { elapsedMs: number | null; place: number | null }; points: number; matchWinner: string | null }`
    `| { t: 'removed' }`
    `| { t: 'ended' }`
  - `encode(msg: ToHost | ToPlayer): string` (JSON)
  - `decodeToHost(raw: string): ToHost | null` and `decodeToPlayer(raw: string): ToPlayer | null`: null for bad JSON, unknown `t`, wrong field types, a name longer than 16 chars, an invalid `targetMs` (`isValidTargetMs`), an unknown visibility (`parseVisibility`), or an unknown void reason

- [ ] **Step 1: Write the failing tests:** round-trip every message type through `encode` → decode and `toEqual` the original; `decodeToHost('{"t":"hello","v":1,"name":"' + 'x'.repeat(17) + '"}')` is null; `decodeToPlayer('{"t":"round","roundId":1,"targetMs":10001,"visibility":"blind","goAtHostMs":5}')` is null; `decodeToHost('not json')` is null; `decodeToHost('{"t":"result","roundId":1,"elapsedMs":null,"voidReason":"cheat"}')` is null.
- [ ] **Step 2:** Run `npx jest __tests__/stage/protocol.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/stage/protocol.ts`. Validate by hand (no schema library).
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5: Commit** `"Add the Stage wire protocol"`

---

### Task 3: Match rules

**Files:**
- Create: `src/stage/match.ts`
- Test: `__tests__/stage/match.test.ts`

**Interfaces:**
- Consumes: `displayErrorHundredths`, `errorMs` from `@/timing`
- Produces:
  - `WIN_POINTS = 3`
  - `type RoundOutcome = { winners: PlayerId[]; replay: boolean }`
  - `roundWinners(entries: readonly { id: PlayerId; elapsedMs: number | null }[], targetMs: number): RoundOutcome`: smallest `|displayErrorHundredths|` wins; ties on display broken by smallest `|errorMs|`; players still tied on raw ms all win; `null` entries can't win; no timed entries → `{ winners: [], replay: true }`
  - `type MatchState = { points: Record<PlayerId, number>; suddenDeath: PlayerId[] | null; winner: PlayerId | null }`
  - `newMatch(ids: readonly PlayerId[]): MatchState`
  - `applyRound(state: MatchState, outcome: RoundOutcome): MatchState`: add a point to each winner; if exactly one player has ≥ 3, they win; if two or more reach 3 in the same round, set `suddenDeath` to them and `winner` null; in sudden death only `suddenDeath` players' wins count and the first single winner wins the match
  - `eligiblePlayers(state: MatchState, all: readonly PlayerId[]): PlayerId[]`: `suddenDeath ?? all`

- [ ] **Step 1: Write the failing tests**

```ts
const T = 10000;
it('closest displayed error wins', () => {
  expect(roundWinners([{ id: 'a', elapsedMs: 10040 }, { id: 'b', elapsedMs: 9970 }], T)).toEqual({ winners: ['b'], replay: false });
});
it('raw ms breaks a tie on the display', () => {
  // both show 10.00; a is +9 ms, b is +2 ms
  expect(roundWinners([{ id: 'a', elapsedMs: 10009 }, { id: 'b', elapsedMs: 10002 }], T).winners).toEqual(['b']);
});
it('an exact raw tie gives both a point', () => {
  expect(roundWinners([{ id: 'a', elapsedMs: 10030 }, { id: 'b', elapsedMs: 9970 }], T).winners.sort()).toEqual(['a', 'b']);
});
it('nobody timed means replay', () => {
  expect(roundWinners([{ id: 'a', elapsedMs: null }], T)).toEqual({ winners: [], replay: true });
});
it('first to three wins', () => {
  let m = newMatch(['a', 'b']);
  for (let i = 0; i < 3; i++) m = applyRound(m, { winners: ['a'], replay: false });
  expect(m.winner).toBe('a');
});
it('two players reaching three together go to sudden death', () => {
  let m = { points: { a: 2, b: 2, c: 1 }, suddenDeath: null, winner: null };
  m = applyRound(m, { winners: ['a', 'b'], replay: false });
  expect(m).toMatchObject({ suddenDeath: ['a', 'b'], winner: null });
  expect(eligiblePlayers(m, ['a', 'b', 'c'])).toEqual(['a', 'b']);
  m = applyRound(m, { winners: ['b'], replay: false });
  expect(m.winner).toBe('b');
});
```

- [ ] **Step 2:** Run `npx jest __tests__/stage/match.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/stage/match.ts`.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5: Commit** `"Add Stage match rules (first to 3, sudden death)"`

---

### Task 4: A round that starts at a scheduled Go

**Files:**
- Modify: `src/timing/round.ts`, `src/ui/RoundStage.tsx`
- Test: `__tests__/timing/round.test.ts`

**Interfaces:**
- Produces:
  - New `RoundState` variant `{ status: 'armed'; goTs: number }` and events `{ type: 'arm'; goTs: number }` and `{ type: 'go' }`
  - `arm`: `idle` → `armed`. `go`: `armed` → `{ status: 'running', startTs: goTs }` (the scheduled time, not when `go` is dispatched). `press` while `armed` is ignored. `background` and `second_touch` while `armed` void, as while running.
  - `RoundStage` new optional prop `goAtTs?: number` (local clock, touch-timestamp base). When set: on mount dispatch `arm`, show a 3-2-1 countdown keyed to `goAtTs − performance.now()`, dispatch `go` when `performance.now() >= goAtTs`, and never start on press. Without `goAtTs` the component behaves exactly as today.

- [ ] **Step 1: Write the failing tests**

```ts
it('an armed round ignores presses before Go', () => {
  const armed = roundReducer(initialRound, { type: 'arm', goTs: 5000 });
  expect(roundReducer(armed, { type: 'press', ts: 4990 })).toBe(armed);
});
it('Go starts the clock at the scheduled time, not when it is dispatched', () => {
  const running = roundReducer(roundReducer(initialRound, { type: 'arm', goTs: 5000 }), { type: 'go' });
  expect(running).toEqual({ status: 'running', startTs: 5000 });
  expect(roundReducer(running, { type: 'press', ts: 15009.6 })).toEqual({ status: 'stopped', elapsedMs: 10009 });
});
it('a stop under 300 ms after Go is too fast', () => {
  const running = roundReducer(roundReducer(initialRound, { type: 'arm', goTs: 5000 }), { type: 'go' });
  expect(roundReducer(running, { type: 'press', ts: 5200 })).toEqual({ status: 'voided', reason: 'too_fast' });
});
it('leaving the app during the countdown voids', () => {
  const armed = roundReducer(initialRound, { type: 'arm', goTs: 5000 });
  expect(roundReducer(armed, { type: 'background' })).toEqual({ status: 'voided', reason: 'background' });
});
// Stage gives no retry: RoundStage with goAtTs never dispatches a press-to-start,
// so the reducer keeps today's "a void can start a fresh run" rule unchanged.
```

- [ ] **Step 2:** Run `npx jest __tests__/timing/round.test.ts`. Expected: new tests FAIL, existing tests PASS.
- [ ] **Step 3:** Implement the reducer change, then the `goAtTs` path in `RoundStage` (press handler: when `goAtTs` is set, only dispatch `press` if state is `running`). Use `requestAnimationFrame` polling of `performance.now()` for the countdown and `go`. Update `docs/timing.md` "Phase 2 rules" with a short "Scheduled start (Stage)" paragraph.
- [ ] **Step 4:** Run `npx jest --ci`. Expected: all PASS.
- [ ] **Step 5: Commit** `"Let a round start at a scheduled Go"`

---

### Task 5: Native link module

**Files:**
- Create: `modules/clockblind-link/` (Expo module: `expo-module.config.json`, `index.ts`, `src/ClockblindLinkModule.ts`, `ios/ClockblindLinkModule.swift`, `ios/ClockblindLink.podspec`, `android/build.gradle`, `android/src/main/java/expo/modules/clockblindlink/ClockblindLinkModule.kt`, `plugin/withClockblindLink.js`)
- Modify: `app.json` (add the plugin)
- Create: `src/app/stage-link-test.tsx` (dev-only, `__DEV__` guard, like `spike.tsx`)

**Interfaces:**
- Produces (JS, from `modules/clockblind-link`):
  - `now(): number`: monotonic ms on the touch-timestamp base (see Global Constraints)
  - `startHosting(displayName: string): Promise<void>`, `stopHosting(): Promise<void>`: advertise `_clockblind._tcp` with the display name, accept TCP connections (Nagle off)
  - `startBrowsing(): Promise<void>`, `stopBrowsing(): Promise<void>`
  - `connect(hostId: string): Promise<void>`, `disconnect(): Promise<void>`
  - `send(peerId: string, data: string): void` (host → a player; player uses peerId `'host'`). Newline-delimited UTF-8 frames.
  - Events via `addListener`: `hostFound { hostId, name }`, `hostLost { hostId }`, `peerConnected { peerId }`, `peerDisconnected { peerId }`, `message { peerId, data, receivedAt }` where `receivedAt` is `now()` taken in native code when the frame is read, and `sent { peerId, sentAt }` is not needed: callers stamp `t0` with `now()` immediately before `send`.
- Config plugin: iOS `NSLocalNetworkUsageDescription` = "Clockblind uses your local network to connect phones to the game screen.", `NSBonjourServices` = `["_clockblind._tcp"]`. Android: `INTERNET`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, plus whatever local-network permission current Android requires (check docs; confirm none is in `blockedPermissions`). Android acquires a `WifiManager.MulticastLock` while browsing.

- [ ] **Step 1:** Scaffold with `npx create-expo-module@latest --local clockblind-link` (check the SDK 58 docs for the current command), then replace the sample API with the interface above.
- [ ] **Step 2:** Implement iOS with `NWListener` (advertise), `NWBrowser` (browse), `NWConnection` (TCP, `noDelay = true`).
- [ ] **Step 3:** Implement Android with `NsdManager` (register/discover/resolve), `ServerSocket`/`Socket` (`tcpNoDelay = true`) on a background thread per peer.
- [ ] **Step 4:** Build `stage-link-test.tsx`: Host / Join buttons, a peer list, a "ping ×20" button that shows each RTT and `estimateOffset` (Task 1), and a "clock check" that shows `now() − performance.now()` (expect a constant within ±1 ms on both platforms, proving the base matches touch timestamps).
- [ ] **Step 5:** Verify on devices: `npx expo run:ios` on the iPad simulator or iPad and `npx expo run:android` on a phone, same Wi-Fi. Expected: the phone lists the host within 3 s, connects, ping RTT under 30 ms, `syncIsGood` true. Try iPhone ↔ Android and Android host ↔ iPhone too.
- [ ] **Step 6: Commit** `"Add the local network link module for Stage"`

---

### Task 6: Host and player session controllers

**Files:**
- Create: `src/stage/transport.ts`, `src/stage/hostSession.ts`, `src/stage/playerSession.ts`
- Test: `__tests__/stage/hostSession.test.ts`, `__tests__/stage/playerSession.test.ts` (with an in-memory `FakeTransport` in `__tests__/stage/fakeTransport.ts`)

**Interfaces:**
- Consumes: Tasks 1–3, `rankResults`/`RankedResult` from `@/party` (for `lastReveal`), Task 5's module (only inside `src/stage/transport.ts`)
- Produces:
  - `type Transport = { now(): number; send(peerId: string, data: string): void; onMessage(cb: (peerId: string, data: string, receivedAt: number) => void): () => void; onPeer(cb: (e: { peerId: string; connected: boolean }) => void): () => void }` and `linkTransport(): Transport` wrapping the module
  - `COUNTDOWN_MS = 3000`, `RESULT_GRACE_MS = 10000`
  - `class HostSession` (constructor `(t: Transport, clock: { setTimeout, clearTimeout } = globalThis)`):
    - `players(): { id: PlayerId; name: string; connected: boolean; status: 'waiting' | 'running' | 'locked' | 'no_time' }[]`
    - `match(): MatchState | null`, `lastReveal(): RankedResult[] | null`
    - `startRound(targetMs: number, visibility: Visibility): void`: refuses (returns without sending) if fewer than 2 eligible connected players; sends `round` with `goAtHostMs = now() + COUNTDOWN_MS` to eligible players; arms a timeout at `goAtHostMs + targetMs + RESULT_GRACE_MS`
    - On `ping`, replies `pong { t0, t1: receivedAt }` (the native receive stamp, not `now()` later)
    - On `hello`: rejects `version` if `v !== PROTOCOL_VERSION`, `full` at 6 players, `in_match` while a match is running unless the name matches a disconnected player (rejoin keeps points); otherwise `welcome` with a unique name (`"Sam"`, `"Sam 2"`)
    - On `result` for the current `roundId` before the timeout: records it; when all eligible players have a result, or on timeout (missing → `null`), runs `roundWinners` + `applyRound`, sends `reveal` to each player, sets `lastReveal`. Results for other round ids are ignored.
    - `rematch(): void`, `remove(id: PlayerId): void` (sends `removed`), `end(): void` (sends `ended`)
    - `subscribe(cb: () => void): () => void` for React
    - Never reacts to `AppState` (Review Focus 1)
  - `class PlayerSession` (constructor `(t: Transport, name: string)`):
    - `join(): void` sends `hello`; then `sync(): Promise<SyncEstimate | null>` sends `SYNC_SAMPLES` pings 50 ms apart and returns `estimateOffset`
    - state: `'joining' | 'rejected' | 'lobby' | 'countdown' | 'locked' | 'revealed' | 'ended'`, plus `round: { roundId, targetMs, visibility, goAtLocalMs } | null` (`goAtLocalMs = hostToLocal(goAtHostMs, offsetMs)`), `reveal`, `syncOk: boolean`
    - on `round`: re-syncs only if the last sync is older than 30 s and there are more than 1500 ms before Go; otherwise uses the current offset
    - `submit(elapsedMs: number | null, voidReason: VoidReason | null): void`: sends `result`; if disconnected, queues it and sends on reconnect
    - `subscribe(cb)`

- [ ] **Step 1: Write the failing tests:**
  - `pong` carries the native `receivedAt` as `t1`
  - `startRound` sends `goAtHostMs = now + 3000`, and refuses with one player
  - two `hello { name: 'Sam' }` → `welcome` names `'Sam'` and `'Sam 2'` (Review Focus 4)
  - `hello` with `v: 0` → `reject version`; 7th player → `reject full`
  - all results in → `reveal` sent to each player with their own place and points; match points updated
  - timeout with one result missing → that player `no_time`, reveal still sent
  - a `result` arriving after the timeout, or with an old `roundId`, changes nothing (Review Focus 3)
  - a player who disconnects mid-match and sends `hello` with the same name rejoins with their points
  - `PlayerSession`: with the fake transport adding 1000 ms of clock offset and 3 ms each way, after `sync()`, a `round` with `goAtHostMs: 51000` gives `goAtLocalMs` 50000 ± 1
  - `submit` while disconnected is delivered after reconnect
- [ ] **Step 2:** Run `npx jest __tests__/stage`. Expected: FAIL.
- [ ] **Step 3:** Implement the three files. `linkTransport()` is the only place that imports the native module, so the tests never load it.
- [ ] **Step 4:** Run `npx jest --ci`. Expected: all PASS.
- [ ] **Step 5: Commit** `"Add Stage host and player sessions"`

---

### Task 7: Sync check (hard gate)

**Files:**
- Create: `src/app/stage-sync.tsx` (dev-only, `__DEV__` guard)
- Modify: `docs/timing.md`

- [ ] **Step 1:** Build the screen on `HostSession`/`PlayerSession`: host taps "Fire" → a round with target 1.00 s; at `goAtLocalMs` every device turns the screen white for 100 ms and plays a short click (reuse `useHaptics` plus a bundled click, or a screen flash only if audio adds latency). Show the sync estimate (offset, best RTT, spread) on each phone.
- [ ] **Step 2:** Hand to Bishal: iPad host plus at least one iPhone and one Android phone on home Wi-Fi, then on the iPad's personal hotspot. Film all screens together at 240 fps; count the frames between the first and last device to flash; repeat 10 times.
- [ ] **Step 3:** Record median and worst skew per setup in `docs/timing.md` ("Stage sync result") and the Notion decision log. **Pass:** worst skew ≤ 2 frames (≈ 8 ms) and median ≤ 1 frame. If it fails, stop and revisit the sync design with Bishal before Task 8.
- [ ] **Step 4: Commit** `"Add the Stage sync check and record the result"`

---

### Task 8: Player screens

**Files:**
- Create: `src/app/stage/join.tsx`, `src/app/stage/player.tsx`, `src/stage/useSession.ts`, `src/storage/playerName.ts`
- Test: `__tests__/stage/joinHelp.test.ts`

**Interfaces:**
- Consumes: `PlayerSession`, `linkTransport` (Task 6), `RoundStage` with `goAtTs` (Task 4), `useLayout` (PR #2)
- Produces:
  - `useSession<T extends { subscribe(cb: () => void): () => void }>(session: T): T` (re-renders on change, via `useSyncExternalStore`)
  - `loadPlayerName(): Promise<string | null>`, `savePlayerName(name: string): Promise<void>` (AsyncStorage, this device only)
  - `showHotspotHelp(msSinceBrowseStart: number, hostsFound: number): boolean` = `hostsFound === 0 && msSinceBrowseStart >= 8000`

- [ ] **Step 1: Write the failing test** for `showHotspotHelp`: `(7999, 0)` false, `(8000, 0)` true, `(20000, 1)` false (Review Focus 2).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. `join.tsx`: name field (prefilled from `loadPlayerName`, max 16), list of hosts by name, one tap to join; hotspot help text when `showHotspotHelp`; rejection messages ("This game is full", "A match is already running", "Update Clockblind to join this game"). `player.tsx`: lobby ("You're in. Watch the big screen."), weak-connection warning when `!syncOk`, then `RoundStage` with `mode="stage"`, `goAtTs={round.goAtLocalMs}`, `hideResult`, and `onStopped`/`onVoided` → `submit`; "Locked in"; own result and points at reveal; "Stage ended" on `ended`/`removed`/host lost.
- [ ] **Step 4:** Run `npx jest --ci`, `npx tsc --noEmit`, `npx expo lint`. Expected: all pass.
- [ ] **Step 5: Commit** `"Add the Stage join and player screens"`

---

### Task 9: Host screen

**Files:**
- Create: `src/app/stage/host.tsx`, `src/stage/HostOverlay.tsx`
- Modify: `app.json` (expo-camera plugin with `cameraPermission`: "Clockblind shows the players on screen while you film. Nothing is recorded or saved by the app."; no microphone permission)

**Interfaces:**
- Consumes: `HostSession` (Task 6), `TargetPicker`, `VisibilityPicker`, `useLayout`, `TIKTOK_SAFE`, `tiktokFilmingInsets` (PR #2)

- [ ] **Step 1:** `npx expo install expo-camera`; check the SDK 58 `CameraView` docs for front-facing, mirrored preview and the permission hook.
- [ ] **Step 2:** Build `host.tsx`: full-screen front camera, `startHosting(deviceName)`. Lobby: names as they join, remove button, target and visibility pickers, Start (disabled under 2 connected players or while any player's sync is weak). Countdown 3-2-1-Go, huge, centred. Running: each name with "running" / "locked in", no times. Reveal: ranked list with time, signed error and grade, round winner highlighted; then the scoreboard (points) with "Next round" and the target picker (the target can change between rounds); "Sudden death" banner when `suddenDeath` is set; match winner screen with Rematch / New players. All overlay content inside the central 9:16 strip from `tiktokFilmingInsets`; buttons and pickers hidden from countdown to the end of the reveal. Landscape shows the "Turn to portrait for vertical video" hint. If camera permission is denied, use the dark brand background and keep the game working.
- [ ] **Step 3:** Device check: iPad host plus 2 phones: full match to 3 (sudden death is covered by Task 3's tests, since it can't be forced by hand), Control Center screen recording started mid-match keeps the match going (Review Focus 1), removing a player, phone leaving mid-round shows "No time".
- [ ] **Step 4:** Run `npx jest --ci`, `npx tsc --noEmit`, `npx expo lint`.
- [ ] **Step 5: Commit** `"Add the Stage host screen with camera overlay"`

---

### Task 10: Entry points, analytics, privacy and docs

**Files:**
- Modify: `src/app/index.tsx` (Home: "Host a stage" and "Join a stage"), `src/analytics/events.ts`, `__tests__/analytics/events.test.ts`, `src/app/privacy.tsx`, `docs/PRIVACY.md`, `docs/DEVICE_TEST_CHECKLIST.md`, `docs/STORE_LISTING.md`, `README.md`

**Interfaces:**
- Produces: `Mode` gains `'stage'` (allowlist `MODES` too); new event `stage_finished: { player_count: number }` checked with the existing `playerCount` check (2–6).

- [ ] **Step 1: Write the failing tests:** `sanitizeEvent({ event: 'stage_finished', properties: { player_count: 4, names: ['Asha'] } })?.properties` equals `{ player_count: 4 }`; `round_finished` with `mode: 'stage'` keeps `mode`.
- [ ] **Step 2:** Run `npx jest __tests__/analytics`. Expected: FAIL.
- [ ] **Step 3:** Implement. Fire `stage_finished` from `HostSession` consumers when a match winner is set. Privacy copy: names travel over the local network between the host and players' phones only, never to the internet; the host uses the front camera for a live preview and the app never records, saves or sends it; local network permission explained. Checklist: Stage section (Tasks 5, 7, 9 device checks). Store listing: 13-inch iPad screenshots needed; mention Stage in the description without "TikTok" in the title.
- [ ] **Step 4:** Run `npx jest --ci`, `npx tsc --noEmit`, `npx expo lint`. Expected: all pass.
- [ ] **Step 5: Commit** `"Add Stage to Home, analytics and the privacy notes"`
