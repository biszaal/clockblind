import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { elapsedMs, formatHundredths, gapMs, handlerDelayMs, summarizeGaps } from '@/timing';
import { fonts } from '@/ui/fonts';
import { useTheme, type Palette } from '@/ui/theme';

import { RunningClock } from '@/ui/RunningClock';
import { useBusyJs } from './useBusyJs';
import { useRunningClock } from '@/ui/useRunningClock';

const MAX_RUNS = 20;

type Tap = { nativeTs: number; perf: number };

type SpikeRun = {
  n: number;
  start: Tap;
  stop: Tap;
  nativeElapsedMs: number;
  perfElapsedMs: number;
  gapMs: number;
  startDelayMs: number | null;
  stopDelayMs: number | null;
  busy: boolean;
};

const platformName = `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`;

/**
 * Phase 1 timing spike. Measures touch-timestamp elapsed against
 * performance.now() elapsed on a real phone. No game UI.
 */
export function SpikeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme);

  const clock = useRunningClock();
  const [running, setRunning] = useState(false);
  const [busyEnabled, setBusyEnabled] = useState(false);
  const [runs, setRuns] = useState<SpikeRun[]>([]);
  const startRef = useRef<Tap | null>(null);
  const runCount = useRef(0);

  useBusyJs(busyEnabled && running);

  const onPressIn = (event: GestureResponderEvent) => {
    // First line on purpose: as close to handler entry as JS allows.
    const perf = performance.now();
    const tap: Tap = { nativeTs: event.nativeEvent.timestamp, perf };

    const start = startRef.current;
    if (start === null) {
      startRef.current = tap;
      clock.start();
      setRunning(true);
      return;
    }

    startRef.current = null;
    const nativeElapsedMs = elapsedMs(start.nativeTs, tap.nativeTs);
    const perfElapsedMs = elapsedMs(start.perf, tap.perf);
    clock.stop(nativeElapsedMs);
    setRunning(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    runCount.current += 1;
    const run: SpikeRun = {
      n: runCount.current,
      start,
      stop: tap,
      nativeElapsedMs,
      perfElapsedMs,
      gapMs: gapMs(nativeElapsedMs, perfElapsedMs),
      startDelayMs: handlerDelayMs(start.perf, start.nativeTs),
      stopDelayMs: handlerDelayMs(tap.perf, tap.nativeTs),
      busy: busyEnabled,
    };
    setRuns((previous) => [run, ...previous].slice(0, MAX_RUNS));
  };

  const last = runs[0];
  const summary = summarizeGaps(runs.map((run) => run.gapMs));
  const clocksComparable = runs.every((run) => run.startDelayMs !== null && run.stopDelayMs !== null);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.headerRow}>
        <Text style={styles.wordmark}>Clockblind</Text>
        <Text style={styles.meta}>{platformName}</Text>
      </View>
      <Text style={styles.eyebrow}>Timing spike · Phase 1</Text>

      <View style={styles.displayBlock}>
        <RunningClock displayMs={clock.displayMs} />
        <Text style={styles.caption}>Display only. The result comes from touch timestamps.</Text>
      </View>

      <View style={styles.busyRow}>
        <View style={styles.busyText}>
          <Text style={styles.label}>Busy JS</Text>
          <Text style={styles.caption}>Blocks JS for 200 ms every 500 ms during a run</Text>
        </View>
        <Switch
          accessibilityLabel="Busy JS"
          onValueChange={setBusyEnabled}
          thumbColor={theme.text}
          trackColor={{ false: theme.raised, true: theme.accent }}
          value={busyEnabled}
        />
      </View>

      <View style={styles.buttonSlot}>
        <Pressable
          accessibilityLabel={running ? 'Stop the clock' : 'Start the clock'}
          accessibilityRole="button"
          onPressIn={onPressIn}
          style={({ pressed }) => [styles.mainButton, pressed && styles.mainButtonPressed]}>
          <Text style={styles.mainButtonLabel}>{running ? 'STOP' : 'START'}</Text>
        </Pressable>
      </View>

      <View style={styles.panel}>
        <Stat label="Native" styles={styles} value={last ? `${formatHundredths(last.nativeElapsedMs)} s · ${ms(last.nativeElapsedMs)}` : '–'} />
        <Stat label="Perf" styles={styles} value={last ? `${formatHundredths(last.perfElapsedMs)} s · ${ms(last.perfElapsedMs)}` : '–'} />
        <Stat label="Gap" styles={styles} value={last ? signedMs(last.gapMs) : '–'} />
        <Stat
          label="Handler delay"
          styles={styles}
          value={last ? `${delay(last.startDelayMs)} start · ${delay(last.stopDelayMs)} stop` : '–'}
        />
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.summary}>
          {summary
            ? `${platformName} · ${summary.count} runs · median |gap| ${summary.medianAbsMs.toFixed(1)} ms · worst ${summary.worstAbsMs.toFixed(1)} ms`
            : 'No runs yet. Aim for 10.00, 20 times.'}
        </Text>
        {runs.length > 0 && !running ? (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setRuns([])}>
            <Text style={styles.clear}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {!clocksComparable ? (
        <Text style={styles.warning}>
          Handler delay is outside 0–5 s, so touch timestamps and performance.now() do not share a time base on this
          phone. Compare elapsed times only.
        </Text>
      ) : null}

      <ScrollView contentContainerStyle={styles.logContent} style={styles.log}>
        {runs.map((run) => (
          <View key={run.n} style={styles.logRow}>
            <Text style={styles.logIndex}>#{run.n}</Text>
            <Text style={styles.logText}>
              {formatHundredths(run.nativeElapsedMs)} native · {formatHundredths(run.perfElapsedMs)} perf · gap{' '}
              {signedMs(run.gapMs)} · delay {delay(run.startDelayMs)}/{delay(run.stopDelayMs)}
              {run.busy ? ' · busy' : ''}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function ms(value: number) {
  return `${value.toFixed(1)} ms`;
}

function signedMs(value: number) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)} ms`;
}

function delay(value: number | null) {
  return value === null ? 'n/c' : `${value.toFixed(1)} ms`;
}

const makeStyles = (theme: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.ground, paddingHorizontal: 20 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    wordmark: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.6, color: theme.text },
    meta: { fontFamily: fonts.mono, fontSize: 12, color: theme.muted },
    eyebrow: {
      marginTop: 6,
      fontFamily: fonts.mono,
      fontSize: 12,
      letterSpacing: 1.4,
      textTransform: 'uppercase',
      color: theme.muted,
    },
    displayBlock: { marginTop: 16, gap: 2 },
    caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: theme.muted },
    busyRow: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      paddingVertical: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    busyText: { flex: 1, gap: 2 },
    label: { fontFamily: fonts.medium, fontSize: 16, color: theme.text },
    buttonSlot: { alignItems: 'center', marginTop: 18 },
    mainButton: {
      width: 168,
      height: 168,
      borderRadius: 84,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.accent,
    },
    mainButtonPressed: { transform: [{ scale: 0.97 }] },
    mainButtonLabel: { fontFamily: fonts.monoSemibold, fontSize: 26, letterSpacing: 2, color: theme.onAccent },
    panel: { marginTop: 18, gap: 4 },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    statLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted },
    statValue: { fontFamily: fonts.mono, fontSize: 14, fontVariant: ['tabular-nums'], color: theme.text },
    summaryRow: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    summary: { flex: 1, fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: theme.text },
    clear: { fontFamily: fonts.medium, fontSize: 14, color: theme.accentText },
    warning: { marginTop: 6, fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: theme.accentText },
    log: { flex: 1, marginTop: 10 },
    logContent: { paddingBottom: 12 },
    logRow: {
      flexDirection: 'row',
      gap: 8,
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    logIndex: { width: 28, fontFamily: fonts.mono, fontSize: 11, color: theme.muted },
    logText: { flex: 1, fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: theme.text },
  });
