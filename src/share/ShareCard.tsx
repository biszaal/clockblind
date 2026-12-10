import type { ReactNode, Ref } from 'react';
import { PixelRatio, StyleSheet, Text, View, type HostInstance } from 'react-native';

import { STORE_URL } from '@/config';
import type { RankedResult } from '@/party';
import { formatHundredths, formatSignedMs, type RoundScore, type Visibility } from '@/timing';
import { fonts } from '@/ui/fonts';
import { GRADE_DETAIL, GRADE_LABEL, VISIBILITY_LABEL } from '@/ui/labels';
import { Mark } from '@/ui/Mark';
import { dark as palette } from '@/ui/theme';

import { cardErrorLine, cardTagline, challengeLine, missLine, verdictLine } from './cardText';

/** Output size of the shared PNG: 1080 × 1920 (9:16). */
export const CARD_WIDTH_PX = 1080;
export const CARD_HEIGHT_PX = 1920;

// Lay the card out in dp so that dp × pixel ratio is exactly 1080 px wide: the
// capture is then pixel-exact on every phone. All sizes below are in "card
// units", where the card is 360 units wide.
const CARD_WIDTH_DP = CARD_WIDTH_PX / PixelRatio.get();
const u = CARD_WIDTH_DP / 360;

/**
 * Off-screen host for a share card. It is mounted outside the visible area so
 * players never see it; react-native-view-shot captures the inner view.
 */
export function OffscreenCard({ children, ref }: { children: ReactNode; ref: Ref<HostInstance> }) {
  return (
    <View collapsable={false} pointerEvents="none" style={styles.offscreen}>
      <View collapsable={false} ref={ref} style={styles.card}>
        {children}
      </View>
    </View>
  );
}

function CardHeader({ right }: { right: string }) {
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <Mark accent={palette.accent} color={palette.text} ground={palette.ground} size={30 * u} />
        <Text allowFontScaling={false} style={styles.wordmark}>
          Clockblind
        </Text>
      </View>
      <Text allowFontScaling={false} style={styles.headerRight}>
        {right.toUpperCase()}
      </Text>
    </View>
  );
}

function CardFooter({ tagline, dateLine }: { tagline: string; dateLine?: string }) {
  return (
    <View style={styles.footer}>
      <Text allowFontScaling={false} style={styles.tagline}>
        {tagline}
      </Text>
      {dateLine ? (
        <Text allowFontScaling={false} style={styles.brandLine}>
          {dateLine}
        </Text>
      ) : null}
      <Text allowFontScaling={false} style={styles.brandLine}>
        {STORE_URL ? STORE_URL : 'CLOCKBLIND · iOS AND ANDROID'}
      </Text>
    </View>
  );
}

function CardMeter({ errorHundredths }: { errorHundredths: number }) {
  const clamped = Math.max(-25, Math.min(25, errorHundredths));
  return (
    <View style={styles.meter}>
      <View style={styles.meterLine} />
      <View style={[styles.meterTick, styles.meterEnd, { left: 0 }]} />
      <View style={[styles.meterTick, styles.meterCentre, { left: '50%' }]} />
      <View style={[styles.meterTick, styles.meterEnd, { right: 0 }]} />
      <View style={[styles.meterDot, { left: `${50 + clamped * 2}%` }]} />
    </View>
  );
}

type ResultCardProps = {
  score: RoundScore;
  visibility: Visibility;
  /** Top-right label: "Solo", "Daily #12" or "Daily #12 · Practice". */
  label: string;
  /** UTC date, and the daily number when this attempt has one. */
  dateLine: string;
};

