import { DEFAULT_SETTINGS, parseSettings } from '@/settings/settings';

describe('parseSettings', () => {
  it('defaults to haptics on, high contrast off', () => {
    expect(DEFAULT_SETTINGS).toEqual({ haptics: true, highContrast: false });
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('garbage')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid stored values and ignores wrong types', () => {
    expect(parseSettings(JSON.stringify({ haptics: false, highContrast: true }))).toEqual({
      haptics: false,
      highContrast: true,
    });
    expect(parseSettings(JSON.stringify({ haptics: 'no', highContrast: 1 }))).toEqual(DEFAULT_SETTINGS);
  });
});
