import { FLOAT_NOISE_MS } from './precision';

export type Direction = 'early' | 'late' | 'exact';
export type Grade = 'dead-on' | 'excellent' | 'good' | 'close' | 'off';

/** Whole hundredths shown on the stopwatch for a time in ms (truncated). */
function hundredthsOf(ms: number): number {
  return Math.floor((ms + FLOAT_NOISE_MS) / 10);
}

/** Raw signed error in whole ms. Negative is early. Stored and used for tie-breaks. */
export function errorMs(elapsedMs: number, targetMs: number): number {
  return elapsedMs - targetMs;
}

/**
 * Signed error as the player sees it: the truncated display minus the target,
 * in hundredths. A 10,009 ms stop shows 10.00, so on a 10.00 target this is 0
 * ("Dead on"), even though the raw error is +9 ms. Grades and the +/- shown on
 * screen both use this, so the numbers on screen always agree with the grade.
 */
export function displayErrorHundredths(elapsedMs: number, targetMs: number): number {
  return hundredthsOf(elapsedMs) - hundredthsOf(targetMs);
}

export function directionOf(errorHundredths: number): Direction {
  if (errorHundredths < 0) {
    return 'early';
  }
  return errorHundredths > 0 ? 'late' : 'exact';
}

/** Handoff bands: Dead on (display equals target), ≤ 0.05, ≤ 0.10, ≤ 0.25, then Off. */
export function gradeOf(errorHundredths: number): Grade {
  const off = Math.abs(errorHundredths);
  if (off === 0) {
    return 'dead-on';
  }
  if (off <= 5) {
    return 'excellent';
  }
  if (off <= 10) {
    return 'good';
  }
  return off <= 25 ? 'close' : 'off';
}

export type RoundScore = {
  elapsedMs: number;
  targetMs: number;
  errorMs: number;
  errorHundredths: number;
  direction: Direction;
  grade: Grade;
};

export function scoreRound(elapsedMs: number, targetMs: number): RoundScore {
  const errorHundredths = displayErrorHundredths(elapsedMs, targetMs);
  return {
    elapsedMs,
    targetMs,
    errorMs: errorMs(elapsedMs, targetMs),
    errorHundredths,
    direction: directionOf(errorHundredths),
    grade: gradeOf(errorHundredths),
  };
}