/** Solo and daily card: big result, target, miss in ms, verdict, grade. */
export function ResultCard({ score, visibility, label, dateLine }: ResultCardProps) {
  const gradeFill = score.grade === 'dead-on' ? palette.accent : score.grade === 'excellent' ? palette.text : palette.raised;
  const gradeText = score.grade === 'dead-on' || score.grade === 'excellent' ? palette.ground : palette.text;
  return (
    <View style={styles.inner}>
      <CardHeader right={label} />
      <View style={styles.hero}>
        <Text allowFontScaling={false} style={styles.eyebrow}>
          {challengeLine(visibility, score.targetMs).toUpperCase()}
        </Text>
        <Text allowFontScaling={false} style={styles.targetLine}>
          Target {formatHundredths(score.targetMs)}
        </Text>
        <Text adjustsFontSizeToFit allowFontScaling={false} numberOfLines={1} style={styles.time}>
          {formatHundredths(score.elapsedMs)}
        </Text>
        <Text allowFontScaling={false} style={styles.miss}>
          {missLine(score)}
        </Text>
        <Text allowFontScaling={false} style={styles.verdict}>
          {verdictLine(score)}
        </Text>
        <Text allowFontScaling={false} style={styles.errorLine}>
          {cardErrorLine(score)}
        </Text>
      </View>
      <View style={styles.pills}>
        <View style={[styles.grade, { backgroundColor: gradeFill }]}>
          <Text allowFontScaling={false} style={[styles.gradeLabel, { color: gradeText }]}>
            {GRADE_LABEL[score.grade]}
          </Text>
          <Text allowFontScaling={false} style={[styles.gradeDetail, { color: gradeText }]}>
            {GRADE_DETAIL[score.grade]}
          </Text>
        </View>
        <View style={styles.badge}>
          <Text allowFontScaling={false} style={styles.badgeText}>
            {VISIBILITY_LABEL[visibility].toUpperCase()}
          </Text>
        </View>
      </View>
      <CardMeter errorHundredths={score.errorHundredths} />
      <CardFooter dateLine={dateLine} tagline={cardTagline(visibility, score.targetMs)} />
    </View>
  );
}

type PartyCardProps = { ranked: RankedResult[]; targetMs: number; visibility: Visibility };

