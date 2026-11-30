import { PostHog } from 'posthog-react-native';

import { sanitizeEvent, type AnalyticsEvent } from './allowlist';
import { buildPostHogOptions } from './options';

export type AnalyticsConfig = { apiKey: string; host: string };

/**
 * Reads the public project token and host. Both are required. With either one
 * missing, analytics is a stub and nothing is sent. The host is never guessed:
 * US and EU are different projects. The key is not logged.
 */
export function analyticsConfig(source?: { apiKey?: string; host?: string }): AnalyticsConfig | null {
  const apiKey = (source?.apiKey ?? process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? '').trim();
  const host = (source?.host ?? process.env.EXPO_PUBLIC_POSTHOG_HOST ?? '').trim();
  if (!apiKey || !isHttpsHost(host)) {
    return null;
  }
  return { apiKey, host };
}

type Capture = (name: string, properties?: Record<string, string | number | boolean>) => void;

let capture: Capture | null = null;
let started = false;
const queue: AnalyticsEvent[] = [];

/** Starts PostHog, or leaves the stub in place when there is no key. Safe to call once. */
export function startAnalytics(source?: { apiKey?: string; host?: string }): void {
  if (started) {
    return;
  }
  started = true;
  const config = analyticsConfig(source);
  if (!config) {
    queue.length = 0;
    return;
  }
  try {
    const client = new PostHog(config.apiKey, buildPostHogOptions(config.host));
    capture = (name, properties) => {
      if (properties) {
        client.capture(name, properties);
      } else {
        client.capture(name);
      }
    };
  } catch {
    capture = null;
  }
  const pending = queue.splice(0);
  for (const event of pending) {
    send(event);
  }
}

/** Records an allowlisted event. No-ops until start, and forever when analytics is stubbed. */
export function track(event: AnalyticsEvent): void {
  if (!started) {
    queue.push(event);
    return;
  }
  send(event);
}

function send(event: AnalyticsEvent): void {
  if (!capture) {
    return;
  }
  const clean = sanitizeEvent(event);
  if (!clean) {
    return;
  }
  try {
    capture(clean.name, clean.properties);
  } catch {
    // A failed analytics call must not affect the round.
  }
}

function isHttpsHost(host: string): boolean {
  try {
    const url = new URL(host);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}
