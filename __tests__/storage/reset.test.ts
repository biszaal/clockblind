import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadBests, loadDailyRecords, loadHistory, recordDailyAttempt, recordSoloAttempt, resetStats } from '@/storage';

describe('resetStats', () => {
  it('clears bests, history and daily records but leaves settings alone', async () => {
    await AsyncStorage.setItem('clockblind:settings:v1', '{"haptics":false}');
    await recordSoloAttempt({ mode: 'solo', at: 'a', targetMs: 10000, visibility: 'blind', elapsedMs: 10020 });
    await recordDailyAttempt({ dateKey: '2026-11-30', targetMs: 9000, elapsedMs: 9100, at: 'b' });

    await resetStats();

    expect(await loadBests()).toEqual({});
    expect(await loadHistory()).toEqual([]);
    expect(await loadDailyRecords()).toEqual({});
    expect(await AsyncStorage.getItem('clockblind:settings:v1')).toBe('{"haptics":false}');
  });
});
