import Constants from 'expo-constants';
import PostHog from 'posthog-react-native';

import { sanitizeEvent, type AnalyticsEvent, type AnalyticsEvents } from './events';

export { errorBucket, targetBucket, type Mode } from './events';

/**
 * PostHog, set up for anonymous counts only. Replay, autocapture, lifecycle
 * events, error capture, surveys, feature flags, person profiles and GeoIP are
 * all off, and `sanitizeEvent` drops anything not on the allowlist before it is
 * sent. Keys come from env vars (EXPO_PUBLIC_POSTHOG_API_KEY and _HOST, see
 * .env.example). Unless both are set, nothing is created and track() does
 * nothing. The host is never guessed: US and EU are different projects.
 */
let client: PostHog | null = null;

function getClient(): PostHog | null {
  if (client) {
    return client;
  }
  const apiKey = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
  const host = process.env.EXPO_PUBLIC_POSTHOG_HOST;
  if (!apiKey || !host) {
    return null;
  }
  client = new PostHog(apiKey, {
    host,
    enableSessionReplay: false,
    captureAppLifecycleEvents: false,
    errorTracking: { autocapture: false },
    personProfiles: 'never',
    setDefaultPersonProperties: false,
    preloadFeatureFlags: false,
    disableRemoteFeatureFlags: true,
    sendFeatureFlagEvent: false,
    disableSurveys: true,
    disableGeoip: true,
    capturePushNotificationSubscriptions: false,
    // Only coarse app and OS details; no device model, manufacturer or language.
    customAppProperties: (defaults) => ({
      $app_version: defaults.$app_version ?? Constants.expoConfig?.version ?? null,
      $app_build: defaults.$app_build ?? null,
      $os_name: defaults.$os_name ?? null,
      $os_version: defaults.$os_version ?? null,
      $device_type: defaults.$device_type ?? null,
    }),
    before_send: sanitizeEvent,
  });
  return client;
}

/** Sends one allowlisted event. Never throws: analytics must not break a round. */
export function track<E extends AnalyticsEvent>(
  event: E,
  ...[properties]: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  try {
    getClient()?.capture(event, properties);
  } catch {
    // ignore
  }
}
