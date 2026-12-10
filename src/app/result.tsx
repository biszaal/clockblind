import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type HostInstance } from 'react-native';

import { STORE_URL } from '@/config';
import { resultShareText, shareDateLine, missLine, verdictLine } from '@/share/cardText';
import { OffscreenCard, ResultCard } from '@/share/ShareCard';
import { useShareCard } from '@/share/useShareCard';
import {
  formatHundredths,
  isValidTargetMs,
  parseVisibility,
  scoreRound,
  type Visibility,
} from '@/timing';
import { BadLink } from '@/ui/BadLink';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { GradePill } from '@/ui/GradePill';
import { challengeLine, VISIBILITY_LABEL } from '@/ui/labels';
import { scaleFont, useScreenFrame, usesWideLayout } from '@/ui/layout';
import { MissMeter } from '@/ui/MissMeter';
import { Screen } from '@/ui/Screen';
import { useTheme, type Palette } from '@/ui/theme';
import { useType } from '@/ui/type';

type Params = {
  mode?: string;
  elapsedMs?: string;
  targetMs?: string;
  visibility?: string;
  // solo
  newBest?: string;
  bestMs?: string;
  previousBestMs?: string;
  // daily
  dailyNumber?: string;
  counted?: string;
  countedMs?: string;
  streak?: string;
};

function wholeMs(value: string | undefined): number | null {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isInteger(n) && n >= 0 ? n : null;
}

type Extra =
  | { mode: 'solo'; newBest: boolean; bestMs: number; previousBestMs: number | null }
  | { mode: 'daily'; dailyNumber: number | null; counted: boolean; countedMs: number; streak: number };

export default function ResultRoute() {
  const params = useLocalSearchParams<Params>();
  const elapsedMs = wholeMs(params.elapsedMs);
  const targetMs = Number(params.targetMs);
  const visibility = parseVisibility(params.visibility);
  if (elapsedMs === null || !isValidTargetMs(targetMs) || visibility === null) {
    return <BadLink />;
  }

  let extra: Extra | null = null;
  if (params.mode === 'daily') {
    const countedMs = wholeMs(params.countedMs);
    const streak = wholeMs(params.streak);
    if (countedMs !== null && streak !== null) {
      extra = { mode: 'daily', dailyNumber: wholeMs(params.dailyNumber), counted: params.counted === '1', countedMs, streak };
    }
  } else {
    const bestMs = wholeMs(params.bestMs);
    if (bestMs !== null) {
      extra = { mode: 'solo', newBest: params.newBest === '1', bestMs, previousBestMs: wholeMs(params.previousBestMs) };
    }
  }
  if (extra === null) {
    return <BadLink />;
  }
  return <Result elapsedMs={elapsedMs} extra={extra} targetMs={targetMs} visibility={visibility} />;
}

type Props = { elapsedMs: number; targetMs: number; visibility: Visibility; extra: Extra };

