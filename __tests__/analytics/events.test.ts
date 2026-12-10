import { errorBucket, sanitizeEvent, targetBucket } from '@/analytics/events';

describe('targetBucket', () => {
  it('names the three presets and folds everything else into custom', () => {
    expect(targetBucket('solo', 10000)).toBe('10');
    expect(targetBucket('party', 5000)).toBe('5');
    expect(targetBucket('solo', 15000)).toBe('15');
    expect(targetBucket('solo', 7340)).toBe('custom');
    expect(targetBucket('party', 10010)).toBe('custom');
  });

  it('always says daily for the daily, whatever the target', () => {
    expect(targetBucket('daily', 10000)).toBe('daily');
    expect(targetBucket('daily', 5930)).toBe('daily');
  });
});

describe('errorBucket', () => {
  // Uses the error the player sees (truncated hundredths), so it agrees with the grade.
  it('matches the grade bands', () => {
    expect(errorBucket(10009, 10000)).toBe('0'); // shows 10.00: dead on
    expect(errorBucket(10050, 10000)).toBe('<=50');
    expect(errorBucket(9950, 10000)).toBe('<=50');
    expect(errorBucket(10060, 10000)).toBe('<=100');
    expect(errorBucket(10109, 10000)).toBe('<=100');
    expect(errorBucket(9750, 10000)).toBe('<=250');
    expect(errorBucket(10260, 10000)).toBe('>250');
    expect(errorBucket(3040, 5000)).toBe('>250');
  });
});

const system = {
  $lib: 'posthog-react-native',
  $lib_version: '4.87.0',
  $session_id: 'abc',
  $process_person_profile: false,
  $os_name: 'Android',
};

describe('sanitizeEvent', () => {
  it('keeps an allowlisted event with its own properties and the safe system ones', () => {
    const out = sanitizeEvent({
      event: 'round_finished',
      properties: { ...system, mode: 'solo', visibility: 'blind', error_bucket: '<=50', direction: 'late' },
    });
    expect(out?.properties).toEqual({
      ...system,
      mode: 'solo',
      visibility: 'blind',
      error_bucket: '<=50',
      direction: 'late',
    });
  });

  it('drops events that are not on the allowlist', () => {
    expect(sanitizeEvent({ event: 'Application Opened', properties: system })).toBeNull();
    expect(sanitizeEvent({ event: '$exception', properties: system })).toBeNull();
    expect(sanitizeEvent({ event: '$screen', properties: { $screen_name: 'party/play' } })).toBeNull();
    expect(sanitizeEvent({ event: '$identify', properties: system })).toBeNull();
  });

  it('strips names, free text, exact times and unknown system properties', () => {
    const out = sanitizeEvent({
      event: 'party_finished',
      properties: {
        ...system,
        player_count: 3,
        players: ['Asha', 'Bikram'],
        name: 'Asha',
        elapsed_ms: 4039,
        $device_name: 'Asha’s phone',
        $app_language: 'ne-NP',
      },
      $set: { name: 'Asha' },
      $set_once: { first: 'x' },
    });
    expect(out?.properties).toEqual({ ...system, player_count: 3 });
    expect(out?.$set).toBeUndefined();
    expect(out?.$set_once).toBeUndefined();
  });

  it('drops a property whose value is not one of the allowed values', () => {
    const out = sanitizeEvent({
      event: 'round_voided',
      properties: { mode: 'solo', reason: 'Asha left the app' },
    });
    expect(out?.properties).toEqual({ mode: 'solo' });
  });

  it('keeps a result share and a filming toggle, and drops free text on them', () => {
    expect(
      sanitizeEvent({ event: 'result_shared', properties: { card: 'solo', via: 'image', message: '10.04' } })?.properties,
    ).toEqual({ card: 'solo', via: 'image' });
    expect(sanitizeEvent({ event: 'result_shared', properties: { card: 'daily', via: 'postcard' } })?.properties).toEqual({
      card: 'daily',
    });
    expect(sanitizeEvent({ event: 'filming_mode_toggled', properties: { enabled: true } })?.properties).toEqual({
      enabled: true,
    });
    expect(sanitizeEvent({ event: 'filming_mode_toggled', properties: { enabled: 'yes' } })?.properties).toEqual({});
    expect(sanitizeEvent({ event: 'settings_changed', properties: { setting: 'filming' } })?.properties).toEqual({});
  });

  it('accepts only small whole-number player counts', () => {
    expect(sanitizeEvent({ event: 'party_finished', properties: { player_count: 6 } })?.properties).toEqual({
      player_count: 6,
    });
    expect(sanitizeEvent({ event: 'party_finished', properties: { player_count: 'Asha' } })?.properties).toEqual({});
    expect(sanitizeEvent({ event: 'party_finished', properties: { player_count: 4.5 } })?.properties).toEqual({});
  });
});
