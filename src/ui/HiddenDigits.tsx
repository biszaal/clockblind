import { StyleSheet, View } from 'react-native';

import { useTheme } from './theme';

type Props = { height?: number };

/** The clock face with the digits covered: what Blind (and Peek after 3 s) shows. */
export function HiddenDigits({ height = 96 }: Props) {
  const theme = useTheme();
  const blockH = Math.round(height * 0.69);
  const blockW = Math.round(height * 1.04);
  const dot = Math.max(8, Math.round(height * 0.125));
  return (
    <View accessibilityLabel="Clock hidden" accessible style={[styles.row, { height, gap: Math.round(height * 0.1) }]}>
      <View style={[styles.block, { width: blockW, height: blockH, backgroundColor: theme.raised }]} />
      <View style={{ width: dot, height: dot, borderRadius: 3, backgroundColor: theme.lineStrong }} />
      <View style={[styles.block, { width: blockW, height: blockH, backgroundColor: theme.raised }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', paddingBottom: 12 },
  block: { borderRadius: 6 },
});
