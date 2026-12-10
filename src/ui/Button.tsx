import { Pressable, StyleSheet, Text } from 'react-native';

import { fonts } from './fonts';
import { scaleFont, useLayout } from './layout';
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
  const { minTouch, typeScale } = useLayout();
  const { color, ...box } = colors(theme, variant);
  const quiet = variant === 'quiet';
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { minHeight: Math.max(quiet ? 44 : 56, minTouch), borderRadius: quiet ? 12 : 16 },
        box,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <Text
        style={[
          styles.label,
          { color, fontSize: scaleFont(quiet ? 15 : 17, typeScale) },
          quiet && styles.quietLabel,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.semibold, textAlign: 'center' },
  quietLabel: { fontFamily: fonts.regular },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.98 }] },
});
