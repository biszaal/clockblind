import { elapsedMs, toWholeMs } from './elapsed';

/** Reasons a round is voided. Names match the Phase 5 analytics allowlist. */
export type VoidReason = 'background' | 'too_fast' | 'second_touch';

/** A stop under this is a double tap, not a measurement. */
export const MIN_ELAPSED_MS = 300;

export type RoundState =
  | { status: 'idle' }
  /** Stage: waiting for a scheduled Go at `goTs` (local, touch-timestamp base). */
  | { status: 'armed'; goTs: number }
  | { status: 'running'; startTs: number }
  | { status: 'stopped'; elapsedMs: number }
  | { status: 'voided'; reason: VoidReason };

export type RoundEvent =
  /** Finger down on the main button. `ts` is the press event's nativeEvent.timestamp. */
  | { type: 'press'; ts: number }
  /** A second finger landed on the screen. */
  | { type: 'second_touch' }
  /** The app left the foreground. */
  | { type: 'background' }
  /** Stage: the round will start at `goTs`. Presses are ignored until Go. */
  | { type: 'arm'; goTs: number }
  /** Stage: Go time reached. The clock starts at the scheduled `goTs`, not now. */
  | { type: 'go' }
  | { type: 'reset' };

export const initialRound: RoundState = { status: 'idle' };

/**
 * idle → running → stopped | voided. A void can start a fresh run.
 * Stage: idle → armed → running (at the scheduled Go) → stopped | voided.
 */
export function roundReducer(state: RoundState, event: RoundEvent): RoundState {
  switch (event.type) {
    case 'press':
      if (state.status === 'idle' || state.status === 'voided') {
        return { status: 'running', startTs: event.ts };
      }
      if (state.status === 'running') {
        const elapsed = toWholeMs(elapsedMs(state.startTs, event.ts));
        return elapsed < MIN_ELAPSED_MS
          ? { status: 'voided', reason: 'too_fast' }
          : { status: 'stopped', elapsedMs: elapsed };
      }
      return state;
    case 'arm':
      return state.status === 'idle' ? { status: 'armed', goTs: event.goTs } : state;
    case 'go':
      return state.status === 'armed' ? { status: 'running', startTs: state.goTs } : state;
    case 'second_touch':
    case 'background':
      return state.status === 'running' || state.status === 'armed' ? { status: 'voided', reason: event.type } : state;
    case 'reset':
      return initialRound;
  }
}

/**
 * Stage: which events a tap stamped `ts` should produce, judged by the tap's own
 * timestamp rather than by whether the JS thread has run the go tick yet.
 * - Before Go (`ts < goTs`): nothing, even if the state is already running.
 * - At or after Go while still armed: go, then the press (a stop under 300 ms voids).
 * - Running: just the press. Idle, voided and stopped: nothing (no press-to-start, no retry).
 */
export function stagePressEvents(state: RoundState, goTs: number, ts: number): RoundEvent[] {
  if (ts < goTs) {
    return [];
  }
  if (state.status === 'armed') {
    return [{ type: 'go' }, { type: 'press', ts }];
  }
  return state.status === 'running' ? [{ type: 'press', ts }] : [];
}
