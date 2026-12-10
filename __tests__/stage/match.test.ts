import {
  applyRound,
  eligiblePlayers,
  newMatch,
  roundWinners,
  WIN_POINTS,
  type MatchState,
} from '@/stage/match';

const T = 10000;

describe('roundWinners', () => {
  it('closest displayed error wins', () => {
    expect(
      roundWinners([{ id: 'a', elapsedMs: 10040 }, { id: 'b', elapsedMs: 9970 }], T),
    ).toEqual({ winners: ['b'], replay: false });
  });
  it('raw ms breaks a tie on the display', () => {
    // both show 10.00; a is +9 ms, b is +2 ms
    expect(
      roundWinners([{ id: 'a', elapsedMs: 10009 }, { id: 'b', elapsedMs: 10002 }], T).winners,
    ).toEqual(['b']);
  });
  it('an exact raw tie gives both a point', () => {
    expect(
      roundWinners([{ id: 'a', elapsedMs: 10030 }, { id: 'b', elapsedMs: 9970 }], T).winners.sort(),
    ).toEqual(['a', 'b']);
  });
  it('nobody timed means replay', () => {
    expect(roundWinners([{ id: 'a', elapsedMs: null }], T)).toEqual({ winners: [], replay: true });
    expect(roundWinners([], T)).toEqual({ winners: [], replay: true });
  });
  it('null entries cannot win', () => {
    expect(
      roundWinners([{ id: 'a', elapsedMs: null }, { id: 'b', elapsedMs: 12000 }], T),
    ).toEqual({ winners: ['b'], replay: false });
  });
});

describe('newMatch', () => {
  it('starts everyone on zero', () => {
    expect(newMatch(['a', 'b'])).toEqual({ points: { a: 0, b: 0 }, suddenDeath: null, winner: null });
  });
});

describe('applyRound', () => {
  it('first to three wins', () => {
    let m = newMatch(['a', 'b']);
    for (let i = 0; i < WIN_POINTS; i++) m = applyRound(m, { winners: ['a'], replay: false });
    expect(m.winner).toBe('a');
  });
  it('two players reaching three together go to sudden death', () => {
    let m: MatchState = { points: { a: 2, b: 2, c: 1 }, suddenDeath: null, winner: null };
    m = applyRound(m, { winners: ['a', 'b'], replay: false });
    expect(m).toMatchObject({ suddenDeath: ['a', 'b'], winner: null });
    expect(eligiblePlayers(m, ['a', 'b', 'c'])).toEqual(['a', 'b']);
    m = applyRound(m, { winners: ['b'], replay: false });
    expect(m.winner).toBe('b');
  });
  it('does not mutate its input', () => {
    const m = newMatch(['a', 'b']);
    const frozen = JSON.stringify(m);
    const next = applyRound(m, { winners: ['a'], replay: false });
    expect(JSON.stringify(m)).toBe(frozen);
    expect(next).not.toBe(m);
    expect(next.points).not.toBe(m.points);
    expect(next.points.a).toBe(1);
  });
  it('a replay leaves the state unchanged', () => {
    const m = newMatch(['a', 'b']);
    expect(applyRound(m, { winners: [], replay: true })).toEqual(m);
    expect(applyRound(m, { winners: ['a'], replay: true })).toEqual(m);
  });
  it('once there is a winner, further rounds change nothing', () => {
    const m: MatchState = { points: { a: 3, b: 1 }, suddenDeath: null, winner: 'a' };
    expect(applyRound(m, { winners: ['b'], replay: false })).toEqual(m);
  });
  it('in sudden death, wins by outsiders are ignored', () => {
    const m: MatchState = { points: { a: 3, b: 3, c: 1 }, suddenDeath: ['a', 'b'], winner: null };
    const next = applyRound(m, { winners: ['c'], replay: false });
    expect(next).toMatchObject({ suddenDeath: ['a', 'b'], winner: null });
    expect(next.points).toEqual(m.points);
  });
  it('in sudden death, a repeat tie narrows to those who tied', () => {
    const m: MatchState = { points: { a: 3, b: 3, c: 3 }, suddenDeath: ['a', 'b', 'c'], winner: null };
    const next = applyRound(m, { winners: ['a', 'c', 'x'], replay: false });
    expect(next).toMatchObject({ suddenDeath: ['a', 'c'], winner: null });
  });
  it('in sudden death, an outsider tied with one insider still lets the insider win', () => {
    const m: MatchState = { points: { a: 3, b: 3, c: 1 }, suddenDeath: ['a', 'b'], winner: null };
    expect(applyRound(m, { winners: ['a', 'c'], replay: false }).winner).toBe('a');
  });
  it('a lone leader reaching three beats players still below', () => {
    const m: MatchState = { points: { a: 2, b: 2 }, suddenDeath: null, winner: null };
    const next = applyRound(m, { winners: ['a'], replay: false });
    expect(next.winner).toBe('a');
    expect(next.suddenDeath).toBeNull();
  });
});

describe('eligiblePlayers', () => {
  it('is everyone outside sudden death', () => {
    expect(eligiblePlayers(newMatch(['a', 'b']), ['a', 'b'])).toEqual(['a', 'b']);
  });
});
