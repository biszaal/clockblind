import { elapsedMs, toWholeMs } from './elapsed';

/** Reasons a round is voided. Names match the Phase 5 analytics allowlist. */
export type VoidReason = 'background' | 'too_fast' | 'second_touch';

/** A stop under this is a double tap, not a measurement. */
export const MIN_ELAPSED_MS = 300;

export type RoundState =
  | { status: 'idle' }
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
  | { type: 'reset' };

export const initialRound: RoundState = { status: 'idle' };

/** idle → running → stopped | voided. A void can start a fresh run. */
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
    case 'second_touch':
    case 'background':
      return state.status === 'running' ? { status: 'voided', reason: event.type } : state;
    case 'reset':
      return initialRound;
  }
}