/** Party card: the ranked list with the names players typed (shared only if they choose to). */
export function PartyCard({ ranked, targetMs, visibility }: PartyCardProps) {
  const target = formatHundredths(targetMs);
  return (
    <View style={styles.inner}>
      <CardHeader right={`Party · ${VISIBILITY_LABEL[visibility]}`} />
      <View style={styles.partyTop}>
        <Text allowFontScaling={false} style={styles.eyebrow}>
          TARGET {target}
        </Text>
        <Text allowFontScaling={false} style={styles.partyTitle}>
          Results
        </Text>
      </View>
      <View style={styles.partyList}>
        {ranked.map((entry, index) => (
          <View key={`${entry.name}-${index}`} style={styles.partyRow}>
            <View style={[styles.place, entry.place === 1 ? styles.placeFirst : null]}>
              <Text allowFontScaling={false} style={[styles.placeText, entry.place === 1 ? styles.placeTextFirst : null]}>
                {entry.place ?? '–'}
              </Text>
            </View>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.partyName}>
              {entry.name}
            </Text>
            {entry.elapsedMs === null || entry.errorMs === null ? (
              <Text allowFontScaling={false} style={styles.partyError}>
                No time
              </Text>
            ) : (
              <View style={styles.partyRight}>
                <Text allowFontScaling={false} style={styles.partyTime}>
                  {formatHundredths(entry.elapsedMs)}
                </Text>
                <Text allowFontScaling={false} style={styles.partyError}>
                  {formatSignedMs(entry.errorMs)} s
                </Text>
              </View>
            )}
          </View>
        ))}
      </View>
      <CardFooter tagline={`Can your group stop ${target}${visibility === 'blind' ? ' without looking' : ''}?`} />
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -CARD_WIDTH_DP * 3, top: 0, opacity: 1 },
  card: { width: CARD_WIDTH_DP, height: (CARD_WIDTH_DP * 16) / 9, backgroundColor: palette.ground },
  inner: { flex: 1, paddingHorizontal: 32 * u, paddingTop: 44 * u, paddingBottom: 40 * u },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 * u },
  wordmark: { fontFamily: fonts.semibold, fontSize: 19 * u, letterSpacing: -0.5 * u, color: palette.text },
  headerRight: { fontFamily: fonts.mono, fontSize: 11 * u, letterSpacing: 1.5 * u, color: palette.muted },
  hero: { marginTop: 64 * u, gap: 8 * u },
  eyebrow: { fontFamily: fonts.mono, fontSize: 11 * u, letterSpacing: 1.5 * u, color: palette.muted },
  targetLine: { fontFamily: fonts.mono, fontSize: 22 * u, color: palette.muted },
  time: {
    fontFamily: fonts.monoSemibold,
    fontSize: 104 * u,
    lineHeight: 110 * u,
    letterSpacing: -5 * u,
    color: palette.text,
  },
  miss: { fontFamily: fonts.monoSemibold, fontSize: 36 * u, letterSpacing: -1 * u, color: palette.text },
  verdict: { fontFamily: fonts.semibold, fontSize: 28 * u, letterSpacing: -0.6 * u, color: palette.text },
  errorLine: { fontFamily: fonts.mono, fontSize: 17 * u, color: palette.muted },
  pills: { marginTop: 28 * u, flexDirection: 'row', alignItems: 'center', gap: 10 * u },
  grade: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8 * u,
    paddingHorizontal: 14 * u,
    paddingVertical: 8 * u,
    borderRadius: 10 * u,
  },
  gradeLabel: { fontFamily: fonts.semibold, fontSize: 16 * u },
  gradeDetail: { fontFamily: fonts.mono, fontSize: 11 * u },
  badge: {
    paddingHorizontal: 12 * u,
    paddingVertical: 8 * u,
    borderRadius: 10 * u,
    borderWidth: Math.max(1, u),
    borderColor: palette.lineStrong,
  },
  badgeText: { fontFamily: fonts.mono, fontSize: 11 * u, letterSpacing: 1.5 * u, color: palette.text },
  meter: { marginTop: 40 * u, height: 36 * u, justifyContent: 'center' },
  meterLine: { position: 'absolute', left: 0, right: 0, height: 2 * u, backgroundColor: palette.line },
  meterTick: { position: 'absolute', width: 2 * u, marginLeft: -u, backgroundColor: palette.lineStrong },
  meterEnd: { height: 16 * u, marginLeft: 0 },
  meterCentre: { height: 28 * u, backgroundColor: palette.text },
  meterDot: {
    position: 'absolute',
    width: 20 * u,
    height: 20 * u,
    borderRadius: 10 * u,
    marginLeft: -10 * u,
    backgroundColor: palette.accent,
  },
  footer: {
    marginTop: 'auto',
    gap: 10 * u,
    paddingTop: 22 * u,
    borderTopWidth: Math.max(1, u),
    borderColor: palette.line,
  },
  tagline: { fontFamily: fonts.semibold, fontSize: 22 * u, lineHeight: 28 * u, letterSpacing: -0.4 * u, color: palette.text },
  brandLine: { fontFamily: fonts.mono, fontSize: 11 * u, letterSpacing: 1.2 * u, color: palette.muted },
  partyTop: { marginTop: 64 * u, gap: 8 * u },
  partyTitle: { fontFamily: fonts.semibold, fontSize: 40 * u, letterSpacing: -1 * u, color: palette.text },
  partyList: { marginTop: 20 * u, borderTopWidth: Math.max(1, u), borderColor: palette.line },
  partyRow: {
    minHeight: 58 * u,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * u,
    borderBottomWidth: Math.max(1, u),
    borderColor: palette.line,
  },
  place: {
    width: 30 * u,
    height: 30 * u,
    borderRadius: 15 * u,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: Math.max(1, u),
    borderColor: palette.lineStrong,
  },
  placeFirst: { backgroundColor: palette.accent, borderColor: palette.accent },
  placeText: { fontFamily: fonts.mono, fontSize: 13 * u, color: palette.text },
  placeTextFirst: { color: palette.ground },
  partyName: { flex: 1, fontFamily: fonts.semibold, fontSize: 18 * u, color: palette.text },
  partyRight: { alignItems: 'flex-end', gap: 2 * u },
  partyTime: { fontFamily: fonts.mono, fontSize: 19 * u, color: palette.text },
  partyError: { fontFamily: fonts.mono, fontSize: 12 * u, color: palette.muted },
});
