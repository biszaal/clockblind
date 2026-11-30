import { StyleSheet, Text, View } from 'react-native';

import { formatHundredths } from '@/timing';

import { fonts } from './fonts';
import { useTheme } from './theme';

const RANGE_HUNDREDTHS = 25;

/** Where the stop landed on a ±0.25 s scale around the target. Clamped at the ends. */
export function MissMeter({ errorHundredths }: { errorHundredths: number }) {
  const theme = useTheme();
  const clamped = Math.max(-RANGE_HUNDREDTHS, Math.min(RANGE_HUNDREDTHS, errorHundredths));
  const left = `${50 + (clamped / RANGE_HUNDREDTHS) * 50}%` as const;
  const amount = formatHundredths(Math.abs(errorHundredths) * 10);
  const label =
    errorHundredths === 0 ? 'Miss meter: on the target' : `Miss meter: ${amount} s ${errorHundredths < 0 ? 'early' : 'late'}`;

  return (
    <View accessibilityLabel={label} accessible style={styles.wrap}>
      <View style={styles.track}>
        <View style={[styles.line, { backgroundColor: theme.line }]} />
        <View style={[styles.tick, styles.end, { left: 0, backgroundColor: theme.lineStrong }]} />
        <View style={[styles.tick, { left: '25%', backgroundColor: theme.raised }]} />
        <View style={[styles.tick, styles.centre, { left: '50%', backgroundColor: theme.text }]} />
        <View style={[styles.tick, { left: '75%', backgroundColor: theme.raised }]} />
        <View style={[styles.tick, styles.end, { right: 0, backgroundColor: theme.lineStrong }]} />
        <View style={[styles.marker, { left, backgroundColor: theme.accent }]} />
      </View>
      <View style={styles.labels}>
        <Text style={[styles.scale, { color: theme.muted }]}>−0.25 early</Text>
        <Text style={[styles.scale, { color: theme.muted }]}>target</Text>
        <Text style={[styles.scale, { color: theme.muted }]}>late +0.25</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  track: { height: 36, justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, height: 2 },
  tick: { position: 'absolute', width: 2, height: 12, marginLeft: -1 },
  end: { height: 16, marginLeft: 0 },
  centre: { height: 28 },
  marker: { position: 'absolute', width: 20, height: 20, borderRadius: 10, marginLeft: -10 },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  scale: { fontFamily: fonts.mono, fontSize: 11 },
});
