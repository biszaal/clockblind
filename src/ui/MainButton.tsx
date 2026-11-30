import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { fonts } from './fonts';
import { useTheme } from './theme';

export const MAIN_BUTTON_SIZE = 200;

type Props = {
  label: 'START' | 'STOP';
  /** Fires on finger down. Read e.nativeEvent.timestamp, never the clock display. */
  onPressIn: (event: GestureResponderEvent) => void;
  disabled?: boolean;
};

/**
 * The timing button. Starts and stops on finger down (onPressIn), never on
 * lift. Lives in a fixed slot at the bottom of the round screen so it is in the
 * same place every round.
 */
export function MainButton({ label, onPressIn, disabled = false }: Props) {
  const theme = useTheme();
  return (
    <View style={styles.slot}>
      <Pressable
        accessibilityHint="Counts the moment you touch"
        accessibilityLabel={label === 'STOP' ? 'Stop the clock' : 'Start the clock'}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPressIn={onPressIn}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.accent },
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}>
        <Text allowFontScaling={false} style={[styles.label, { color: theme.onAccent }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { height: MAIN_BUTTON_SIZE + 8, alignItems: 'center', justifyContent: 'center' },
  button: {
    width: MAIN_BUTTON_SIZE,
    height: MAIN_BUTTON_SIZE,
    borderRadius: MAIN_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 },
  label: { fontFamily: fonts.monoSemibold, fontSize: 30, letterSpacing: 2.4 },
});
