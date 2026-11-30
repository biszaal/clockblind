import { StyleSheet, View } from 'react-native';

import { useTheme } from './theme';

/** The clock face with the digits covered: what Blind (and Peek after 3 s) shows. */
export function HiddenDigits() {
  const theme = useTheme();
  return (
    <View accessibilityLabel="Clock hidden" accessible style={styles.row}>
      <View style={[styles.block, { backgroundColor: theme.raised }]} />
      <View style={[styles.dot, { backgroundColor: theme.lineStrong }]} />
      <View style={[styles.block, { backgroundColor: theme.raised }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingBottom: 12 },
  block: { width: 100, height: 66, borderRadius: 6 },
  dot: { width: 12, height: 12, borderRadius: 3 },
});
