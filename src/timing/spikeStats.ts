/**
 * Phase 1 spike measurements: how far performance.now() elapsed drifts from
 * the touch-timestamp elapsed, and how late the JS handler ran after the touch.
 */

/** Perf elapsed minus native elapsed. Positive when the JS-side clock ran long. */
export function gapMs(nativeElapsedMs: number, perfElapsedMs: number): number {
  return perfElapsedMs - nativeElapsedMs;
}

// Android touch timestamps are whole ms, so a touch can look up to 1 ms
// "later" than the handler that read performance.now().
const MIN_PLAUSIBLE_DELAY_MS = -1;
// A handler that runs more than 5 s after its touch means the clocks differ,
// not that the JS thread was that slow.
const MAX_PLAUSIBLE_DELAY_MS = 5000;

/**
 * performance.now() at the top of the handler minus the touch's
 * nativeEvent.timestamp. Returns null when the two clearly don't share a time
 * base, so the UI can say so instead of showing a meaningless number.
 */
export function handlerDelayMs(perfAtHandlerMs: number, nativeTimestampMs: number): number | null {
  const delay = perfAtHandlerMs - nativeTimestampMs;
  if (!Number.isFinite(delay) || delay < MIN_PLAUSIBLE_DELAY_MS || delay > MAX_PLAUSIBLE_DELAY_MS) {
    return null;
  }
  return delay;
}

export type GapSummary = {
  count: number;
  medianAbsMs: number;
  worstAbsMs: number;
};

/** Median and worst absolute gap, for the Notion decision log. */
export function summarizeGaps(gaps: readonly number[]): GapSummary | null {
  if (gaps.length === 0) {
    return null;
  }
  const abs = gaps.map(Math.abs).sort((a, b) => a - b);
  const mid = Math.floor(abs.length / 2);
  const medianAbsMs = abs.length % 2 === 0 ? (abs[mid - 1] + abs[mid]) / 2 : abs[mid];
  return { count: abs.length, medianAbsMs, worstAbsMs: abs[abs.length - 1] };
}
