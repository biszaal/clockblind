import { VISIBILITIES, displayErrorHundredths, errorMs, isValidTargetMs, parseVisibility, type Visibility } from '@/timing';

/** One finished (not voided) solo round. `at` is wall-clock time for display only, never used for timing. */
export type SoloAttempt = {
  mode: 'solo';
  at: string;
  targetMs: number;
  visibility: Visibility;
  elapsedMs: number;
};

/** A finished daily attempt in history. Daily is always Blind. */
export type DailyHistoryEntry = {
  mode: 'daily';
  at: string;
  targetMs: number;
  visibility: 'blind';
  elapsedMs: number;
  dateKey: string;
  counted: boolean;
};

/** The last-50 history mixes solo and daily attempts. Party rounds are never stored (they carry names). */
export type HistoryEntry = SoloAttempt | DailyHistoryEntry;

export type BestRecord = { elapsedMs: number; at: string };

/** Personal bests keyed by `${targetMs}:${visibility}`. */
export type Bests = Record<string, BestRecord>;

export const HISTORY_LIMIT = 50;

export function bestKey(targetMs: number, visibility: Visibility): string {
  return `${targetMs}:${visibility}`;
}

/** Smaller displayed error wins; whole-ms error breaks a tie; an exact tie keeps the older best. */
export function isBetter(candidateMs: number, currentMs: number, targetMs: number): boolean {
  const candidate = Math.abs(displayErrorHundredths(candidateMs, targetMs));
  const current = Math.abs(displayErrorHundredths(currentMs, targetMs));
  if (candidate !== current) {
    return candidate < current;
  }
  return Math.abs(errorMs(candidateMs, targetMs)) < Math.abs(errorMs(currentMs, targetMs));
}

export type AttemptOutcome = {
  bests: Bests;
  isNewBest: boolean;
  /** The best for this target and visibility after this attempt. */
  best: BestRecord;
  /** The best before this attempt, or null if this was the first. */
  previous: BestRecord | null;
};

export function applyAttempt(bests: Bests, attempt: SoloAttempt): AttemptOutcome {
  const key = bestKey(attempt.targetMs, attempt.visibility);
  const previous = bests[key] ?? null;
  if (previous && !isBetter(attempt.elapsedMs, previous.elapsedMs, attempt.targetMs)) {
    return { bests, isNewBest: false, best: previous, previous };
  }
  const best = { elapsedMs: attempt.elapsedMs, at: attempt.at };
  return { bests: { ...bests, [key]: best }, isNewBest: true, best, previous };
}

/** Newest first, capped at the last 50. */
export function appendHistory(
  history: readonly HistoryEntry[],
  attempt: HistoryEntry,
  limit = HISTORY_LIMIT,
): HistoryEntry[] {
  return [attempt, ...history].slice(0, limit);
}

function isWholeMs(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function safeJson(raw: string | null): unknown {
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Reads stored bests, dropping anything malformed instead of crashing. */
export function parseBests(raw: string | null): Bests {
  const data = safeJson(raw);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {};
  }
  const bests: Bests = {};
  for (const [key, value] of Object.entries(data)) {
    const [target, visibility] = key.split(':');
    const record = value as Partial<BestRecord> | null;
    if (
      isValidTargetMs(Number(target)) &&
      parseVisibility(visibility) &&
      record &&
      isWholeMs(record.elapsedMs) &&
      typeof record.at === 'string'
    ) {
      bests[key] = { elapsedMs: record.elapsedMs, at: record.at };
    }
  }
  return bests;
}

/** Reads stored history, dropping anything malformed instead of crashing. */
export function parseHistory(raw: string | null): HistoryEntry[] {
  const data = safeJson(raw);
  if (!Array.isArray(data)) {
    return [];
  }
  return data.filter((item): item is HistoryEntry => {
    if (
      typeof item !== 'object' ||
      item === null ||
      typeof item.at !== 'string' ||
      !isValidTargetMs(item.targetMs) ||
      parseVisibility(item.visibility) === null ||
      !isWholeMs(item.elapsedMs)
    ) {
      return false;
    }
    if (item.mode === 'solo') {
      return true;
    }
    return (
      item.mode === 'daily' &&
      item.visibility === 'blind' &&
      DATE_KEY.test(item.dateKey) &&
      typeof item.counted === 'boolean'
    );
  });
}

export const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export type BestEntry = { targetMs: number; visibility: Visibility; elapsedMs: number };

/** Bests for display: by target, then Visible, Peek, Blind. */
export function bestsList(bests: Bests): BestEntry[] {
  return Object.entries(bests)
    .map(([key, record]) => {
      const [target, visibility] = key.split(':');
      return { targetMs: Number(target), visibility: visibility as Visibility, elapsedMs: record.elapsedMs };
    })
    .sort(
      (a, b) =>
        a.targetMs - b.targetMs || VISIBILITIES.indexOf(a.visibility) - VISIBILITIES.indexOf(b.visibility),
    );
}
