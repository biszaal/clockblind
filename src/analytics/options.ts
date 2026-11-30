import { allowOutbound } from './allowlist';

/**
 * PostHog setup for the free plan. Session replay and autocapture stay off.
 * Lifecycle events, touch capture and screen capture are autocapture, so they
 * are disabled here. We never construct the provider, which is what turns
 * touch and screen capture on.
 *
 * Feature flags, surveys and GeoIP are off too: they are not part of the
 * allowlist. `personProfiles: 'never'` means we do not call identify and we
 * do not build a person profile.
 */
export function buildPostHogOptions(host: string) {
  return {
    host,
    enableSessionReplay: false,
    captureAppLifecycleEvents: false,
    capturePushNotificationOpened: false,
    capturePushNotificationSubscriptions: false,
    disableGeoip: true,
    personProfiles: 'never' as const,
    preloadFeatureFlags: false,
    disableRemoteFeatureFlags: true,
    sendFeatureFlagEvent: false,
    setDefaultPersonProperties: false,
    before_send: allowOutbound,
  };
}
