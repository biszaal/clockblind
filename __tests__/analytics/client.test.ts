import { buildPostHogOptions } from '@/analytics/options';

describe('buildPostHogOptions', () => {
  it('turns replay, autocapture and location lookup off', () => {
    const options = buildPostHogOptions('https://eu.i.posthog.com');
    expect(options).toMatchObject({
      host: 'https://eu.i.posthog.com',
      enableSessionReplay: false,
      captureAppLifecycleEvents: false,
      capturePushNotificationOpened: false,
      capturePushNotificationSubscriptions: false,
      disableGeoip: true,
      personProfiles: 'never',
      preloadFeatureFlags: false,
      disableRemoteFeatureFlags: true,
      sendFeatureFlagEvent: false,
      setDefaultPersonProperties: false,
    });
    expect(options.before_send({ event: '$autocapture', properties: { token: 'phc_test' } })).toBeNull();
  });
});

describe('startAnalytics', () => {
  beforeEach(() => {
    const { PostHog } = jest.requireMock('posthog-react-native') as { PostHog: jest.Mock };
    PostHog.mockClear();
  });

  it('stubs itself when the key or the host is missing', () => {
    jest.isolateModules(() => {
      const { PostHog } = jest.requireMock('posthog-react-native') as { PostHog: jest.Mock };
      const { analyticsConfig, startAnalytics, track } = require('@/analytics/client') as typeof import('@/analytics/client');
      expect(analyticsConfig({ apiKey: 'phc_test' })).toBeNull();
      expect(analyticsConfig({ host: 'https://eu.i.posthog.com' })).toBeNull();
      expect(analyticsConfig({ apiKey: 'phc_test', host: 'http://eu.i.posthog.com' })).toBeNull();
      track({ name: 'app_opened' });
      startAnalytics();
      expect(PostHog).not.toHaveBeenCalled();
    });
  });

  it('sends a queued allowlisted event once, and never a second app open from a repeat start', () => {
    jest.isolateModules(() => {
      const { PostHog } = jest.requireMock('posthog-react-native') as { PostHog: jest.Mock };
      const { startAnalytics, track } = require('@/analytics/client') as typeof import('@/analytics/client');
      track({ name: 'app_opened' });
      startAnalytics({ apiKey: 'phc_test', host: 'https://eu.i.posthog.com' });
      startAnalytics({ apiKey: 'phc_other', host: 'https://us.i.posthog.com' });
      expect(PostHog).toHaveBeenCalledTimes(1);
      expect(PostHog).toHaveBeenCalledWith('phc_test', expect.objectContaining({ enableSessionReplay: false }));
      const instance = PostHog.mock.results.at(-1)?.value as { capture: jest.Mock };
      expect(instance.capture).toHaveBeenCalledTimes(1);
      expect(instance.capture).toHaveBeenCalledWith('app_opened');
    });
  });

  it('does not put the API key into the captured properties', () => {
    jest.isolateModules(() => {
      const { PostHog } = jest.requireMock('posthog-react-native') as { PostHog: jest.Mock };
      const { startAnalytics, track } = require('@/analytics/client') as typeof import('@/analytics/client');
      startAnalytics({ apiKey: 'phc_secret', host: 'https://eu.i.posthog.com' });
      track({
        name: 'round_voided',
        properties: { mode: 'solo', reason: 'too_fast' },
      });
      const instance = PostHog.mock.results.at(-1)?.value as { capture: jest.Mock };
      expect(JSON.stringify(instance.capture.mock.calls)).not.toContain('phc_secret');
      expect(instance.capture).toHaveBeenCalledWith('round_voided', { mode: 'solo', reason: 'too_fast' });
    });
  });
});
