import { displayErrorHundredths, errorMs } from '@/timing';

import type { PlayerId } from './protocol';

/** Round wins needed to take the match. */
export const WIN_POINTS = 3;

export type RoundOutcome = { winners: PlayerId[]; replay: boolean };

export type MatchState = {
  points: Record<PlayerId, number>;
  /** Players still contesting after tying on the winning round, or null. */
  suddenDeath: PlayerId[] | null;
  winner: PlayerId | null;
};

/**
 * Closest displayed error wins; ties on the display fall back to the raw ms
 * error; players still level on raw ms all win. Untimed players cannot win, and
 * a round nobody timed is a replay.
 */
export function roundWinners(
  entries: readonly { id: PlayerId; elapsedMs: number | null }[],
  targetMs: number,
): RoundOutcome {
  const timed = entries.flatMap((e) =>
    e.elapsedMs === null
      ? []
      : [
          {
            id: e.id,
            display: Math.abs(displayErrorHundredths(e.elapsedMs, targetMs)),
            raw: Math.abs(errorMs(e.elapsedMs, targetMs)),
          },
        ],
  );
  if (timed.length === 0) {
    return { winners: [], replay: true };
  }
  const bestDisplay = Math.min(...timed.map((e) => e.display));
  const level = timed.filter((e) => e.display === bestDisplay);
  const bestRaw = Math.min(...level.map((e) => e.raw));
  return { winners: level.filter((e) => e.raw === bestRaw).map((e) => e.id), replay: false };
}

export function newMatch(ids: readonly PlayerId[]): MatchState {
  return { points: Object.fromEntries(ids.map((id) => [id, 0])), suddenDeath: null, winner: null };
}

/** Returns the next state; never mutates the input. */
export function applyRound(state: MatchState, outcome: RoundOutcome): MatchState {
  if (state.winner !== null || outcome.replay) {
    return state;
  }

  if (state.suddenDeath !== null) {
    const contenders = state.suddenDeath.filter((id) => outcome.winners.includes(id));
    if (contenders.length === 1) {
      return { ...state, winner: contenders[0] };
    }
    if (contenders.length > 1) {
      return { ...state, suddenDeath: contenders };
    }
    return state;
  }

  const points = { ...state.points };
  for (const id of new Set(outcome.winners)) {
    if (id in points) {
      points[id] += 1;
    }
  }
  const reached = Object.keys(points).filter((id) => points[id] >= WIN_POINTS);
  if (reached.length === 1) {
    return { points, suddenDeath: null, winner: reached[0] };
  }
  if (reached.length > 1) {
    return { points, suddenDeath: reached, winner: null };
  }
  return { points, suddenDeath: null, winner: null };
}

export function eligiblePlayers(state: MatchState, all: readonly PlayerId[]): PlayerId[] {
  return state.suddenDeath ?? [...all];
}
