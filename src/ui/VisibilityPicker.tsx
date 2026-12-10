import { Pressable, StyleSheet, Text, View } from 'react-native';

import { VISIBILITIES, type Visibility } from '@/timing';

import { VISIBILITY_HINT, VISIBILITY_LABEL } from './labels';
import { useLayout } from './layout';
import { useTheme, type Palette } from './theme';
import { useType } from './type';

type Props = { value: Visibility; onChange: (value: Visibility) => void };

/** Visible / Peek / Blind as a radio list. */
export function VisibilityPicker({ value, onChange }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme, useType(), useLayout().minTouch);
  return (
    <View>
      <Text style={styles.eyebrow}>Clock</Text>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {VISIBILITIES.map((option) => {
          const selected = value === option;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option}
              onPress={() => onChange(option)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <View style={[styles.radio, { borderColor: selected ? theme.text : theme.lineStrong }]}>
                {selected ? <View style={styles.radioDot} /> : null}
              </View>
              <View style={styles.optionText}>
                <Text style={styles.optionTitle}>{VISIBILITY_LABEL[option]}</Text>
                <Text style={styles.optionHint}>{VISIBILITY_HINT[option]}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>, minTouch: number) =>
  StyleSheet.create({
    eyebrow: { ...text.eyebrow, color: theme.muted, marginBottom: 12 },
    options: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      minHeight: Math.max(72, minTouch),
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.text },
    optionText: { flex: 1, gap: 2 },
    optionTitle: { ...text.heading, color: theme.text },
    optionHint: { ...text.caption, color: theme.muted },
    pressed: { opacity: 0.7 },
  });
