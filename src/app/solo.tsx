import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { formatHundredths, type Visibility } from '@/timing';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { TargetPicker, useTargetChoice } from '@/ui/TargetPicker';
import { VisibilityPicker } from '@/ui/VisibilityPicker';

export default function SoloSetup() {
  const target = useTargetChoice();
  const [visibility, setVisibility] = useState<Visibility>('visible');
  const { targetMs } = target;

  const start = () => {
    if (targetMs !== null) {
      router.push({ pathname: '/round', params: { targetMs: String(targetMs), visibility } });
    }
  };

  return (
    <Screen>
      {/* Padding on both platforms: Android is edge-to-edge, so the window no longer resizes for the keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScreenHeader onBack={() => router.back()} title="Solo" />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" style={styles.fill}>
          <TargetPicker onSubmit={start} state={target} />
          <View style={styles.section}>
            <VisibilityPicker onChange={setVisibility} value={visibility} />
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Button
            disabled={targetMs === null}
            label={targetMs === null ? 'Start' : `Start at ${formatHundredths(targetMs)}`}
            onPress={start}
            variant="accent"
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingTop: 28, paddingBottom: 24 },
  section: { marginTop: 32 },
  footer: { paddingTop: 12, paddingBottom: 8 },
});
