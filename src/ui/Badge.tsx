import { StyleSheet, Text, View } from 'react-native';

import { fonts } from './fonts';
import { useTheme } from './theme';

/** Outlined mono label, e.g. the visibility badge (BLIND). */
export function Badge({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { borderColor: theme.lineStrong }]}>
      <Text style={[styles.label, { color: theme.text }]}>{label.toUpperCase()}</Text>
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
  label: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.5 },
});
