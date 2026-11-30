import { useColorScheme } from 'react-native';

/**
 * Clockblind palette: green-tinted neutrals with one signal-green accent.
 * Source: the "Tokens" board on the Clockblind Design canvas.
 * Dark is the primary look; light follows the system setting.
 * A high-contrast palette joins these in Phase 4.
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

export function useTheme(): Palette {
  return useColorScheme() === 'light' ? light : dark;
}
