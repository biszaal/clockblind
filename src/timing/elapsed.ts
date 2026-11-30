import { FLOAT_NOISE_MS } from './precision';

/**
 * Elapsed time between two touch timestamps, in milliseconds.
 *
 * Both values must be the press event's `nativeEvent.timestamp`, the clock
 * chosen in the Phase 1 spike (see docs/timing.md). Never pass Date.now() here.
 */
export function elapsedMs(startTs: number, stopTs: number): number {
  if (!Number.isFinite(startTs) || !Number.isFinite(stopTs)) {
    throw new RangeError(`elapsedMs needs finite timestamps, got ${startTs} and ${stopTs}`);
  }
  return stopTs - startTs;
}

/** Truncate to whole milliseconds (what we store), consistent with the stopwatch display. */
export function toWholeMs(ms: number): number {
  return Math.floor(ms + FLOAT_NOISE_MS);
}
