import { DATE_KEY } from './bests';

/** The counted (first finished) daily attempt for one UTC date. */
export type DailyRecord = { elapsedMs: number; targetMs: number; at: string };

/** Counted daily attempts keyed by UTC date "YYYY-MM-DD". */
export type DailyRecords = Record<string, DailyRecord>;

export type DailyAttempt = { dateKey: string; targetMs: number; elapsedMs: number; at: string };

/** The first finished attempt of a date counts; later ones are practice and change nothing here. */
export function applyDaily(records: DailyRecords, attempt: DailyAttempt): { records: DailyRecords; counted: boolean } {
  if (records[attempt.dateKey]) {
    return { records, counted: false };
  }
  const record = { elapsedMs: attempt.elapsedMs, targetMs: attempt.targetMs, at: attempt.at };
  return { records: { ...records, [attempt.dateKey]: record }, counted: true };
}

/** Reads stored daily records, dropping anything malformed instead of crashing. */
export function parseDaily(raw: string | null): DailyRecords {
  let data: unknown = null;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {};
  }
  const records: DailyRecords = {};
  for (const [key, value] of Object.entries(data)) {
    const record = value as Partial<DailyRecord> | null;
    if (
      DATE_KEY.test(key) &&
      record &&
      Number.isInteger(record.elapsedMs) &&
      (record.elapsedMs ?? -1) >= 0 &&
      Number.isInteger(record.targetMs) &&
      typeof record.at === 'string'
    ) {
      records[key] = { elapsedMs: record.elapsedMs as number, targetMs: record.targetMs as number, at: record.at };
    }
  }
  return records;
}
