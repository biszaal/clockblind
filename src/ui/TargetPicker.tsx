import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DEFAULT_TARGET_MS, PRESET_TARGETS_MS, formatHundredths, parseTargetInput } from '@/timing';

import { useLayout } from './layout';
import { useTheme, type Palette } from './theme';
import { useType } from './type';

type Choice = number | 'custom';

/** Target choice state: a preset (5.00 / 10.00 / 15.00) or a custom 1.00–15.00 typed by the player. */
export function useTargetChoice(initialMs: number = DEFAULT_TARGET_MS) {
  const [choice, setChoice] = useState<Choice>(initialMs);
  const [customText, setCustomText] = useState('');
  const custom = choice === 'custom' ? parseTargetInput(customText) : null;
  const targetMs = choice === 'custom' ? (custom?.ok ? custom.ms : null) : choice;
  const customError = custom && !custom.ok && customText.trim() !== '' ? custom.error : null;
  return { choice, setChoice, customText, setCustomText, targetMs, customError };
}

type Props = { state: ReturnType<typeof useTargetChoice>; onSubmit?: () => void };

export function TargetPicker({ state, onSubmit }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme, useType(), useLayout().minTouch);
  const { choice, setChoice, customText, setCustomText, customError } = state;

  return (
    <View>
      <Text style={styles.eyebrow}>Target</Text>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {PRESET_TARGETS_MS.map((ms) => (
          <Chip key={ms} label={formatHundredths(ms)} mono onPress={() => setChoice(ms)} selected={choice === ms} styles={styles} />
        ))}
        <Chip label="Custom" onPress={() => setChoice('custom')} selected={choice === 'custom'} styles={styles} />
      </View>

      {choice === 'custom' ? (
        <View style={styles.field}>
          <Text nativeID="custom-target-label" style={styles.fieldLabel}>
            Custom target in seconds, 1.00 to 15.00
          </Text>
          <TextInput
            accessibilityLabelledBy="custom-target-label"
            autoFocus
            inputMode="decimal"
            keyboardType="decimal-pad"
            maxLength={5}
            onChangeText={setCustomText}
            onSubmitEditing={onSubmit}
            placeholder="7.25"
            placeholderTextColor={theme.muted}
            returnKeyType="go"
            style={[styles.input, customError ? styles.inputError : null]}
            value={customText}
          />
          <Text style={customError ? styles.error : styles.helper}>
            {customError ?? 'Up to two decimals, like a stopwatch.'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  mono?: boolean;
  styles: ReturnType<typeof makeStyles>;
};

function Chip({ label, selected, onPress, mono = false, styles }: ChipProps) {
  return (
    <Pressable
      accessibilityLabel={mono ? `${label} seconds` : label}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected ? styles.chipSelected : styles.chipIdle, pressed && styles.pressed]}>
      <Text style={[mono ? styles.chipMono : styles.chipText, selected ? styles.chipLabelSelected : styles.chipLabelIdle]}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>, minTouch: number) =>
  StyleSheet.create({
    eyebrow: { ...text.eyebrow, color: theme.muted, marginBottom: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      flexGrow: 1,
      flexBasis: '22%',
      minHeight: Math.max(52, minTouch),
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      paddingHorizontal: 8,
    },
    chipIdle: { borderColor: theme.lineStrong },
    chipSelected: { backgroundColor: theme.text, borderColor: theme.text },
    chipMono: { fontFamily: text.value.fontFamily, fontSize: Math.round(17 * ((text.value.fontSize ?? 15) / 15)) },
    chipText: { fontFamily: text.heading.fontFamily, fontSize: Math.round(15 * ((text.heading.fontSize ?? 20) / 20)) },
    chipLabelIdle: { color: theme.text },
    chipLabelSelected: { color: theme.ground },
    pressed: { opacity: 0.7 },
    field: { marginTop: 20, gap: 8 },
    fieldLabel: { ...text.caption, color: theme.text },
    input: {
      minHeight: Math.max(56, minTouch),
      paddingHorizontal: 16,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.lineStrong,
      color: theme.text,
      fontFamily: text.value.fontFamily,
      fontSize: Math.round(22 * ((text.value.fontSize ?? 15) / 15)),
    },
    // Errors stay neutral: the one accent (green) would read as success.
    inputError: { borderColor: theme.text, borderWidth: 2 },
    helper: { ...text.caption, color: theme.muted },
    error: { ...text.caption, fontFamily: text.heading.fontFamily, color: theme.text },
  });
