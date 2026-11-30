import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, type AppStateStatus, type GestureResponderEvent } from 'react-native';

import { errorBucket, targetBucket, track, type Mode } from '@/analytics';
import {
  PEEK_SHOWN_MS,
  formatHundredths,
  initialRound,
  roundReducer,
  scoreRound,
  type RoundEvent,
  type RoundState,
  type Visibility,
  type VoidReason,
} from '@/timing';

import { Badge } from './Badge';
import { useHaptics } from './haptics';
import { HiddenDigits } from './HiddenDigits';
import { CloseIcon } from './icons';
import { IconButton } from './IconButton';
import { VISIBILITY_LABEL, VOID_DETAIL } from './labels';
import { MainButton } from './MainButton';
import { RunningClock } from './RunningClock';
import { Screen } from './Screen';
import { useTheme, type Palette } from './theme';
import { type } from './type';
import { useRunningClock } from './useRunningClock';

type Props = {
  /** For analytics only: which mode this round belongs to. */
  mode: Mode;
  targetMs: number;
  visibility: Visibility;
  /** Small label before the target, e.g. "Solo", "Daily #12", "Mirela". */
  label: string;
  onStopped: (elapsedMs: number) => void;
  onVoided?: (reason: VoidReason) => void;
  onQuit: () => void;
  /** Party: never leave the real result on screen, not even for a frame. */
  hideResult?: boolean;
  /** Extra line under the void message, e.g. "This is your one retry." */
  voidNote?: string;
};

/**
 * One timed round, shared by solo, daily and party. Hard rules live here:
 * start and stop on finger down, elapsed from touch timestamps only, and a void
 * for under 300 ms, leaving the foreground, or a second finger.
 */
export function RoundStage({ mode, targetMs, visibility, label, onStopped, onVoided, onQuit, hideResult = false, voidNote }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const clock = useRunningClock();
  const haptics = useHaptics();
  const [state, setState] = useState<RoundState>(initialRound);
  // The reducer runs synchronously in the touch handler, so a second event in
  // the same frame sees the new state.
  const current = useRef<RoundState>(initialRound);

  const send = (event: RoundEvent) => {
    const previous = current.current;
    const next = roundReducer(previous, event);
    if (next === previous) {
      return;
    }
    current.current = next;
    setState(next);
    if (next.status === 'running') {
      clock.start();
      track('round_started', { mode, visibility, target_bucket: targetBucket(mode, targetMs) });
    } else if (next.status === 'voided') {
      clock.reset();
      haptics.warn();
      track('round_voided', { mode, reason: next.reason });
      onVoided?.(next.reason);
    } else if (next.status === 'stopped') {
      if (__DEV__ && previous.status === 'running' && event.type === 'press') {
        // Raw touch elapsed vs stored whole ms vs what the screen shows.
        console.log(
          `[round] raw ${(event.ts - previous.startTs).toFixed(3)} ms -> stored ${next.elapsedMs} ms -> shows ${formatHundredths(next.elapsedMs)}`,
        );
      }
      if (hideResult) {
        clock.reset();
      } else {
        clock.stop(next.elapsedMs);
      }
      haptics.tick();
      track('round_finished', {
        mode,
        visibility,
        error_bucket: errorBucket(next.elapsedMs, targetMs),
        direction: scoreRound(next.elapsedMs, targetMs).direction,
      });
      onStopped(next.elapsedMs);
    }
  };

  // Leaving the foreground mid-run (home, app switcher, control centre, a call) voids the round.
  const onAppStateChange = useEffectEvent((status: AppStateStatus) => {
    if (status !== 'active') {
      send({ type: 'background' });
    }
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => onAppStateChange(status));
    return () => subscription.remove();
  }, []);

  /** Start and stop on finger down, from the touch's own timestamp. */
  const onPressIn = (event: GestureResponderEvent) => {
    const { timestamp, touches } = event.nativeEvent;
    if (touches.length > 1) {
      send({ type: 'second_touch' });
      return;
    }
    send({ type: 'press', ts: timestamp });
  };

  /** Any moment with two fingers on the screen during a run voids it. */
  const onScreenTouchStart = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length > 1) {
      send({ type: 'second_touch' });
    }
  };

  const target = formatHundredths(targetMs);

  return (
    <Screen onTouchStart={onScreenTouchStart}>
      <View style={styles.header}>
        <View style={styles.targetRow}>
          <Text style={styles.eyebrow}>
            {label} · target
          </Text>
          <Text style={styles.target}>{target}</Text>
        </View>
        <View style={styles.headerRight}>
          <Badge label={VISIBILITY_LABEL[visibility]} />
          <IconButton accessibilityLabel="Quit round" onPress={onQuit}>
            <CloseIcon color={theme.text} />
          </IconButton>
        </View>
      </View>

      <View style={styles.clock}>
        {visibility === 'blind' ? (
          <HiddenDigits />
        ) : (
          <RunningClock displayMs={clock.displayMs} hideAfterMs={visibility === 'peek' ? PEEK_SHOWN_MS : undefined} />
        )}
      </View>

      <View accessibilityLiveRegion="polite" style={styles.message}>
        {state.status === 'voided' ? (
          <>
            <Text style={styles.voidTitle}>Void, try again</Text>
            <Text style={styles.body}>{VOID_DETAIL[state.reason]}</Text>
            {voidNote ? <Text style={styles.note}>{voidNote}</Text> : null}
          </>
        ) : (
          <Text style={styles.body}>{messageFor(state, visibility, target)}</Text>
        )}
      </View>

      <View style={styles.bottom}>
        <MainButton
          disabled={state.status === 'stopped'}
          label={state.status === 'running' ? 'STOP' : 'START'}
          onPressIn={onPressIn}
        />
        <Text style={styles.caption}>Counts the moment you touch</Text>
      </View>
    </Screen>
  );
}

function messageFor(state: RoundState, visibility: Visibility, target: string): string {
  if (state.status === 'stopped') {
    return 'Locked in.';
  }
  if (state.status === 'running') {
    if (visibility === 'blind') {
      return 'The clock is running. Count it in your head.';
    }
    return visibility === 'peek' ? 'The clock hides after 3 s. Keep counting.' : `Stop at ${target}.`;
  }
  const extra = visibility === 'blind' ? ' You won’t see the clock.' : visibility === 'peek' ? ' The clock hides after 3 s.' : '';
  return `Tap START, then stop at exactly ${target}.${extra}`;
}

const makeStyles = (theme: Palette) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    // Wraps under large text rather than cutting the label off.
    targetRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, rowGap: 2, flexShrink: 1 },
    eyebrow: { ...type.eyebrow, color: theme.muted, flexShrink: 1 },
    target: { ...type.value, fontSize: 16, color: theme.text },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    clock: { marginTop: 64 },
    message: { marginTop: 16, gap: 6, minHeight: 72 },
    voidTitle: { ...type.heading, color: theme.text },
    body: { ...type.body, color: theme.muted },
    note: { ...type.body, color: theme.text },
    bottom: { marginTop: 'auto', alignItems: 'center', gap: 14 },
    caption: { ...type.eyebrow, color: theme.muted },
  });
