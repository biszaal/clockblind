import { StyleSheet, Text, View } from 'react-native';

import { ChevronIcon } from './icons';
import { IconButton } from './IconButton';
import { useTheme } from './theme';
import { useType } from './type';

/** Back button and a page title. */
export function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const theme = useTheme();
  const text = useType();
  return (
    <View style={styles.header}>
      <IconButton accessibilityLabel="Back" onPress={onBack}>
        <ChevronIcon color={theme.text} direction="left" />
      </IconButton>
      <Text accessibilityRole="header" style={[text.title, { color: theme.text, flexShrink: 1 }]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
