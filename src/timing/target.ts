export const PRESET_TARGETS_MS = [5000, 10000, 15000] as const;
export const DEFAULT_TARGET_MS = 10000;
export const MIN_TARGET_MS = 1000;
/** A filmed attempt stays short: the longest round is the 15.00 preset. */
export const MAX_TARGET_MS = 15000;

export type Visibility = 'visible' | 'peek' | 'blind';
export const VISIBILITIES: readonly Visibility[] = ['visible', 'peek', 'blind'];

/** Peek shows the running clock for this long, then hides it. */
export const PEEK_SHOWN_MS = 3000;

const RANGE_ERROR = 'Pick between 1.00 and 15.00 seconds.';

export type TargetParse = { ok: true; ms: number } | { ok: false; error: string };

/** Reads a custom target typed as seconds ("7", "7.5", "7.25", "8,40"). */
export function parseTargetInput(text: string): TargetParse {
  const match = /^(\d{1,2})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) {
    return { ok: false, error: 'Type seconds with up to two decimals, like 7.25.' };
  }
  const ms = Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(2, '0')) * 10;
  return isValidTargetMs(ms) ? { ok: true, ms } : { ok: false, error: RANGE_ERROR };
}

/** Whole hundredths between 1.00 and 15.00 s. Also guards route params. */
export function isValidTargetMs(ms: number): boolean {
  return Number.isInteger(ms) && ms % 10 === 0 && ms >= MIN_TARGET_MS && ms <= MAX_TARGET_MS;
}

const RANDOM_MIN_MS = 3000;
const RANDOM_STEPS = 1201; // 3.00 to 15.00 s in hundredths, inclusive

/**
 * A fresh party target (used by Rematch): 3.00–15.00 s in whole hundredths,
 * never equal to `excludeMs` so a rematch always changes the target.
 */
export function randomTargetMs(rng: () => number = Math.random, excludeMs?: number): number {
  for (;;) {
    const ms = RANDOM_MIN_MS + Math.floor(rng() * RANDOM_STEPS) * 10;
    if (ms !== excludeMs) {
      return ms;
    }
  }
}

export function parseVisibility(value: unknown): Visibility | null {
  return VISIBILITIES.includes(value as Visibility) ? (value as Visibility) : null;
}
