import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, type AppStateStatus, type GestureResponderEvent } from 'react-native';

import { errorBucket, targetBucket, track, type Mode } from '@/analytics';
import {
  PEEK_SHOWN_MS,
  formatHundredths,
  initialRound,
  roundReducer,
  scoreRound,
  stagePressEvents,
  type RoundEvent,
  type RoundState,
  type Visibility,
  type VoidReason,
} from '@/timing';

import { Badge } from './Badge';
import { fonts } from './fonts';
import { useHaptics } from './haptics';
import { HiddenDigits } from './HiddenDigits';
import { CloseIcon } from './icons';
import { IconButton } from './IconButton';
import { VISIBILITY_LABEL, challengeLine, VOID_DETAIL } from './labels';
import { clockFontSize, filmingTypeScale, useScreenFrame, usesWideLayout } from './layout';
import { MainButton } from './MainButton';
import { RunningClock } from './RunningClock';
import { Screen } from './Screen';
import { useTheme, type Palette } from './theme';
import { useType } from './type';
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
  /**
   * Stage: start the clock at this instant (local clock, touch-timestamp base,
   * i.e. comparable with performance.now()). The round counts down to it and
   * the player only taps STOP; a press never starts the clock and a void gets
   * no retry.
   */
  goAtTs?: number;
};

/**
 * One timed round, shared by solo, daily and party. Hard rules live here:
 * start and stop on finger down, elapsed from touch timestamps only, and a void
 * for under 300 ms, leaving the foreground, or a second finger.
 */
