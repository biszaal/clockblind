import type { ReactNode } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onTouchStart?: (event: GestureResponderEvent) => void;
};

/** Full-screen container: theme ground, safe-area padding, 20 pt gutters. */
export function Screen({ children, style, onTouchStart }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      onTouchStart={onTouchStart}
      style={[
        {
          flex: 1,
          backgroundColor: theme.ground,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 12,
          paddingHorizontal: 20,
        },
        style,
      ]}>
      {children}
    </View>
  );
}
