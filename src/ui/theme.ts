import { useColorScheme } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';

/**
 * Clockblind palette: green-tinted neutrals with one signal-green accent.
 * Source: the "Tokens" board on the Clockblind Design canvas.
 * Dark is the primary look; light follows the system setting.
 * High contrast (Settings) swaps in stronger palettes with brighter text and lines.
 */
export type Palette = {
  /** Screen background. */
  ground: string;
  /** Raised controls, hidden-digit blocks. */
  surface: string;
  /** Second level of raise; the "Good" grade fill. */
  raised: string;
  /** Hairline dividers. */
  line: string;
  /** Outlines on badges and secondary buttons. */
  lineStrong: string;
  text: string;
  muted: string;
  /** The one accent: the main button and "Dead on". */
  accent: string;
  /** Text and icons on an accent fill. */
  onAccent: string;
  /** Accent used as text on the ground (darker on light for contrast). */
  accentText: string;
};

export const dark: Palette = {
  ground: '#0F1512',
  surface: '#17201B',
  raised: '#26362E',
  line: '#26332D',
  lineStrong: '#3A4A42',
  text: '#EAF2ED',
  muted: '#93A69C',
  accent: '#4CB782',
  onAccent: '#0F1512',
  accentText: '#4CB782',
};

export const light: Palette = {
  ground: '#EEF4F0',
  surface: '#E2EBE5',
  raised: '#D3DFD8',
  line: '#D3DFD8',
  lineStrong: '#B5C6BC',
  text: '#0F1512',
  muted: '#55665D',
  accent: '#4CB782',
  onAccent: '#0F1512',
  accentText: '#1F7A4D',
};

export const highContrastDark: Palette = {
  ground: '#050706',
  surface: '#1B2620',
  raised: '#34473D',
  line: '#5C7066',
  lineStrong: '#A9BDB2',
  text: '#FFFFFF',
  muted: '#D3E0D8',
  accent: '#5FD69A',
  onAccent: '#050706',
  accentText: '#6FE0A6',
};

export const highContrastLight: Palette = {
  ground: '#FFFFFF',
  surface: '#E4ECE7',
  raised: '#C9D8CF',
  line: '#7D9187',
  lineStrong: '#3F5248',
  text: '#050706',
  muted: '#26332D',
  accent: '#1F7A4D',
  onAccent: '#FFFFFF',
  accentText: '#155C39',
};

export function useTheme(): Palette {
  const isLight = useColorScheme() === 'light';
  const { settings } = useSettings();
  if (settings.highContrast) {
    return isLight ? highContrastLight : highContrastDark;
  }
  return isLight ? light : dark;
}
