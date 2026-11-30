import AsyncStorage from '@react-native-async-storage/async-storage';

import { streakLength } from '@/timing';

import {
  appendHistory,
  applyAttempt,
  parseBests,
  parseHistory,
  type AttemptOutcome,
  type Bests,
  type HistoryEntry,
  type SoloAttempt,
} from './bests';
import { applyDaily, parseDaily, type DailyAttempt, type DailyRecord, type DailyRecords } from './daily';

// On-device only. Nothing here leaves the phone, and no player names are ever stored.
const BESTS_KEY = 'clockblind:solo-bests:v1';
const HISTORY_KEY = 'clockblind:history:v1';
const DAILY_KEY = 'clockblind:daily:v1';

async function read<T>(key: string, parse: (raw: string | null) => T): Promise<T> {
  try {
    return parse(await AsyncStorage.getItem(key));
  } catch {
    return parse(null);
  }
}

export const loadBests = (): Promise<Bests> => read(BESTS_KEY, parseBests);
export const loadHistory = (): Promise<HistoryEntry[]> => read(HISTORY_KEY, parseHistory);
export const loadDailyRecords = (): Promise<DailyRecords> => read(DAILY_KEY, parseDaily);

// Read-modify-write runs one at a time so two quick saves can't overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

async function write(pairs: [string, string][]): Promise<void> {
  try {
    await AsyncStorage.multiSet(pairs);
  } catch (error) {
    // The result is still shown; only persistence is lost.
    if (__DEV__) {
      console.warn('Could not save the attempt', error);
    }
  }
}

/** Adds a finished solo round to history and updates the best for its target and visibility. */
export function recordSoloAttempt(attempt: SoloAttempt): Promise<Omit<AttemptOutcome, 'bests'>> {
  return serial(async () => {
    const [bests, history] = await Promise.all([loadBests(), loadHistory()]);
    const outcome = applyAttempt(bests, attempt);
    await write([
      [BESTS_KEY, JSON.stringify(outcome.bests)],
      [HISTORY_KEY, JSON.stringify(appendHistory(history, attempt))],
    ]);
    return { isNewBest: outcome.isNewBest, best: outcome.best, previous: outcome.previous };
  });
}

/** "Reset my stats": clears bests, history and daily records (settings are kept). */
export function resetStats(): Promise<void> {
  return serial(() => AsyncStorage.multiRemove([BESTS_KEY, HISTORY_KEY, DAILY_KEY]));
}

export type DailyOutcome = {
  /** True if this was the first finished attempt of the day (the counted one). */
  counted: boolean;
  /** The counted attempt for this date (this one, or the earlier one if this was practice). */
  record: DailyRecord;
  streak: number;
};

/** Records a finished daily round. The first of the UTC day counts; later ones are practice. */
export function recordDailyAttempt(attempt: DailyAttempt): Promise<DailyOutcome> {
  return serial(async () => {
    const [records, history] = await Promise.all([loadDailyRecords(), loadHistory()]);
    const outcome = applyDaily(records, attempt);
    const entry: HistoryEntry = {
      mode: 'daily',
      at: attempt.at,
      targetMs: attempt.targetMs,
      visibility: 'blind',
      elapsedMs: attempt.elapsedMs,
      dateKey: attempt.dateKey,
      counted: outcome.counted,
    };
    await write([
      [DAILY_KEY, JSON.stringify(outcome.records)],
      [HISTORY_KEY, JSON.stringify(appendHistory(history, entry))],
    ]);
    return {
      counted: outcome.counted,
      record: outcome.records[attempt.dateKey],
      streak: streakLength(Object.keys(outcome.records), attempt.dateKey),
    };
  });
}
