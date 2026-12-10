import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useLayout } from './layout';
import { useTheme } from './theme';

type Props = { accessibilityLabel: string; onPress: () => void; children: ReactNode };

/** 44 pt round button for icon-only actions (back, quit). */
export function IconButton({ accessibilityLabel, onPress, children }: Props) {
  const theme = useTheme();
  const size = useLayout().minTouch;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.surface },
        pressed && styles.pressed,
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.96 }] },
});