function Result({ elapsedMs, targetMs, visibility, extra }: Props) {
  const theme = useTheme();
  const text = useType({ filmingBoost: true });
  const frame = useScreenFrame(true);
  const styles = makeStyles(theme, text, frame.filming);
  const score = scoreRound(elapsedMs, targetMs);
  const time = formatHundredths(elapsedMs);
  const target = formatHundredths(targetMs);
  const wide = usesWideLayout(frame.contentWidth);
  // Stays until the player leaves. Nothing on this screen dismisses itself.
  const [sharedAt] = useState(() => new Date());

  const title =
    extra.mode === 'daily' ? (extra.dailyNumber === null ? 'Daily' : `Daily #${extra.dailyNumber}`) : 'Solo';
  const cardRef = useRef<HostInstance>(null);
  const card = useShareCard(cardRef, extra.mode);
  const practice = extra.mode === 'daily' && !extra.counted;
  const cardLabel = extra.mode === 'daily' ? (extra.counted ? title : `${title} · Practice`) : 'Solo';
  const dailyNumber = extra.mode === 'daily' ? extra.dailyNumber : null;
  const dateLine = shareDateLine(sharedAt, dailyNumber, practice);
  const message = resultShareText({
    score,
    visibility,
    dailyNumber,
    practice,
    date: sharedAt,
    storeUrl: STORE_URL,
  });
  const again =
    extra.mode === 'daily'
      ? () => router.replace('/daily')
      : () => router.replace({ pathname: '/round', params: { targetMs: String(targetMs), visibility } });
  const heroLabel = `${challengeLine(visibility, targetMs)} Stopped at ${time} seconds, target ${target}, ${missLine(score)}. ${verdictLine(score)}`;

  return (
    <Screen framed>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{title}</Text>
        {frame.filming ? null : (
          <View style={styles.badges}>
            {practice ? <Badge label="Practice" /> : null}
            <Badge label={VISIBILITY_LABEL[visibility]} />
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View accessibilityLabel={heroLabel} accessible style={styles.hero}>
          <Text style={styles.challenge}>{challengeLine(visibility, targetMs)}</Text>
          <View style={wide ? styles.compareRow : styles.compareStack}>
            <View style={styles.compareCol}>
              <Text style={styles.eyebrow}>Target</Text>
              <Text adjustsFontSizeToFit allowFontScaling={false} numberOfLines={1} style={styles.targetTime}>
                {target}
              </Text>
            </View>
            <View style={styles.compareCol}>
              <Text style={styles.eyebrow}>Stopped</Text>
              <Text adjustsFontSizeToFit allowFontScaling={false} numberOfLines={1} style={styles.time}>
                {time}
              </Text>
            </View>
          </View>
          <Text allowFontScaling={false} style={styles.miss}>
            {missLine(score)}
          </Text>
          <Text style={styles.verdict}>{verdictLine(score)}</Text>
        </View>

        {frame.filming ? null : (
          <>
            <View style={styles.grade}>
              <GradePill grade={score.grade} />
            </View>
            <View style={styles.meter}>
              <MissMeter errorHundredths={score.errorHundredths} />
            </View>
            <View style={styles.rows}>
              {extra.mode === 'solo' ? (
                <>
                  <Row
                    label={`Best, ${target} ${VISIBILITY_LABEL[visibility]}`}
                    styles={styles}
                    value={formatHundredths(extra.bestMs)}
                  />
                  {extra.newBest ? (
                    <Text style={styles.note}>
                      {extra.previousBestMs === null
                        ? 'First result for this setting.'
                        : `New best. Was ${formatHundredths(extra.previousBestMs)}.`}
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  {extra.counted ? null : (
                    <Row label="Counted today" styles={styles} value={formatHundredths(extra.countedMs)} />
                  )}
                  <Row label="Streak" styles={styles} value={`${extra.streak} ${extra.streak === 1 ? 'day' : 'days'}`} />
                  <Text style={extra.counted ? styles.note : styles.muted}>
                    {extra.counted
                      ? 'This one counts. New target at midnight UTC.'
                      : 'Practice only: your first try today is the one that counts.'}
                  </Text>
                </>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.actions}>
        <View style={styles.actionRow}>
          <View style={styles.actionCell}>
            <Button label={extra.mode === 'daily' ? 'Practise' : 'Again'} onPress={again} />
          </View>
          <View style={styles.actionCell}>
            <Button
              disabled={card.busy}
              label="Share result"
              onPress={() => void card.share('Share your Clockblind result', message)}
              variant="secondary"
            />
          </View>
        </View>
        <Button label="Home" onPress={() => router.dismissTo('/')} variant="quiet" />
      </View>

      <OffscreenCard ref={cardRef}>
        <ResultCard dateLine={dateLine} label={cardLabel} score={score} visibility={visibility} />
      </OffscreenCard>
    </Screen>
  );
}

function Row({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>, filming: boolean) => {
  // useType({ filmingBoost: true }) has already applied the tablet scale and the filming boost.
  const scale = (text.body.fontSize ?? 16) / 16;
  return StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    badges: { flexDirection: 'row', gap: 8 },
    eyebrow: { ...text.eyebrow, color: theme.muted },
    scroll: { paddingBottom: 12 },
    hero: { marginTop: 12, gap: 8 },
    challenge: { ...text.heading, color: theme.text },
    compareStack: { gap: 8 },
    compareRow: { flexDirection: 'row', gap: 24 },
    compareCol: { flex: 1, gap: 2 },
    targetTime: {
      ...text.display,
      fontSize: scaleFont(filming ? 72 : 56, scale),
      lineHeight: scaleFont(filming ? 76 : 60, scale),
      color: theme.text,
    },
    time: {
      ...text.display,
      fontSize: scaleFont(filming ? 120 : 104, scale),
      lineHeight: scaleFont(filming ? 124 : 108, scale),
      color: theme.text,
    },
    miss: {
      fontFamily: text.display.fontFamily,
      fontSize: scaleFont(filming ? 48 : 36, scale),
      letterSpacing: -1,
      color: theme.text,
    },
    verdict: { ...text.title, fontSize: scaleFont(filming ? 32 : 26, scale), color: theme.text },
    grade: { marginTop: 24 },
    meter: { marginTop: 28 },
    rows: { marginTop: 24, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line, paddingTop: 12, gap: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
    rowLabel: { ...text.caption, color: theme.muted },
    rowValue: { ...text.value, color: theme.text },
    note: { ...text.caption, color: theme.accentText },
    muted: { ...text.caption, color: theme.muted },
    actions: { gap: 4, paddingTop: 8 },
    actionRow: { flexDirection: 'row', gap: 12 },
    actionCell: { flex: 1 },
  });
};
