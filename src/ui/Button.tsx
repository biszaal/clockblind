import { Pressable, StyleSheet, Text } from 'react-native';

import { fonts } from './fonts';
import { useTheme, type Palette } from './theme';

type Variant = 'accent' | 'primary' | 'secondary' | 'quiet';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  accessibilityHint?: string;
};

function colors(theme: Palette, variant: Variant) {
  switch (variant) {
    case 'accent':
      return { backgroundColor: theme.accent, borderColor: theme.accent, color: theme.onAccent };
    case 'primary':
      return { backgroundColor: theme.text, borderColor: theme.text, color: theme.ground };
    case 'secondary':
      return { backgroundColor: 'transparent', borderColor: theme.lineStrong, color: theme.text };
    case 'quiet':
      return { backgroundColor: 'transparent', borderColor: 'transparent', color: theme.muted };
  }
}

/** Standard action button (normal onPress; only the timing button uses onPressIn). */
export function Button({ label, onPress, variant = 'primary', disabled = false, accessibilityHint }: Props) {
  const theme = useTheme();
  const { color, ...box } = colors(theme, variant);
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'quiet' && styles.quiet,
        box,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.label, { color }, variant === 'quiet' && styles.quietLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quiet: { minHeight: 44 },
  label: { fontFamily: fonts.semibold, fontSize: 17, textAlign: 'center' },
  quietLabel: { fontFamily: fonts.regular, fontSize: 15 },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.98 }] },
});
