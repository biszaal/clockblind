import { FLOAT_NOISE_MS } from './precision';

/**
 * Milliseconds to seconds with two decimals, truncated like a real stopwatch:
 * 10,009 ms shows "10.00" and 9,999 ms shows "9.99".
 *
 * A worklet so the UI-thread running display can call it too.
 */
export function formatHundredths(ms: number): string {
  'worklet';
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0.00';
  }
  const hundredths = Math.floor((ms + FLOAT_NOISE_MS) / 10);
  const seconds = Math.floor(hundredths / 100);
  const fraction = hundredths % 100;
  return `${seconds}.${fraction < 10 ? '0' : ''}${fraction}`;
}

/**
 * A whole-ms error as signed seconds to the millisecond: +0.009, −0.120, 0.000.
 * Party reveals rank on whole ms, so they show the error at that precision;
 * times themselves are still shown truncated to 0.01 s.
 */
export function formatSignedMs(ms: number): string {
  const abs = Math.abs(Math.trunc(ms));
  const text = `${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`;
  if (ms > 0) {
    return `+${text}`;
  }
  return ms < 0 ? `−${text}` : text;
}

/** A signed error in hundredths: +0.04, −1.23 (true minus sign), or 0.00. */
export function formatSignedHundredths(hundredths: number): string {
  const magnitude = formatHundredths(Math.abs(hundredths) * 10);
  if (hundredths > 0) {
    return `+${magnitude}`;
  }
  if (hundredths < 0) {
    return `−${magnitude}`;
  }
  return magnitude;
}
