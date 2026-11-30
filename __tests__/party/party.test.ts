import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  partyReducer,
  rankResults,
  resolvePlayerNames,
  startParty,
  type PartyState,
} from '@/party';

const setup = { players: ['Mirela', 'Tenzin', 'Ola'], targetMs: 10000, visibility: 'blind' as const };

function play(state: PartyState, ...events: Parameters<typeof partyReducer>[1][]): PartyState {
  return events.reduce(partyReducer, state);
}

describe('resolvePlayerNames', () => {
  it('fills blanks with "Player N" and trims', () => {
    expect(resolvePlayerNames(['  Mirela ', '', '   '])).toEqual(['Mirela', 'Player 2', 'Player 3']);
  });

  it('caps names at 16 characters', () => {
    expect(resolvePlayerNames(['Bartholomew-Hargreaves', 'Ola'])[0]).toBe('Bartholomew-Harg');
  });

  it('knows the 2–6 player limits', () => {
    expect([MIN_PLAYERS, MAX_PLAYERS]).toEqual([2, 6]);
  });
});

describe('partyReducer', () => {
  it('starts by passing to the first player', () => {
    const state = startParty(setup);
    expect(state).toMatchObject({ phase: 'pass', turn: 0 });
  });

  it('runs pass → play → locked → pass for each player, then reveals', () => {
    let state = startParty(setup);
    state = play(state, { type: 'ready' });
    expect(state.phase).toBe('play');
    state = play(state, { type: 'stopped', elapsedMs: 10020 });
    expect(state).toMatchObject({ phase: 'locked', turn: 0 });
    state = play(state, { type: 'next' });
    expect(state).toMatchObject({ phase: 'pass', turn: 1 });
    state = play(
      state,
      { type: 'ready' },
      { type: 'stopped', elapsedMs: 9990 },
      { type: 'next' },
      { type: 'ready' },
      { type: 'stopped', elapsedMs: 10500 },
      { type: 'next' },
    );
    expect(state.phase).toBe('reveal');
    expect(state.results).toEqual([10020, 9990, 10500]);
  });

  it('gives a voided turn one retry, then records no time', () => {
    let state = play(startParty(setup), { type: 'ready' }, { type: 'voided' });
    expect(state).toMatchObject({ phase: 'play', turn: 0, retryUsed: [true, false, false] });

    state = play(state, { type: 'voided' });
    expect(state).toMatchObject({ phase: 'locked', turn: 0 });
    expect(state.results[0]).toBeNull();
  });

  it('lets a retry still count when it succeeds', () => {
    const state = play(startParty(setup), { type: 'ready' }, { type: 'voided' }, { type: 'stopped', elapsedMs: 10040 });
    expect(state).toMatchObject({ phase: 'locked' });
    expect(state.results[0]).toBe(10040);
  });

  it('ignores events that do not fit the current phase', () => {
    const state = startParty(setup);
    expect(partyReducer(state, { type: 'stopped', elapsedMs: 1 })).toBe(state);
    expect(partyReducer(state, { type: 'next' })).toBe(state);
  });

  it('rematches with the same players, a new target and a clean slate', () => {
    let state = startParty(setup);
    for (let i = 0; i < 3; i++) {
      state = play(state, { type: 'ready' }, { type: 'stopped', elapsedMs: 10000 + i }, { type: 'next' });
    }
    const rematch = partyReducer(state, { type: 'rematch', targetMs: 7340 });
    expect(rematch).toMatchObject({ phase: 'pass', turn: 0, targetMs: 7340, players: setup.players });
    expect(rematch.results).toEqual([undefined, undefined, undefined]);
    expect(rematch.retryUsed).toEqual([false, false, false]);
  });
});

describe('rankResults', () => {
  it('ranks closest first by whole-ms error', () => {
    const ranked = rankResults(['A', 'B', 'C'], [10120, 9990, 10009], 10000);
    expect(ranked.map((r) => [r.place, r.name, r.errorMs])).toEqual([
      [1, 'C', 9],
      [2, 'B', -10],
      [3, 'A', 120],
    ]);
  });

  it('shares a place on equal ms (early and late count the same) and skips the next place', () => {
    const ranked = rankResults(['A', 'B', 'C', 'D'], [9980, 10020, 10100, 10300], 10000);
    expect(ranked.map((r) => [r.place, r.name])).toEqual([
      [1, 'A'],
      [1, 'B'],
      [3, 'C'],
      [4, 'D'],
    ]);
  });

  it('puts players with no time last, without a place', () => {
    const ranked = rankResults(['A', 'B', 'C'], [null, 10500, 10010], 10000);
    expect(ranked.map((r) => [r.place, r.name])).toEqual([
      [1, 'C'],
      [2, 'B'],
      [null, 'A'],
    ]);
  });
});
