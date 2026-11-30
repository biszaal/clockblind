import { scoreRound, type Direction, type Visibility } from '@/timing';

/**
 * Phase 5 allowlist. Anything else is dropped before it can leave the phone.
 * No names, no exact times, no free text.
 */

export type Mode = 'solo' | 'party' | 'daily';
export type TargetBucket = '10' | '5' | '15' | 'custom' | 'daily';
export type ErrorBucket = '0' | '<=50' | '<=100' | '<=250' | '>250';
export type ShareCardKind = 'solo' | 'party' | 'daily';
export type SettingName = 'haptics' | 'contrast';

export type AnalyticsEvent =
  | { name: 'app_opened' }
  | { name: 'round_started'; properties: { mode: Mode; visibility: Visibility; target_bucket: TargetBucket } }
  | {
      name: 'round_finished';
      properties: { mode: Mode; visibility: Visibility; error_bucket: ErrorBucket; direction: Direction };
    }
  | { name: 'round_voided'; properties: { mode: Mode; reason: 'background' | 'too_fast' | 'second_touch' } }
  | { name: 'party_finished'; properties: { player_count: number } }
  | { name: 'daily_finished'; properties: { counted: boolean; error_bucket: ErrorBucket } }
  | { name: 'share_opened'; properties: { card: ShareCardKind } }
  | { name: 'settings_changed'; properties: { setting: SettingName } };

const MODES: readonly Mode[] = ['solo', 'party', 'daily'];
const VISIBILITIES: readonly Visibility[] = ['visible', 'peek', 'blind'];
const TARGET_BUCKETS: readonly TargetBucket[] = ['10', '5', '15', 'custom', 'daily'];
const ERROR_BUCKETS: readonly ErrorBucket[] = ['0', '<=50', '<=100', '<=250', '>250'];
const DIRECTIONS: readonly Direction[] = ['early', 'late', 'exact'];
const VOID_REASONS = ['background', 'too_fast', 'second_touch'] as const;
const CARDS: readonly ShareCardKind[] = ['solo', 'party', 'daily'];
const SETTINGS: readonly SettingName[] = ['haptics', 'contrast'];

/** Preset targets map to their buckets. Daily always reports "daily", even at 10.00. */
export function targetBucket(mode: Mode, targetMs: number): TargetBucket {
  if (mode === 'daily') {
    return 'daily';
  }
  if (targetMs === 5000) {
    return '5';
  }
  if (targetMs === 10000) {
    return '10';
  }
  return targetMs === 15000 ? '15' : 'custom';
}

/**
 * Allowlisted error band from the *displayed* hundredths (10 ms each).
 * 0 is dead on. 5 hundredths is 0.05 s, which is the "<=50" band.
 */
