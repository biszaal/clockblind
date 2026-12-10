import { useMemo } from 'react';
import type { TextStyle } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';

import { fonts } from './fonts';
import { filmingTypeScale, scaleTextStyle, useLayout } from './layout';

/** Type scale. Colour is applied where used, from the theme. */
export const type = {
  wordmark: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.6 },
  eyebrow: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontFamily: fonts.semibold, fontSize: 28, letterSpacing: -0.6 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.4 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  value: { fontFamily: fonts.mono, fontSize: 15, fontVariant: ['tabular-nums'] },
  /** Big result digits. Pair with allowFontScaling={false}. */
  display: { fontFamily: fonts.monoSemibold, fontSize: 96, letterSpacing: -4, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export type TypeScale = typeof type;

/** Tablet scale, and the filming boost when asked. System Dynamic Type still applies on top. */
export function useType(options?: { filmingBoost?: boolean }): TypeScale {
  const { typeScale } = useLayout();
  const filming = useSettings().settings.filmingMode;
  const scale = options?.filmingBoost ? filmingTypeScale(typeScale, filming) : typeScale;
  return useMemo(
    () => ({
      wordmark: scaleTextStyle(type.wordmark, scale),
      eyebrow: scaleTextStyle(type.eyebrow, scale),
      title: scaleTextStyle(type.title, scale),
      heading: scaleTextStyle(type.heading, scale),
      body: scaleTextStyle(type.body, scale),
      caption: scaleTextStyle(type.caption, scale),
      value: scaleTextStyle(type.value, scale),
      display: scaleTextStyle(type.display, scale),
    }),
    [scale],
  );
}
