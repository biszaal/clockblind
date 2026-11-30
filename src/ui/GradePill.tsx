import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import type { Grade } from '@/timing';

import { fonts } from './fonts';
import { GRADE_DETAIL, GRADE_LABEL } from './labels';
import { useTheme, type Palette } from './theme';

/** Grades step down by lightness, not hue: accent, bone, raised, outline, dashed. */
function look(theme: Palette, grade: Grade): { box: ViewStyle; color: string } {
  switch (grade) {
    case 'dead-on':
      return { box: { backgroundColor: theme.accent }, color: theme.onAccent };
    case 'excellent':
      return { box: { backgroundColor: theme.text }, color: theme.ground };
    case 'good':
      return { box: { backgroundColor: theme.raised }, color: theme.text };
    case 'close':
      return { box: { borderWidth: 1, borderColor: theme.lineStrong }, color: theme.text };
    case 'off':
      return { box: { borderWidth: 1, borderStyle: 'dashed', borderColor: theme.lineStrong }, color: theme.muted };
  }
}

export function GradePill({ grade }: { grade: Grade }) {
  const theme = useTheme();
  const { box, color } = look(theme, grade);
  return (
    <View
      accessibilityLabel={`Grade: ${GRADE_LABEL[grade]}, ${GRADE_DETAIL[grade]}`}
      accessible
      style={[styles.pill, box]}>
      <Text style={[styles.label, { color }]}>{GRADE_LABEL[grade]}</Text>
      <Text style={[styles.detail, { color }]}>{GRADE_DETAIL[grade]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: { fontFamily: fonts.semibold, fontSize: 18 },
  detail: { fontFamily: fonts.mono, fontSize: 13 },
});
