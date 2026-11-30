import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadBests, loadHistory, recordSoloAttempt } from '@/storage';

const base = { mode: 'solo' as const, at: '2026-11-27T10:00:00.000Z', targetMs: 10000, visibility: 'peek' as const };

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('soloStore', () => {
  it('saves bests and history that are still there when loaded again', async () => {
    const first = await recordSoloAttempt({ ...base, elapsedMs: 10080 });
    expect(first.isNewBest).toBe(true);

    const second = await recordSoloAttempt({ ...base, elapsedMs: 10030 });
    expect(second).toMatchObject({ isNewBest: true, previous: { elapsedMs: 10080 } });

    const third = await recordSoloAttempt({ ...base, elapsedMs: 10200 });
    expect(third).toMatchObject({ isNewBest: false, best: { elapsedMs: 10030 } });

    // A fresh read is what the app sees after it is closed and reopened.
    expect((await loadBests())['10000:peek'].elapsedMs).toBe(10030);
    expect((await loadHistory()).map((a) => a.elapsedMs)).toEqual([10200, 10030, 10080]);
  });

  it('does not lose an attempt when two are recorded at once', async () => {
    await Promise.all([
      recordSoloAttempt({ ...base, elapsedMs: 10100 }),
      recordSoloAttempt({ ...base, elapsedMs: 10050 }),
    ]);
    expect(await loadHistory()).toHaveLength(2);
    expect((await loadBests())['10000:peek'].elapsedMs).toBe(10050);
  });
});
