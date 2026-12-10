import type { ReactNode } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { useScreenFrame } from './layout';
import { useTheme } from './theme';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onTouchStart?: (event: GestureResponderEvent) => void;
  /**
   * Keep the playing surface out of the TikTok overlay zones (bottom 20%,
   * right 15%, top status). Filming mode goes further and letterboxes a 9:16 frame.
   */
  framed?: boolean;
};

/** Full-screen container: theme ground, a centred max-width column, safe padding. */
export function Screen({ children, style, onTouchStart, framed = false }: Props) {
  const theme = useTheme();
  const frame = useScreenFrame(framed);
  return (
    <View
      onTouchStart={onTouchStart}
      style={[
        {
          flex: 1,
          backgroundColor: theme.ground,
          paddingTop: frame.padding.top,
          paddingBottom: frame.padding.bottom,
          paddingLeft: frame.padding.left,
          paddingRight: frame.padding.right,
        },
        style,
      ]}>
      <View style={{ flex: 1, width: '100%', maxWidth: frame.layout.contentMaxWidth, alignSelf: 'center' }}>
        {children}
      </View>
    </View>
  );
}
