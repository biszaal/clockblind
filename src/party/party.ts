import { errorMs, type Visibility } from '@/timing';

/**
 * Pass-the-phone party on one device. Results stay hidden until everyone has
 * played. Player names live only in memory on this phone; they are never
 * stored, sent anywhere or put into analytics.
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
const MAX_NAME_LENGTH = 16;

export type PartySetup = { players: string[]; targetMs: number; visibility: Visibility };

export type PartyPhase = 'pass' | 'play' | 'locked' | 'reveal';

export type PartyState = PartySetup & {
  phase: PartyPhase;
  /** Index of the player whose turn it is. */
  turn: number;
  /** Per player: elapsed ms, null if both tries voided, undefined if not played yet. */
  results: (number | null | undefined)[];
  /** Per player: whether their one retry after a void has been used. */
  retryUsed: boolean[];
};

export type PartyEvent =
  | { type: 'ready' }
  | { type: 'stopped'; elapsedMs: number }
  | { type: 'voided' }
  | { type: 'next' }
  | { type: 'rematch'; targetMs: number };

/** Blank names become "Player N"; names are trimmed and capped at 16 characters. */
export function resolvePlayerNames(raw: readonly string[]): string[] {
  return raw.map((name, i) => name.trim().slice(0, MAX_NAME_LENGTH) || `Player ${i + 1}`);
}

export function startParty(setup: PartySetup): PartyState {
  return {
    ...setup,
    phase: 'pass',
    turn: 0,
    results: setup.players.map(() => undefined),
    retryUsed: setup.players.map(() => false),
  };
}

function withResult(state: PartyState, result: number | null): PartyState {
  const results = [...state.results];
  results[state.turn] = result;
  return { ...state, results, phase: 'locked' };
}

export function partyReducer(state: PartyState, event: PartyEvent): PartyState {
  switch (event.type) {
    case 'ready':
      return state.phase === 'pass' ? { ...state, phase: 'play' } : state;
    case 'stopped':
      return state.phase === 'play' ? withResult(state, event.elapsedMs) : state;
    case 'voided': {
      if (state.phase !== 'play') {
        return state;
      }
      if (state.retryUsed[state.turn]) {
        return withResult(state, null);
      }
      const retryUsed = [...state.retryUsed];
      retryUsed[state.turn] = true;
      return { ...state, retryUsed };
    }
    case 'next':
      if (state.phase !== 'locked') {
        return state;
      }
      return state.turn + 1 < state.players.length
        ? { ...state, turn: state.turn + 1, phase: 'pass' }
        : { ...state, phase: 'reveal' };
    case 'rematch':
      return state.phase === 'reveal'
        ? startParty({ players: state.players, targetMs: event.targetMs, visibility: state.visibility })
        : state;
  }
}

export type RankedResult = {
  name: string;
  elapsedMs: number | null;
  errorMs: number | null;
  /** 1-based; players on equal whole-ms error share a place. Null for no time. */
  place: number | null;
};

/** Closest first by absolute whole-ms error; ties share a place (1, 1, 3); no-time players last. */
export function rankResults(
  players: readonly string[],
  results: readonly (number | null | undefined)[],
  targetMs: number,
): RankedResult[] {
  const timed = players
    .map((name, i) => ({ name, elapsedMs: results[i] ?? null, order: i }))
    .filter((entry): entry is { name: string; elapsedMs: number; order: number } => entry.elapsedMs !== null)
    .map((entry) => ({ ...entry, errorMs: errorMs(entry.elapsedMs, targetMs) }))
    .sort((a, b) => Math.abs(a.errorMs) - Math.abs(b.errorMs) || a.order - b.order);

  const ranked: RankedResult[] = [];
  timed.forEach((entry, index) => {
    const previous = timed[index - 1];
    const tied = previous !== undefined && Math.abs(previous.errorMs) === Math.abs(entry.errorMs);
    ranked.push({
      name: entry.name,
      elapsedMs: entry.elapsedMs,
      errorMs: entry.errorMs,
      place: tied ? ranked[index - 1].place : index + 1,
    });
  });

  const untimed = players
    .map((name, i) => ({ name, result: results[i] }))
    .filter((entry) => entry.result === null || entry.result === undefined)
    .map((entry) => ({ name: entry.name, elapsedMs: null, errorMs: null, place: null }));

  return [...ranked, ...untimed];
}
