import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { MAX_PLAYERS, MIN_PLAYERS, resolvePlayerNames } from '@/party';
import { formatHundredths, type Visibility } from '@/timing';
import { Button } from '@/ui/Button';
import { CloseIcon } from '@/ui/icons';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { TargetPicker, useTargetChoice } from '@/ui/TargetPicker';
import { useLayout } from '@/ui/layout';
import { useTheme, type Palette } from '@/ui/theme';
import { useType } from '@/ui/type';
import { VisibilityPicker } from '@/ui/VisibilityPicker';

/**
 * Party setup. Names stay in this screen's memory and the party screen's
 * params: never stored, never sent, never in analytics. They only leave the
 * phone if the group shares a party card (Phase 4).
 */
export default function PartySetup() {
  const theme = useTheme();
  const styles = makeStyles(theme, useType(), useLayout().minTouch);
  const [names, setNames] = useState<string[]>(['', '']);
  const target = useTargetChoice();
  const [visibility, setVisibility] = useState<Visibility>('blind');
  const { targetMs } = target;

  const rename = (index: number, value: string) => setNames((list) => list.map((name, i) => (i === index ? value : name)));
  const remove = (index: number) => setNames((list) => list.filter((_, i) => i !== index));
  const add = () => setNames((list) => (list.length < MAX_PLAYERS ? [...list, ''] : list));

  const start = () => {
    if (targetMs === null) {
      return;
    }
    router.push({
      pathname: '/party/play',
      params: { players: JSON.stringify(resolvePlayerNames(names)), targetMs: String(targetMs), visibility },
    });
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScreenHeader onBack={() => router.back()} title="Party" />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" style={styles.fill}>
          <Text style={styles.eyebrow}>Players</Text>
          <Text style={styles.hint}>Names are optional and stay on this phone.</Text>
          <View style={styles.players}>
            {names.map((name, index) => (
              <View key={index} style={styles.playerRow}>
                <Text style={styles.playerNumber}>{index + 1}</Text>
                <TextInput
                  accessibilityLabel={`Player ${index + 1} name`}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={16}
                  onChangeText={(value) => rename(index, value)}
                  placeholder={`Player ${index + 1}`}
                  placeholderTextColor={theme.muted}
                  returnKeyType="done"
                  style={styles.input}
                  value={name}
                />
                {names.length > MIN_PLAYERS ? (
                  <IconButton accessibilityLabel={`Remove player ${index + 1}`} onPress={() => remove(index)}>
                    <CloseIcon color={theme.muted} size={14} />
                  </IconButton>
                ) : null}
              </View>
            ))}
          </View>
          {names.length < MAX_PLAYERS ? (
            <View style={styles.addRow}>
              <Button label="Add player" onPress={add} variant="secondary" />
            </View>
          ) : (
            <Text style={styles.hint}>Six players is the most.</Text>
          )}

          <View style={styles.section}>
            <TargetPicker onSubmit={start} state={target} />
          </View>
          <View style={styles.section}>
            <VisibilityPicker onChange={setVisibility} value={visibility} />
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Button
            disabled={targetMs === null}
            label={
              targetMs === null ? 'Start' : `Start: ${names.length} players at ${formatHundredths(targetMs)}`
            }
            onPress={start}
            variant="accent"
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>, minTouch: number) =>
  StyleSheet.create({
    fill: { flex: 1 },
    content: { paddingTop: 28, paddingBottom: 24 },
    eyebrow: { ...text.eyebrow, color: theme.muted },
    hint: { ...text.caption, color: theme.muted, marginTop: 6 },
    players: { marginTop: 14, gap: 10 },
    playerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    playerNumber: { ...text.value, width: 18, color: theme.muted },
    input: {
      flex: 1,
      minHeight: Math.max(52, minTouch),
      paddingHorizontal: 16,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.lineStrong,
      color: theme.text,
      fontFamily: text.body.fontFamily,
      fontSize: Math.round(17 * ((text.body.fontSize ?? 16) / 16)),
    },
    addRow: { marginTop: 12 },
    section: { marginTop: 32 },
    footer: { paddingTop: 12, paddingBottom: 8 },
  });
