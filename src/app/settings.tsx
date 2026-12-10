import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { PRIVACY_POLICY_URL } from '@/config';
import { useSettings } from '@/settings/SettingsProvider';
import { resetStats } from '@/storage';
import { Button } from '@/ui/Button';
import { ChevronIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { useLayout } from '@/ui/layout';
import { useTheme, type Palette } from '@/ui/theme';
import { useType } from '@/ui/type';

export default function SettingsScreen() {
  const theme = useTheme();
  const text = useType();
  const styles = makeStyles(theme, text);
  const { settings, setSetting } = useSettings();
  const [cleared, setCleared] = useState(false);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const confirmReset = () =>
    Alert.alert('Reset your stats?', 'This deletes your solo bests, daily results, streak and history on this phone. It can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () => {
          void resetStats().then(() => setCleared(true));
        },
      },
    ]);

  return (
    <Screen>
      <ScreenHeader onBack={() => router.back()} title="Settings" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>Feel</Text>
        <View style={styles.group}>
          <ToggleRow
            hint="A light tap when the clock stops."
            label="Haptics"
            onChange={(value) => setSetting('haptics', value)}
            styles={styles}
            theme={theme}
            value={settings.haptics}
          />
          <ToggleRow
            hint="Brighter text and stronger lines."
            label="High contrast"
            onChange={(value) => setSetting('highContrast', value)}
            styles={styles}
            theme={theme}
            value={settings.highContrast}
          />
          <ToggleRow
            hint="Hides extra controls and enlarges the clock and the result, for a screen recording."
            label="Filming mode"
            onChange={(value) => setSetting('filmingMode', value)}
            styles={styles}
            theme={theme}
            value={settings.filmingMode}
          />
        </View>
        <Text style={styles.note}>Clockblind plays no sounds.</Text>

        <Text style={[styles.eyebrow, styles.section]}>Your data</Text>
        <Text style={styles.body}>
          No account and no ads. Your scores, bests and streak stay on this phone. Party names are never saved. If this
          build has analytics on, it sends anonymous play events only: no names and no exact times.
        </Text>
        <View style={styles.reset}>
          <Button label={cleared ? 'Stats cleared' : 'Reset my stats'} onPress={confirmReset} variant="secondary" />
        </View>

        <Text style={[styles.eyebrow, styles.section]}>About</Text>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              if (PRIVACY_POLICY_URL) {
                void WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL);
              } else {
                router.push('/privacy');
              }
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.rowLabel}>Privacy policy</Text>
            <ChevronIcon color={theme.muted} direction="right" />
          </Pressable>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Version</Text>
            <Text style={styles.rowValue}>{version}</Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

type ToggleRowProps = {
  label: string;
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
  styles: ReturnType<typeof makeStyles>;
  theme: Palette;
};

function ToggleRow({ label, hint, value, onChange, styles, theme }: ToggleRowProps) {
  const pad = Math.max(6, Math.ceil((useLayout().minTouch - 31) / 2));
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowHint}>{hint}</Text>
      </View>
      <Switch
        accessibilityHint={hint}
        accessibilityLabel={label}
        hitSlop={{ top: pad, bottom: pad, left: 8, right: 8 }}
        onValueChange={onChange}
        thumbColor={theme.text}
        trackColor={{ false: theme.raised, true: theme.accent }}
        value={value}
      />
    </View>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>) =>
  StyleSheet.create({
    content: { paddingTop: 28, paddingBottom: 24 },
    eyebrow: { ...text.eyebrow, color: theme.muted, marginBottom: 12 },
    section: { marginTop: 36 },
    group: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line },
    row: {
      minHeight: 64,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    rowText: { flex: 1, gap: 2 },
    rowLabel: { ...text.body, fontFamily: text.heading.fontFamily, color: theme.text, flexShrink: 1 },
    rowHint: { ...text.caption, color: theme.muted },
    rowValue: { ...text.caption, color: theme.muted, flexShrink: 1, textAlign: 'right' },
    note: { ...text.caption, color: theme.muted, marginTop: 10 },
    body: { ...text.body, color: theme.muted },
    reset: { marginTop: 16 },
    pressed: { opacity: 0.7 },
  });