export function errorBucket(errorHundredths: number): ErrorBucket {
  const off = Math.abs(errorHundredths);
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

/** Direction and error band a finished round is allowed to report. Uses the displayed time. */
export function finishedAnalytics(elapsedMs: number, targetMs: number): { error_bucket: ErrorBucket; direction: Direction } {
  const score = scoreRound(elapsedMs, targetMs);
  return { error_bucket: errorBucket(score.errorHundredths), direction: score.direction };
}

type PropertyValue = string | number | boolean;

/** Rebuilds an event from the allowlist so extra fields (names, exact times) cannot ride along. */
export function sanitizeEvent(event: AnalyticsEvent): { name: string; properties?: Record<string, PropertyValue> } | null {
  switch (event.name) {
    case 'app_opened':
      return { name: event.name };
    case 'round_started':
      return pick(event.name, event.properties, {
        mode: (value) => isOneOf(value, MODES),
        visibility: (value) => isOneOf(value, VISIBILITIES),
        target_bucket: (value) => isOneOf(value, TARGET_BUCKETS),
      });
    case 'round_finished':
      return pick(event.name, event.properties, {
        mode: (value) => isOneOf(value, MODES),
        visibility: (value) => isOneOf(value, VISIBILITIES),
        error_bucket: (value) => isOneOf(value, ERROR_BUCKETS),
        direction: (value) => isOneOf(value, DIRECTIONS),
      });
    case 'round_voided':
      return pick(event.name, event.properties, {
        mode: (value) => isOneOf(value, MODES),
        reason: (value) => isOneOf(value, VOID_REASONS),
      });
    case 'party_finished':
      return pick(event.name, event.properties, {
        player_count: (value) => typeof value === 'number' && Number.isInteger(value) && value >= 2 && value <= 6,
      });
    case 'daily_finished':
      return pick(event.name, event.properties, {
        counted: (value) => typeof value === 'boolean',
        error_bucket: (value) => isOneOf(value, ERROR_BUCKETS),
      });
    case 'share_opened':
      return pick(event.name, event.properties, {
        card: (value) => isOneOf(value, CARDS),
      });
    case 'settings_changed':
      return pick(event.name, event.properties, {
        setting: (value) => isOneOf(value, SETTINGS),
      });
  }
}

/**
 * Last gate before the network. Drops events that are not on the allowlist,
 * strips unexpected properties (including device-name style identifiers), and
 * keeps PostHog's own `$` properties plus `token`, which ingest requires.
 */
export function allowOutbound<T extends { event?: string; properties?: Record<string, unknown> }>(event: T | null | undefined): T | null {
  if (!event || typeof event.event !== 'string' || !ALLOWED_EVENTS.has(event.event)) {
    return null;
  }
  const allowedKeys = EVENT_KEYS[event.event];
  const incoming = event.properties ?? {};
  const properties: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (!(key in incoming) || !isAllowedValue(event.event, key, incoming[key])) {
      return null;
    }
    properties[key] = incoming[key];
  }
  for (const [key, value] of Object.entries(incoming)) {
    if (allowedKeys.includes(key)) {
      continue;
    }
    if (key === 'token' || (key.startsWith('$') && !STRIPPED_IDENTIFIERS.has(key))) {
      properties[key] = value;
    }
  }
  const { properties: _dropped, $set: _set, $set_once: _setOnce, ...rest } = event as T & {
    $set?: unknown;
    $set_once?: unknown;
  };
  return { ...rest, properties } as T;
}

const ALLOWED_EVENTS = new Set([
  'app_opened',
  'round_started',
  'round_finished',
  'round_voided',
  'party_finished',
  'daily_finished',
  'share_opened',
  'settings_changed',
]);

const EVENT_KEYS: Record<string, readonly string[]> = {
  app_opened: [],
  round_started: ['mode', 'visibility', 'target_bucket'],
  round_finished: ['mode', 'visibility', 'error_bucket', 'direction'],
  round_voided: ['mode', 'reason'],
  party_finished: ['player_count'],
  daily_finished: ['counted', 'error_bucket'],
  share_opened: ['card'],
  settings_changed: ['setting'],
};

/** Model and advertising identifiers. PostHog's anonymous id is not one of these. */
const STRIPPED_IDENTIFIERS = new Set([
  '$device_name',
  '$device_id',
  '$idfa',
  '$idfv',
  '$android_id',
  '$advertising_id',
]);

function isAllowedValue(event: string, key: string, value: unknown): boolean {
  const checks: Record<string, (value: unknown) => boolean> = {
    mode: (item) => isOneOf(item, MODES),
    visibility: (item) => isOneOf(item, VISIBILITIES),
    target_bucket: (item) => isOneOf(item, TARGET_BUCKETS),
    error_bucket: (item) => isOneOf(item, ERROR_BUCKETS),
    direction: (item) => isOneOf(item, DIRECTIONS),
    reason: (item) => isOneOf(item, VOID_REASONS),
    card: (item) => isOneOf(item, CARDS),
    setting: (item) => isOneOf(item, SETTINGS),
    counted: (item) => typeof item === 'boolean',
    player_count: (item) => typeof item === 'number' && Number.isInteger(item) && item >= 2 && item <= 6,
  };
  const check = checks[key];
  return check !== undefined && check(value) && EVENT_KEYS[event]?.includes(key) === true;
}

function pick(
  name: string,
  properties: object,
  checks: Record<string, (value: unknown) => boolean>,
): { name: string; properties: Record<string, PropertyValue> } | null {
  const source = properties as Record<string, unknown>;
  const next: Record<string, PropertyValue> = {};
  for (const [key, check] of Object.entries(checks)) {
    const value = source[key];
    if (!check(value)) {
      return null;
    }
    next[key] = value as PropertyValue;
  }
  return { name, properties: next };
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}
