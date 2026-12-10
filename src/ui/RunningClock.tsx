import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { formatHundredths } from '@/timing';

import { fonts } from './fonts';
import { HiddenDigits } from './HiddenDigits';
import { clockFontSize, filmingTypeScale, useScreenFrame } from './layout';
import { useTheme } from './theme';

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

type Props = {
  displayMs: SharedValue<number>;
  /** Peek mode: hide the digits once the display passes this many ms. */
  hideAfterMs?: number;
};

/**
 * Big digits updated per frame on the UI thread via the TextInput `text` prop.
 * Not affected by Dynamic Type so they can never overflow.
 */
export function RunningClock({ displayMs, hideAfterMs }: Props) {
  const theme = useTheme();
  const frame = useScreenFrame(true);
  const fontSize = clockFontSize(frame.contentWidth, filmingTypeScale(frame.layout.typeScale, frame.filming));
  const height = Math.round(fontSize * (96 / 84));
  const peeking = hideAfterMs !== undefined;
  const limit = hideAfterMs ?? Number.POSITIVE_INFINITY;

  const animatedProps = useAnimatedProps(() => {
    // `text` is a native TextInput prop that isn't in the TS types.
    return { text: formatHundredths(displayMs.get()) } as unknown as TextInputProps;
  });
  const digitsStyle = useAnimatedStyle(() => ({ opacity: displayMs.get() >= limit ? 0 : 1 }));
  const maskStyle = useAnimatedStyle(() => ({ opacity: displayMs.get() >= limit ? 1 : 0 }));

  return (
    <View>
      {peeking ? (
        <Animated.View style={[styles.mask, maskStyle]}>
          <HiddenDigits height={height} />
        </Animated.View>
      ) : null}
      <Animated.View style={digitsStyle}>
        <AnimatedTextInput
          accessibilityLabel="Running clock"
          allowFontScaling={false}
          animatedProps={animatedProps}
          defaultValue="0.00"
          editable={false}
          pointerEvents="none"
          style={[styles.digits, { color: theme.text, height, fontSize, letterSpacing: fontSize * -0.04 }]}
          underlineColorAndroid="transparent"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  digits: {
    fontFamily: fonts.monoSemibold,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  mask: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
});
