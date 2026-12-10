import { useEffect } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { fonts } from '@/ui/fonts';

const FLASH_MS = 100;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

type Props = {
  /** When to flash, on the `performance.now()` base. A new value arms the flash; null leaves it as it is. */
  goAt: number | null;
  /** Called once per flash with how far after `goAt` the flashing frame was, in ms. */
  onFlash: (frameLateMs: number) => void;
};

/**
 * Sync check overlay. On the UI thread, the first frame whose timestamp is at
 * or past `goAt` turns the whole screen white for about 100 ms and shows how
 * late that frame was. Mappers run after frame callbacks in the same frame, so
 * the white and the number appear on the frame that measured them.
 */
export function SyncFlash({ goAt, onFlash }: Props) {
  const armedAt = useSharedValue(-1);
  const flashUntil = useSharedValue(-1);
  const lateMs = useSharedValue(0);
  const visible = useSharedValue(false);

  useEffect(() => {
    if (goAt !== null) armedAt.set(goAt);
  }, [goAt, armedAt]);

  useFrameCallback((frame) => {
    const at = armedAt.get();
    if (at >= 0 && frame.timestamp >= at) {
      const late = frame.timestamp - at;
      armedAt.set(-1);
      lateMs.set(late);
      flashUntil.set(frame.timestamp + FLASH_MS);
      scheduleOnRN(onFlash, late);
    }
    const on = frame.timestamp < flashUntil.get();
    if (visible.get() !== on) visible.set(on);
  });

  const style = useAnimatedStyle(() => ({ opacity: visible.get() ? 1 : 0 }));
  const textProps = useAnimatedProps(() => {
    // `text` is a native TextInput prop that isn't in the TS types.
    return { text: `+${lateMs.get().toFixed(1)} ms` } as unknown as TextInputProps;
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.overlay, style]}>
      <AnimatedTextInput
        allowFontScaling={false}
        animatedProps={textProps}
        defaultValue=""
        editable={false}
        pointerEvents="none"
        style={styles.digits}
        underlineColorAndroid="transparent"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  digits: {
    width: '100%',
    padding: 0,
    textAlign: 'center',
    fontFamily: fonts.monoSemibold,
    fontSize: 64,
    fontVariant: ['tabular-nums'],
    color: '#000000',
  },
});
