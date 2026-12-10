import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DAILY_START_DATE } from '@/config';
import { useSettings } from '@/settings/SettingsProvider';
import { bestsList, loadBests, loadDailyRecords, type BestEntry, type DailyRecord } from '@/storage';
import {
  DEFAULT_TARGET_MS,
  dailyNumber,
  dailyTargetMs,
  displayErrorHundredths,
  formatHundredths,
  formatSignedHundredths,
  streakLength,
  utcDateKey,
} from '@/timing';
import { Button } from '@/ui/Button';
import { ChevronIcon, SlidersIcon } from '@/ui/icons';
import { IconButton } from '@/ui/IconButton';
import { VISIBILITY_LABEL, challengeLine } from '@/ui/labels';
import { useScreenFrame, usesWideLayout } from '@/ui/layout';
import { Mark } from '@/ui/Mark';
import { Screen } from '@/ui/Screen';
import { useTheme, type Palette } from '@/ui/theme';
import { useType } from '@/ui/type';

type Loaded = { todayKey: string; today: DailyRecord | null; streak: number; bests: BestEntry[] };

export default function Home() {
  const theme = useTheme();
  const text = useType({ filmingBoost: true });
  const { settings } = useSettings();
  const frame = useScreenFrame(true);
  const styles = makeStyles(theme, text);
  const wide = usesWideLayout(frame.contentWidth);
  const filming = settings.filmingMode;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Re-read the date on every visit so a new UTC day shows a new target.
      const todayKey = utcDateKey(new Date());
      Promise.all([loadBests(), loadDailyRecords()]).then(([bests, daily]) => {
        if (active) {
          setLoaded({
            todayKey,
            today: daily[todayKey] ?? null,
            streak: streakLength(Object.keys(daily), todayKey),
            bests: bestsList(bests),
          });
        }
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const todayKey = loaded?.todayKey ?? utcDateKey(new Date());
  const number = dailyNumber(todayKey, DAILY_START_DATE);
  const target = dailyTargetMs(todayKey);
  const today = loaded?.today ?? null;

  const playChallenge = () =>
    router.push({ pathname: '/round', params: { targetMs: String(DEFAULT_TARGET_MS), visibility: 'blind' } });

  const challenge = (
    <View style={styles.challenge}>
      <Text style={styles.challengeLine}>{challengeLine('blind', DEFAULT_TARGET_MS)}</Text>
      <Button label="Play 10.00 blind" onPress={playChallenge} variant="accent" />
    </View>
  );

  const daily = (
    <View style={styles.daily}>
      <View style={styles.dailyTop}>
        <Text style={styles.eyebrow}>{number === null ? 'Daily' : `Daily #${number}`} · Blind</Text>
        {!filming && loaded && loaded.streak > 0 ? <Text style={styles.eyebrow}>Streak {loaded.streak}</Text> : null}
      </View>
      <View style={styles.targetRow}>
        <Text allowFontScaling={false} style={styles.display}>
          {formatHundredths(target)}
        </Text>
        <Text style={styles.unit}>s</Text>
      </View>
      {filming ? null : (
        <Text style={styles.body}>
          {today
            ? `Today you stopped at ${formatHundredths(today.elapsedMs)} (${formatSignedHundredths(
                displayErrorHundredths(today.elapsedMs, today.targetMs),
              )}). New target at midnight UTC.`
            : 'Same target for everyone today. Your first try counts.'}
        </Text>
      )}
      <View style={styles.cta}>
        {today ? (
          <Button label="Practise the daily" onPress={() => router.push('/daily')} variant="secondary" />
        ) : (
          <Button label="Play the daily" onPress={() => router.push('/daily')} variant="accent" />
        )}
      </View>
    </View>
  );

  const modes = (
    <View accessibilityRole="menu" style={styles.modes}>
      <ModeRow href="/solo" hint="Stop at 10.00. Visible, Peek or Blind." styles={styles} theme={theme} title="Solo" />
      <ModeRow href="/party" hint="Pass the phone. 2 to 6 players, one reveal." styles={styles} theme={theme} title="Party" />
    </View>
  );

  const bests = filming ? null : (
    <View style={styles.bests}>
      <Text style={styles.eyebrow}>Your solo bests</Text>
      {loaded === null ? null : loaded.bests.length === 0 ? (
        <Text style={styles.empty}>No solo rounds yet. Your best for each target and clock setting shows up here.</Text>
      ) : (
        <View style={styles.list}>
          {loaded.bests.map((best) => (
            <View key={`${best.targetMs}:${best.visibility}`} style={styles.row}>
              <Text style={styles.rowLabel}>
                <Text style={styles.mono}>{formatHundredths(best.targetMs)}</Text> · {VISIBILITY_LABEL[best.visibility]}
              </Text>
              <Text style={styles.rowValue}>
                {formatHundredths(best.elapsedMs)}{' '}
                <Text style={styles.rowError}>
                  {formatSignedHundredths(displayErrorHundredths(best.elapsedMs, best.targetMs))}
                </Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <Screen framed>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <Mark accent={theme.accent} color={theme.text} ground={theme.ground} size={filming ? 36 : 30} />
            <Text style={styles.wordmark}>Clockblind</Text>
          </View>
          <View style={styles.headerRight}>
            {__DEV__ && !filming ? (
              <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push('/spike')}>
                <Text style={styles.devLink}>Spike</Text>
              </Pressable>
            ) : null}
            <IconButton accessibilityLabel="Settings" onPress={() => router.push('/settings')}>
              <SlidersIcon color={theme.text} knob={theme.surface} />
            </IconButton>
          </View>
        </View>

        {wide ? (
          <View style={styles.columns}>
            <View style={styles.column}>
              {challenge}
              {daily}
            </View>
            <View style={styles.column}>
              {modes}
              {bests}
            </View>
          </View>
        ) : (
          <>
            {challenge}
            {daily}
            {modes}
            {bests}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

type ModeRowProps = {
  title: string;
  hint: string;
  href: Href;
  styles: ReturnType<typeof makeStyles>;
  theme: Palette;
};

function ModeRow({ title, hint, href, styles, theme }: ModeRowProps) {
  return (
    <Pressable
      accessibilityHint={hint}
      accessibilityLabel={title}
      accessibilityRole="menuitem"
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.mode, pressed && styles.pressed]}>
      <View style={styles.modeText}>
        <Text style={styles.modeTitle}>{title}</Text>
        <Text style={styles.modeHint}>{hint}</Text>
      </View>
      <ChevronIcon color={theme.muted} direction="right" />
    </Pressable>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>) =>
  StyleSheet.create({
    content: { paddingBottom: 24 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    wordmark: { ...text.wordmark, color: theme.text },
    devLink: { ...text.caption, color: theme.muted },
    challenge: { marginTop: 28, gap: 16 },
    challengeLine: { ...text.title, color: theme.text },
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 36 },
    column: { flex: 1 },
    daily: { marginTop: 32, gap: 12 },
    dailyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    eyebrow: { ...text.eyebrow, color: theme.muted },
    targetRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
    display: { ...text.display, color: theme.text, lineHeight: Math.round((text.display.fontSize ?? 96) * 1.04) },
    unit: { ...text.value, fontSize: Math.round(22 * ((text.value.fontSize ?? 15) / 15)), color: theme.muted },
    body: { ...text.body, color: theme.muted, maxWidth: 340 },
    cta: { marginTop: 8 },
    modes: { marginTop: 36, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line },
    mode: {
      minHeight: 76,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    modeText: { flex: 1, gap: 4 },
    modeTitle: { ...text.heading, color: theme.text },
    modeHint: { ...text.caption, color: theme.muted },
    pressed: { opacity: 0.7 },
    bests: { marginTop: 36, gap: 12 },
    empty: { ...text.caption, color: theme.muted, maxWidth: 300 },
    list: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line },
    row: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    rowLabel: { ...text.caption, color: theme.text },
    mono: { fontFamily: text.value.fontFamily },
    rowValue: { ...text.value, color: theme.text },
    rowError: { color: theme.muted },
  });
