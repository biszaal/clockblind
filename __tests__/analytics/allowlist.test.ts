import {
  allowOutbound,
  errorBucket,
  finishedAnalytics,
  sanitizeEvent,
  targetBucket,
  type AnalyticsEvent,
} from '@/analytics';

describe('targetBucket', () => {
  it('maps the three presets and treats everything else as custom', () => {
    expect(targetBucket('solo', 5000)).toBe('5');
    expect(targetBucket('party', 10000)).toBe('10');
    expect(targetBucket('solo', 15000)).toBe('15');
    expect(targetBucket('solo', 7000)).toBe('custom');
  });

  it('reports daily even when the target is 10.00', () => {
    expect(targetBucket('daily', 10000)).toBe('daily');
  });
});

describe('errorBucket', () => {
  it('uses displayed hundredths, so 10,009 ms on a 10.00 target is dead on', () => {
    expect(finishedAnalytics(10009, 10000)).toEqual({ error_bucket: '0', direction: 'exact' });
    expect(errorBucket(0)).toBe('0');
  });

  it('follows the grade bands in either direction', () => {
    expect(errorBucket(-1)).toBe('<=50');
    expect(errorBucket(5)).toBe('<=50');
    expect(errorBucket(6)).toBe('<=100');
    expect(errorBucket(10)).toBe('<=100');
    expect(errorBucket(-11)).toBe('<=250');
    expect(errorBucket(25)).toBe('<=250');
    expect(errorBucket(26)).toBe('>250');
  });

  it('labels 9,999 ms on a 10.00 target as one hundredth early', () => {
    expect(finishedAnalytics(9999, 10000)).toEqual({ error_bucket: '<=50', direction: 'early' });
  });
});

describe('sanitizeEvent', () => {
  it('rebuilds a round event without extra fields', () => {
    const event = {
      name: 'round_started',
      properties: { mode: 'solo', visibility: 'blind', target_bucket: '10', name: 'Mirela' },
    } as AnalyticsEvent;
    expect(sanitizeEvent(event)).toEqual({
      name: 'round_started',
      properties: { mode: 'solo', visibility: 'blind', target_bucket: '10' },
    });
  });

  it('drops a party count outside 2 to 6 and a non-boolean counted flag', () => {
    expect(sanitizeEvent({ name: 'party_finished', properties: { player_count: 7 } })).toBeNull();
    expect(sanitizeEvent({ name: 'party_finished', properties: { player_count: 2.5 } })).toBeNull();
    expect(
      sanitizeEvent({ name: 'daily_finished', properties: { counted: 'true' as unknown as boolean, error_bucket: '0' } }),
    ).toBeNull();
  });

  it('keeps a valid party finish and a settings change', () => {
    expect(sanitizeEvent({ name: 'party_finished', properties: { player_count: 6 } })).toEqual({
      name: 'party_finished',
      properties: { player_count: 6 },
    });
    expect(sanitizeEvent({ name: 'settings_changed', properties: { setting: 'contrast' } })).toEqual({
      name: 'settings_changed',
      properties: { setting: 'contrast' },
    });
  });
});

describe('allowOutbound', () => {
  it('drops events that are not on the allowlist', () => {
    expect(allowOutbound({ event: 'Application Opened', properties: { token: 'phc_test' } })).toBeNull();
    expect(allowOutbound({ event: '$screen', properties: { $screen_name: 'Home', token: 'phc_test' } })).toBeNull();
    expect(allowOutbound(null)).toBeNull();
  });

  it('keeps the project token and strips names and device identifiers', () => {
    const sent = allowOutbound({
      event: 'share_opened',
      distinct_id: 'anon',
      properties: {
        card: 'party',
        token: 'phc_test',
        name: 'Mirela',
        $lib: 'posthog-react-native',
        $device_name: 'iPhone',
        $idfa: 'ad-id',
      },
      $set: { name: 'Mirela' },
    });
    expect(sent).toEqual({
      event: 'share_opened',
      distinct_id: 'anon',
      properties: { card: 'party', token: 'phc_test', $lib: 'posthog-react-native' },
    });
  });

  it('drops an allowlisted event whose values are not allowlisted', () => {
    expect(allowOutbound({ event: 'settings_changed', properties: { setting: 'sound', token: 'phc_test' } })).toBeNull();
    expect(allowOutbound({ event: 'round_voided', properties: { mode: 'solo', token: 'phc_test' } })).toBeNull();
  });
});
