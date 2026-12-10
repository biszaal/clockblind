/**
 * Player settings, stored on the device. There is no sound setting because the
 * MVP plays no sounds ("sound off by default" is simply how it ships).
 */
export type Settings = {
  haptics: boolean;
  highContrast: boolean;
  /** Hides extra controls and enlarges the clock and the result. No camera. */
  filmingMode: boolean;
};

export const DEFAULT_SETTINGS: Settings = { haptics: true, highContrast: false, filmingMode: false };

export const SETTINGS_KEY = 'clockblind:settings:v1';

export function parseSettings(raw: string | null): Settings {
  let data: unknown = null;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (typeof data !== 'object' || data === null) {
    return DEFAULT_SETTINGS;
  }
  const stored = data as Partial<Record<keyof Settings, unknown>>;
  return {
    haptics: typeof stored.haptics === 'boolean' ? stored.haptics : DEFAULT_SETTINGS.haptics,
    highContrast: typeof stored.highContrast === 'boolean' ? stored.highContrast : DEFAULT_SETTINGS.highContrast,
    filmingMode: typeof stored.filmingMode === 'boolean' ? stored.filmingMode : DEFAULT_SETTINGS.filmingMode,
  };
}
