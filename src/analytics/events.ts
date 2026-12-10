import { displayErrorHundredths, type Visibility, type VoidReason } from '@/timing';

/**
 * The only analytics Clockblind sends, from the handoff's allowlist. No names,
 * no exact times, no free text: every property is a small fixed set of values.
 */
export type Mode = 'solo' | 'party' | 'daily';
export type TargetBucket = '10' | '5' | '15' | 'custom' | 'daily';
export type ErrorBucket = '0' | '<=50' | '<=100' | '<=250' | '>250';

export type AnalyticsEvents = {
  app_opened: Record<string, never>;
  round_started: { mode: Mode; visibility: Visibility; target_bucket: TargetBucket };
  round_finished: { mode: Mode; visibility: Visibility; error_bucket: ErrorBucket; direction: 'early' | 'late' | 'exact' };
  round_voided: { mode: Mode; reason: VoidReason };
  party_finished: { player_count: number };
  daily_finished: { counted: boolean; error_bucket: ErrorBucket };
  share_opened: { card: Mode };
  /** Sheet opened for a result. `via` is the picture card or the plain-text fallback. */
  result_shared: { card: Mode; via: 'image' | 'text' };
  filming_mode_toggled: { enabled: boolean };
  settings_changed: { setting: 'haptics' | 'contrast' };
};
export type AnalyticsEvent = keyof AnalyticsEvents;

const MODES = ['solo', 'party', 'daily'];
const VISIBILITIES = ['visible', 'peek', 'blind'];
const ERROR_BUCKETS = ['0', '<=50', '<=100', '<=250', '>250'];

type Check = (value: unknown) => boolean;
const oneOf =
  (values: readonly unknown[]): Check =>
  (value) =>
    values.includes(value);
const playerCount: Check = (value) => Number.isInteger(value) && (value as number) >= 2 && (value as number) <= 6;

/** Allowed properties per event, each with the values it may take. */
const ALLOWLIST: Record<AnalyticsEvent, Record<string, Check>> = {
  app_opened: {},
  round_started: {
    mode: oneOf(MODES),
    visibility: oneOf(VISIBILITIES),
    target_bucket: oneOf(['10', '5', '15', 'custom', 'daily']),
  },
  round_finished: {
    mode: oneOf(MODES),
    visibility: oneOf(VISIBILITIES),
    error_bucket: oneOf(ERROR_BUCKETS),
    direction: oneOf(['early', 'late', 'exact']),
  },
  round_voided: { mode: oneOf(MODES), reason: oneOf(['background', 'too_fast', 'second_touch']) },
  party_finished: { player_count: playerCount },
  daily_finished: { counted: oneOf([true, false]), error_bucket: oneOf(ERROR_BUCKETS) },
  share_opened: { card: oneOf(MODES) },
  result_shared: { card: oneOf(MODES), via: oneOf(['image', 'text']) },
  filming_mode_toggled: { enabled: oneOf([true, false]) },
  settings_changed: { setting: oneOf(['haptics', 'contrast']) },
};

/**
 * PostHog's own properties that may go out with an event. Everything else it
 * adds (device model, language, screen size, feature flags) is stripped.
 * `$process_person_profile: false` must survive so no person profile is made.
 */
const SYSTEM_KEYS = new Set([
  '$lib',
  '$lib_version',
  '$session_id',
  '$process_person_profile',
  '$app_version',
  '$app_build',
  '$os_name',
  '$os_version',
  '$device_type',
]);

export function targetBucket(mode: Mode, targetMs: number): TargetBucket {
  if (mode === 'daily') {
    return 'daily';
  }
  switch (targetMs) {
    case 10000:
      return '10';
    case 5000:
      return '5';
    case 15000:
      return '15';
    default:
      return 'custom';
  }
}

/** Bucketed from the error the player sees, so it always agrees with the grade. */
export function errorBucket(elapsedMs: number, targetMs: number): ErrorBucket {
  const off = Math.abs(displayErrorHundredths(elapsedMs, targetMs));
  if (off === 0) {
    return '0';
  }
  if (off <= 5) {
    return '<=50';
  }
  if (off <= 10) {
    return '<=100';
  }
  return off <= 25 ? '<=250' : '>250';
}

type OutgoingEvent = {
  event: string;
  properties?: { [key: string]: unknown };
  $set?: unknown;
  $set_once?: unknown;
};

/**
 * The last gate before anything leaves the phone (PostHog's before_send).
 * Drops any event not on the allowlist, and any property or value that isn't
 * allowed, including person properties. Runs on every event the SDK makes.
 */
export function sanitizeEvent<E extends OutgoingEvent>(event: E): E | null {
  if (!Object.hasOwn(ALLOWLIST, event.event)) {
    return null;
  }
  const allowed = ALLOWLIST[event.event as AnalyticsEvent];
  const properties: { [key: string]: unknown } = {};
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    const check = allowed[key];
    if (check ? check(value) : SYSTEM_KEYS.has(key)) {
      properties[key] = value;
    }
  }
  return { ...event, properties, $set: undefined, $set_once: undefined };
}
