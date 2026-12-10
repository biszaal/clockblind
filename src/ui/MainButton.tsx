import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { fonts } from './fonts';
import { filmingTypeScale, mainButtonSizeFor, scaleFont, useScreenFrame } from './layout';
import { useTheme } from './theme';

type Props = {
  label: 'START' | 'STOP';
  /** Fires on finger down. Read e.nativeEvent.timestamp, never the clock display. */
  onPressIn: (event: GestureResponderEvent) => void;
  disabled?: boolean;
};

/**
 * The timing button. Starts and stops on finger down (onPressIn), never on
 * lift. The diameter follows the window: 200 pt on a phone, larger on an iPad,
 * and a bit larger again in Filming mode.
 */
export function MainButton({ label, onPressIn, disabled = false }: Props) {
  const theme = useTheme();
  const frame = useScreenFrame(true);
  const scale = filmingTypeScale(frame.layout.typeScale, frame.filming);
  const size = mainButtonSizeFor(frame.layout.tier, frame.contentWidth, frame.contentHeight, frame.filming);
  return (
    <View style={[styles.slot, { height: size + 8 }]}>
      <Pressable
        accessibilityHint="Counts the moment you touch"
        accessibilityLabel={label === 'STOP' ? 'Stop the clock' : 'Start the clock'}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPressIn={onPressIn}
        style={({ pressed }) => [
          styles.button,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: theme.accent,
          },
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}>
        <Text
          allowFontScaling={false}
          style={[styles.label, { color: theme.onAccent, fontSize: scaleFont(30, scale) }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 },
  label: { fontFamily: fonts.monoSemibold, letterSpacing: 2.4 },
});
