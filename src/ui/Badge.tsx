import { StyleSheet, Text, View } from 'react-native';

import { fonts } from './fonts';
import { scaleFont, useLayout } from './layout';
import { useTheme } from './theme';

/** Outlined mono label, e.g. the visibility badge (BLIND). */
export function Badge({ label }: { label: string }) {
  const theme = useTheme();
  const { typeScale, minTouch } = useLayout();
  return (
    <View style={[styles.badge, { borderColor: theme.lineStrong, minHeight: Math.max(26, Math.round(minTouch * 0.6)) }]}>
      <Text style={[styles.label, { color: theme.text, fontSize: scaleFont(11, typeScale) }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minHeight: 26,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.mono, letterSpacing: 1.5 },
});