export function RoundStage({ mode, targetMs, visibility, label, onStopped, onVoided, onQuit, hideResult = false, voidNote, goAtTs }: Props) {
  const theme = useTheme();
  const text = useType();
  const frame = useScreenFrame(true);
  const styles = makeStyles(theme, text);
  const wide = usesWideLayout(frame.contentWidth);
  const clockHeight = Math.round(
    clockFontSize(frame.contentWidth, filmingTypeScale(frame.layout.typeScale, frame.filming)) * (96 / 84),
  );
  const clock = useRunningClock();
  const haptics = useHaptics();
  // Stage arms on mount, so there is no frame showing START before the countdown.
  const [firstState] = useState<RoundState>(() =>
    goAtTs === undefined ? initialRound : roundReducer(initialRound, { type: 'arm', goTs: goAtTs }),
  );
  const [state, setState] = useState<RoundState>(firstState);
  // The reducer runs synchronously in the touch handler, so a second event in
  // the same frame sees the new state.
  const current = useRef<RoundState>(firstState);
  const [countdown, setCountdown] = useState(() =>
    goAtTs === undefined ? 0 : Math.max(1, Math.ceil((goAtTs - performance.now()) / 1000)),
  );

  const send = (event: RoundEvent) => {
    const previous = current.current;
    const next = roundReducer(previous, event);
    if (next === previous) {
      return;
    }
    current.current = next;
    setState(next);
    if (next.status === 'running') {
      // A scheduled Go shows time since Go, not since this handler happened to run.
      clock.start(event.type === 'go' ? next.startTs : undefined);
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

  // Stage countdown: poll performance.now() each frame, then dispatch Go once.
  const tick = useEffectEvent(() => {
    // Stop polling if the countdown was voided (background, second finger).
    if (goAtTs === undefined || current.current.status !== 'armed') {
      return false;
    }
    const remaining = goAtTs - performance.now();
    if (remaining <= 0) {
      send({ type: 'go' });
      return false;
    }
    setCountdown(Math.ceil(remaining / 1000));
    return true;
  });
  useEffect(() => {
    if (goAtTs === undefined) {
      return;
    }
    let frameId = 0;
    const loop = () => {
      if (tick()) {
        frameId = requestAnimationFrame(loop);
      }
    };
    loop();
    return () => cancelAnimationFrame(frameId);
  }, [goAtTs]);

  /** Start and stop on finger down, from the touch's own timestamp. */
  const onPressIn = (event: GestureResponderEvent) => {
    const { timestamp, touches } = event.nativeEvent;
    if (touches.length > 1) {
      send({ type: 'second_touch' });
      return;
    }
    // Stage: the host's Go starts the clock, and the tap's own timestamp decides
    // whether it came before or after Go. A press never starts the clock.
    if (goAtTs !== undefined) {
      for (const stageEvent of stagePressEvents(current.current, goAtTs, timestamp)) {
        send(stageEvent);
      }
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

  const countdownFontSize = clockFontSize(frame.contentWidth, filmingTypeScale(frame.layout.typeScale, frame.filming));
  const face =
    state.status === 'armed' ? (
      <Text
        accessibilityLabel={`Starting in ${countdown}`}
        allowFontScaling={false}
        style={[styles.countdown, { height: clockHeight, fontSize: countdownFontSize }]}
      >
        {countdown}
      </Text>
    ) : visibility === 'blind' ? (
      <HiddenDigits height={clockHeight} />
    ) : (
      <RunningClock displayMs={clock.displayMs} hideAfterMs={visibility === 'peek' ? PEEK_SHOWN_MS : undefined} />
    );
  const message = (
    <View accessibilityLiveRegion="polite" style={styles.message}>
      {state.status === 'voided' ? (
        <>
          <Text style={styles.voidTitle}>Void, try again</Text>
          <Text style={styles.body}>{VOID_DETAIL[state.reason]}</Text>
          {voidNote ? <Text style={styles.note}>{voidNote}</Text> : null}
        </>
      ) : (
        <Text style={styles.body}>{messageFor(state, visibility, target, frame.filming)}</Text>
      )}
    </View>
  );
  const button = (
    <View style={[styles.bottom, wide && styles.bottomWide]}>
      <MainButton
        disabled={state.status === 'stopped'}
        label={state.status === 'running' || goAtTs !== undefined ? 'STOP' : 'START'}
        onPressIn={onPressIn}
      />
      {frame.filming ? null : <Text style={styles.caption}>Counts the moment you touch</Text>}
    </View>
  );

  return (
    <Screen framed onTouchStart={onScreenTouchStart}>
      <View style={styles.header}>
        <View style={styles.targetRow}>
          <Text style={styles.eyebrow}>{frame.filming ? challengeLine(visibility, targetMs) : `${label} · target`}</Text>
          {frame.filming ? null : <Text style={styles.target}>{target}</Text>}
        </View>
        <View style={styles.headerRight}>
          {frame.filming ? null : <Badge label={VISIBILITY_LABEL[visibility]} />}
          <IconButton accessibilityLabel="Quit round" onPress={onQuit}>
            <CloseIcon color={theme.text} />
          </IconButton>
        </View>
      </View>

      {wide ? (
        <View style={styles.wide}>
          <View style={styles.wideClock}>
            {face}
            {message}
          </View>
          {button}
        </View>
      ) : (
        <>
          <View style={styles.clock}>{face}</View>
          {message}
          {button}
        </>
      )}
    </Screen>
  );
}

function messageFor(state: RoundState, visibility: Visibility, target: string, filming: boolean): string {
  if (state.status === 'stopped') {
    return 'Locked in.';
  }
  if (state.status === 'armed') {
    return `Get ready. Stop at ${target}.`;
  }
  if (state.status === 'running') {
    if (visibility === 'blind') {
      return filming ? 'Count it in your head.' : 'The clock is running. Count it in your head.';
    }
    return visibility === 'peek' ? 'The clock hides after 3 s. Keep counting.' : `Stop at ${target}.`;
  }
  if (filming) {
    return visibility === 'blind' ? 'You won’t see the clock.' : `Stop at ${target}.`;
  }
  const extra = visibility === 'blind' ? ' You won’t see the clock.' : visibility === 'peek' ? ' The clock hides after 3 s.' : '';
  return `Tap START, then stop at exactly ${target}.${extra}`;
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    // Wraps under large text rather than cutting the label off.
    targetRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, rowGap: 2, flexShrink: 1 },
    eyebrow: { ...text.eyebrow, color: theme.muted, flexShrink: 1 },
    target: { ...text.value, color: theme.text },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    clock: { marginTop: 28 },
    countdown: { fontFamily: fonts.monoSemibold, fontVariant: ['tabular-nums'], color: theme.text },
    wide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 24 },
    wideClock: { flex: 1, justifyContent: 'center', gap: 12 },
    message: { marginTop: 16, gap: 6, minHeight: 72 },
    voidTitle: { ...text.heading, color: theme.text },
    body: { ...text.body, color: theme.muted },
    note: { ...text.body, color: theme.text },
    bottom: { marginTop: 'auto', alignItems: 'center', gap: 14 },
    bottomWide: { marginTop: 0 },
    caption: { ...text.eyebrow, color: theme.muted },
  });
