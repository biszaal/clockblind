/**
 * Daily target: one per UTC date, the same on every phone, with no server.
 * Honour system: changing the phone's date changes the target (accepted for the MVP).
 */

const DAY_MS = 86_400_000;
const DAILY_MIN_MS = 3000;
const DAILY_STEPS = 1201; // 3.00 to 15.00 s in hundredths, inclusive

/** "YYYY-MM-DD" for the UTC calendar date of `date`. Wall clock is fine here: it picks a day, it never times anything. */
export function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateKey: string, days: number): string {
  return utcDateKey(new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS));
}

// FNV-1a then the murmur3 finaliser: plain 32-bit integer maths, so every
// JS engine on every phone gets identical results. Do not change: existing
// players would see a different target for days already played.
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function fmix32(input: number): number {
  let h = input;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function seededTargetMs(seed: string): number {
  return DAILY_MIN_MS + (fmix32(fnv1a(seed)) % DAILY_STEPS) * 10;
}

function rawDailyTargetMs(dateKey: string): number {
  return seededTargetMs(`clockblind-daily-${dateKey}`);
}

/**
 * Target for a UTC date, from a seeded hash of "clockblind-daily-YYYY-MM-DD",
 * between 3.00 and 15.00 s in whole hundredths. If the hash happens to repeat
 * yesterday's target, a fixed reroll is used so two days in a row never match.
 */
export function dailyTargetMs(dateKey: string): number {
  const target = rawDailyTargetMs(dateKey);
  if (target !== rawDailyTargetMs(addDays(dateKey, -1))) {
    return target;
  }
  return seededTargetMs(`clockblind-daily-${dateKey}-reroll`);
}

/** #1 on the start date. Null before it. */
export function dailyNumber(dateKey: string, startDateKey: string): number | null {
  const days = Math.round((Date.parse(`${dateKey}T00:00:00Z`) - Date.parse(`${startDateKey}T00:00:00Z`)) / DAY_MS);
  return days >= 0 ? days + 1 : null;
}

/**
 * Consecutive days with a counted daily, ending today, or ending yesterday
 * if today hasn't been played yet (the streak is still alive until midnight UTC).
 */
export function streakLength(countedDateKeys: Iterable<string>, todayKey: string): number {
  const played = new Set(countedDateKeys);
  let day = played.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let streak = 0;
  while (played.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}
