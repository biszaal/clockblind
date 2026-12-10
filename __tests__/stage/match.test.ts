import {
  applyRound,
  eligiblePlayers,
  newMatch,
  rankRound,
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

describe('rankRound', () => {
  it('ranks by the match rule, so the round winner is first', () => {
    // 10009 shows 10.00 (dead on); 9999 shows 9.99 though its raw error is smaller
    const entries = [
      { id: 'a', name: 'A', elapsedMs: 9999 },
      { id: 'b', name: 'B', elapsedMs: 10009 },
    ];
    expect(rankRound(entries, T)).toEqual([
      { name: 'B', elapsedMs: 10009, errorMs: 9, place: 1 },
      { name: 'A', elapsedMs: 9999, errorMs: -1, place: 2 },
    ]);
    expect(roundWinners(entries, T).winners).toEqual(['b']);
  });

  it('shares a place on an exact tie and puts no-time players last', () => {
    const ranked = rankRound(
      [
        { name: 'N', elapsedMs: null },
        { name: 'C', elapsedMs: 10100 },
        { name: 'A', elapsedMs: 10030 },
        { name: 'B', elapsedMs: 9970 },
      ],
      T,
    );
    expect(ranked.map((r) => [r.name, r.place])).toEqual([
      ['A', 1],
      ['B', 1],
      ['C', 3],
      ['N', null],
    ]);
    expect(ranked[3]).toEqual({ name: 'N', elapsedMs: null, errorMs: null, place: null });
  });
});
