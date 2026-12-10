import type { RankedResult } from '@/party';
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

type Score = { display: number; raw: number };

function scoreOf(elapsedMs: number, targetMs: number): Score {
  return {
    display: Math.abs(displayErrorHundredths(elapsedMs, targetMs)),
    raw: Math.abs(errorMs(elapsedMs, targetMs)),
  };
}

/** The match rule: closest displayed error first, then closest raw ms. 0 means an exact tie. */
function compareScores(a: Score, b: Score): number {
  return a.display - b.display || a.raw - b.raw;
}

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
    e.elapsedMs === null ? [] : [{ id: e.id, score: scoreOf(e.elapsedMs, targetMs) }],
  );
  if (timed.length === 0) {
    return { winners: [], replay: true };
  }
  const best = timed.reduce((a, b) => (compareScores(b.score, a.score) < 0 ? b : a)).score;
  return { winners: timed.filter((e) => compareScores(e.score, best) === 0).map((e) => e.id), replay: false };
}

/**
 * The round's results in the order the match rule decides them, so place 1 is
 * always the round winner(s). Exact ties share a place (1, 1, 3); players with
 * no time come last with place null. Input order breaks display-order ties.
 */
export function rankRound(
  entries: readonly { name: string; elapsedMs: number | null }[],
  targetMs: number,
): RankedResult[] {
  const timed = entries
    .flatMap((e) =>
      e.elapsedMs === null ? [] : [{ name: e.name, elapsedMs: e.elapsedMs, score: scoreOf(e.elapsedMs, targetMs) }],
    )
    .sort((a, b) => compareScores(a.score, b.score));
  const ranked: RankedResult[] = [];
  timed.forEach((e, i) => {
    const tied = i > 0 && compareScores(timed[i - 1].score, e.score) === 0;
    ranked.push({
      name: e.name,
      elapsedMs: e.elapsedMs,
      errorMs: errorMs(e.elapsedMs, targetMs),
      place: tied ? ranked[i - 1].place : i + 1,
    });
  });
  const untimed = entries
    .filter((e) => e.elapsedMs === null)
    .map((e) => ({ name: e.name, elapsedMs: null, errorMs: null, place: null }));
  return [...ranked, ...untimed];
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
