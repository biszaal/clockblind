import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { Screen } from './Screen';
import { useTheme } from './theme';
import { type } from './type';

/** Shown if a round or result screen is opened with missing or invalid parameters. */
export function BadLink() {
  const theme = useTheme();
  return (
    <Screen style={styles.screen}>
      <View style={styles.body}>
        <Text style={[type.title, { color: theme.text }]}>Nothing to show here</Text>
        <Text style={[type.body, { color: theme.muted }]}>This screen opened without a round. Start one from Home.</Text>
      </View>
      <Button label="Home" onPress={() => router.dismissTo('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: 'space-between' },
  body: { marginTop: 48, gap: 12 },
});
