import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { track } from '@/analytics';

import { DEFAULT_SETTINGS, SETTINGS_KEY, parseSettings, type Settings } from './settings';

type SettingsContextValue = {
  settings: Settings;
  /** False until stored settings have been read, so the first frame uses the right theme. */
  loaded: boolean;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
};

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  loaded: true,
  setSetting: () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => setSettings(parseSettings(raw)))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    if (key === 'filmingMode') {
      track('filming_mode_toggled', { enabled: value === true });
    } else {
      track('settings_changed', { setting: key === 'highContrast' ? 'contrast' : 'haptics' });
    }
    setSettings((current) => {
      const next = { ...current, [key]: value };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  return <SettingsContext value={{ settings, loaded, setSetting }}>{children}</SettingsContext>;
}

export function useSettings(): SettingsContextValue {
  return use(SettingsContext);
}
