import {
  HISTORY_LIMIT,
  appendHistory,
  applyAttempt,
  bestsList,
  isBetter,
  parseBests,
  parseHistory,
  type HistoryEntry,
  type SoloAttempt,
} from '@/storage/bests';

const attempt = (elapsedMs: number, overrides: Partial<SoloAttempt> = {}): SoloAttempt => ({
  mode: 'solo',
  at: '2026-11-27T10:00:00.000Z',
  targetMs: 10000,
  visibility: 'blind',
  elapsedMs,
  ...overrides,
});

describe('isBetter', () => {
  it('prefers the smaller displayed error', () => {
    expect(isBetter(10030, 10060, 10000)).toBe(true);
    expect(isBetter(9970, 10020, 10000)).toBe(false);
  });

  it('breaks a displayed tie on whole-ms error', () => {
    // Both show 10.00; 10002 is closer than 10009.
    expect(isBetter(10002, 10009, 10000)).toBe(true);
    expect(isBetter(10009, 10002, 10000)).toBe(false);
  });

  it('keeps the earlier best on an exact tie', () => {
    expect(isBetter(10004, 10004, 10000)).toBe(false);
  });
});

describe('applyAttempt', () => {
  it('records the first attempt as the best', () => {
    const result = applyAttempt({}, attempt(10120));
    expect(result.isNewBest).toBe(true);
    expect(result.previous).toBeNull();
    expect(result.bests['10000:blind']).toEqual({ elapsedMs: 10120, at: '2026-11-27T10:00:00.000Z' });
  });

  it('keeps bests separate per target and visibility', () => {
    const first = applyAttempt({}, attempt(10120)).bests;
    const second = applyAttempt(first, attempt(10500, { visibility: 'visible' }));
    expect(second.isNewBest).toBe(true);
    expect(Object.keys(second.bests).sort()).toEqual(['10000:blind', '10000:visible']);
  });

  it('only replaces a best with a better attempt', () => {
    const start = applyAttempt({}, attempt(10050)).bests;
    const worse = applyAttempt(start, attempt(10200));
    expect(worse.isNewBest).toBe(false);
    expect(worse.best.elapsedMs).toBe(10050);
    expect(worse.bests).toBe(start);

    const better = applyAttempt(start, attempt(9990));
    expect(better.isNewBest).toBe(true);
    expect(better.previous?.elapsedMs).toBe(10050);
    expect(better.best.elapsedMs).toBe(9990);
  });
});

describe('appendHistory', () => {
  it('puts the newest attempt first and keeps the last 50', () => {
    let history: HistoryEntry[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      history = appendHistory(history, attempt(10000 + i));
    }
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[0].elapsedMs).toBe(10000 + HISTORY_LIMIT + 4);
  });
});

describe('parsing stored data', () => {
  it('survives missing or corrupt storage', () => {
    expect(parseBests(null)).toEqual({});
    expect(parseBests('not json')).toEqual({});
    expect(parseBests('[1,2]')).toEqual({});
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
  });

  it('drops malformed entries and keeps good ones', () => {
    const bests = parseBests(
      JSON.stringify({
        '10000:blind': { elapsedMs: 10020, at: 'x' },
        '10000:sideways': { elapsedMs: 10020, at: 'x' },
        '5000:peek': { elapsedMs: 'fast', at: 'x' },
      }),
    );
    expect(Object.keys(bests)).toEqual(['10000:blind']);

    const history = parseHistory(JSON.stringify([attempt(10010), { nope: true }]));
    expect(history).toEqual([attempt(10010)]);
  });
});

describe('bestsList', () => {
  it('sorts by target, then Visible, Peek, Blind', () => {
    let bests = {};
    for (const a of [
      attempt(15010, { targetMs: 15000, visibility: 'visible' }),
      attempt(10030, { visibility: 'blind' }),
      attempt(10010, { visibility: 'visible' }),
      attempt(10020, { visibility: 'peek' }),
    ]) {
      bests = applyAttempt(bests, a).bests;
    }
    expect(bestsList(bests).map((b) => `${b.targetMs}:${b.visibility}`)).toEqual([
      '10000:visible',
      '10000:peek',
      '10000:blind',
      '15000:visible',
    ]);
  });
});
