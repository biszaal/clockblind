import type { TextStyle } from 'react-native';

import { fonts } from './fonts';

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
