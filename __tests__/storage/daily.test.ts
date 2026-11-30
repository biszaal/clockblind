import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadDailyRecords, loadHistory, recordDailyAttempt, recordSoloAttempt } from '@/storage';
import { applyDaily, parseDaily } from '@/storage/daily';

const attempt = (dateKey: string, elapsedMs: number) => ({
  dateKey,
  targetMs: 9210,
  elapsedMs,
  at: `${dateKey}T10:00:00.000Z`,
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('applyDaily', () => {
  it('counts only the first finished attempt of a date', () => {
    const first = applyDaily({}, attempt('2026-11-25', 9300));
    expect(first.counted).toBe(true);
    const second = applyDaily(first.records, attempt('2026-11-25', 9210));
    expect(second.counted).toBe(false);
    expect(second.records['2026-11-25'].elapsedMs).toBe(9300);
  });
});

describe('parseDaily', () => {
  it('drops malformed entries', () => {
    const raw = JSON.stringify({
      '2026-11-25': { elapsedMs: 9300, targetMs: 9210, at: 'x' },
      'not-a-date': { elapsedMs: 9300, targetMs: 9210, at: 'x' },
      '2026-11-26': { elapsedMs: -1, targetMs: 9210, at: 'x' },
    });
    expect(Object.keys(parseDaily(raw))).toEqual(['2026-11-25']);
    expect(parseDaily('nope')).toEqual({});
  });
});

describe('recordDailyAttempt', () => {
  it('counts the first, labels later ones practice, and keeps the streak', async () => {
    await recordDailyAttempt(attempt('2026-11-24', 14800));
    const counted = await recordDailyAttempt(attempt('2026-11-25', 9300));
    expect(counted).toMatchObject({ counted: true, record: { elapsedMs: 9300 }, streak: 2 });

    const practice = await recordDailyAttempt(attempt('2026-11-25', 9211));
    expect(practice).toMatchObject({ counted: false, record: { elapsedMs: 9300 }, streak: 2 });

    expect(Object.keys(await loadDailyRecords())).toEqual(['2026-11-24', '2026-11-25']);
  });

  it('shares the last-50 history with solo, newest first', async () => {
    await recordSoloAttempt({ mode: 'solo', at: 'a', targetMs: 10000, visibility: 'peek', elapsedMs: 10100 });
    await recordDailyAttempt(attempt('2026-11-25', 9300));
    const history = await loadHistory();
    expect(history.map((h) => h.mode)).toEqual(['daily', 'solo']);
    expect(history[0]).toMatchObject({ visibility: 'blind', targetMs: 9210, elapsedMs: 9300 });
  });
});
