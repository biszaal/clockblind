import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, Text, View, type HostInstance } from 'react-native';

import {
  formatHundredths,
  formatSignedHundredths,
  isValidTargetMs,
  parseVisibility,
  scoreRound,
  type Visibility,
} from '@/timing';
import { OffscreenCard, ResultCard } from '@/share/ShareCard';
import { useShareCard } from '@/share/useShareCard';
import { BadLink } from '@/ui/BadLink';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { GradePill } from '@/ui/GradePill';
import { DIRECTION_LABEL, VISIBILITY_LABEL } from '@/ui/labels';
import { MissMeter } from '@/ui/MissMeter';
import { Screen } from '@/ui/Screen';
import { useTheme, type Palette } from '@/ui/theme';
import { type } from '@/ui/type';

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
  const styles = makeStyles(theme);
  const score = scoreRound(elapsedMs, targetMs);
  const time = formatHundredths(elapsedMs);
  const target = formatHundredths(targetMs);

  const title =
    extra.mode === 'daily' ? (extra.dailyNumber === null ? 'Daily' : `Daily #${extra.dailyNumber}`) : 'Solo';
  const cardRef = useRef<HostInstance>(null);
  const card = useShareCard(cardRef);
  const cardLabel =
    extra.mode === 'daily' ? (extra.counted ? title : `${title} · Practice`) : 'Solo';
  const again =
    extra.mode === 'daily'
      ? () => router.replace('/daily')
      : () => router.replace({ pathname: '/round', params: { targetMs: String(targetMs), visibility } });

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{title}</Text>
        <View style={styles.badges}>
          {extra.mode === 'daily' && !extra.counted ? <Badge label="Practice" /> : null}
          <Badge label={VISIBILITY_LABEL[visibility]} />
        </View>
      </View>

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Stopped at</Text>
        <Text
          accessibilityLabel={`Stopped at ${time} seconds`}
          adjustsFontSizeToFit
          allowFontScaling={false}
          numberOfLines={1}
          style={styles.time}>
          {time}
        </Text>
        <View style={styles.errorRow}>
          <Text style={styles.error}>{formatSignedHundredths(score.errorHundredths)} s</Text>
          <Text style={styles.errorText}>
            {score.direction === 'exact' ? 'Dead on' : DIRECTION_LABEL[score.direction]}, target {target}
          </Text>
        </View>
      </View>

      <View style={styles.grade}>
        <GradePill grade={score.grade} />
      </View>

      <View style={styles.meter}>
        <MissMeter errorHundredths={score.errorHundredths} />
      </View>

      <View style={styles.rows}>
        {extra.mode === 'solo' ? (
          <>
            <Row label={`Best, ${target} ${VISIBILITY_LABEL[visibility]}`} styles={styles} value={formatHundredths(extra.bestMs)} />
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

      <View style={styles.actions}>
        <View style={styles.actionRow}>
          <View style={styles.actionCell}>
            <Button label={extra.mode === 'daily' ? 'Practise' : 'Again'} onPress={again} />
          </View>
          <View style={styles.actionCell}>
            <Button
              disabled={card.busy}
              label="Share"
              onPress={() => void card.share('Share your Clockblind result', extra.mode === 'daily' ? 'daily' : 'solo')}
              variant="secondary"
            />
          </View>
        </View>
        <Button label="Home" onPress={() => router.dismissTo('/')} variant="quiet" />
      </View>

      <OffscreenCard ref={cardRef}>
        <ResultCard label={cardLabel} score={score} visibility={visibility} />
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

const makeStyles = (theme: Palette) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    badges: { flexDirection: 'row', gap: 8 },
    eyebrow: { ...type.eyebrow, color: theme.muted },
    hero: { marginTop: 36, gap: 8 },
    time: { ...type.display, fontSize: 104, lineHeight: 108, color: theme.text },
    errorRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
    error: { ...type.value, fontSize: 20, color: theme.text },
    errorText: { ...type.body, color: theme.muted },
    grade: { marginTop: 24 },
    meter: { marginTop: 28 },
    rows: { marginTop: 24, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line, paddingTop: 12, gap: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
    rowLabel: { ...type.caption, color: theme.muted },
    rowValue: { ...type.value, color: theme.text },
    note: { ...type.caption, color: theme.accentText },
    muted: { ...type.caption, color: theme.muted },
    actions: { marginTop: 'auto', gap: 4 },
    actionRow: { flexDirection: 'row', gap: 12 },
    actionCell: { flex: 1 },
  });
