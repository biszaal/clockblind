import * as Haptics from 'expo-haptics';

import { useSettings } from '@/settings/SettingsProvider';

/** Haptics that respect the Settings toggle. Fired after timestamps are captured, never before. */
export function useHaptics() {
  const { settings } = useSettings();
  const enabled = settings.haptics;
  return {
    tick: () => {
      if (enabled) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    },
    warn: () => {
      if (enabled) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      }
    },
  };
}
