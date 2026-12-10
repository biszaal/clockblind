import type { RankedResult } from '@/party';
import { formatHundredths, formatSignedHundredths, formatSignedMs, type RoundScore, type Visibility } from '@/timing';
import { GRADE_LABEL, challengeLine } from '@/ui/labels';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export { challengeLine };

/** "+0.04 s late on 8.37", "−0.06 s early on 10.00" or "Dead on 10.00". */
export function cardErrorLine(score: RoundScore): string {
  const target = formatHundredths(score.targetMs);
  if (score.direction === 'exact') {
    return `Dead on ${target}`;
  }
  return `${formatSignedHundredths(score.errorHundredths)} s ${score.direction} on ${target}`;
}

/** The challenge at the bottom of the card, in the mode that was played. */
export function cardTagline(visibility: Visibility, targetMs: number): string {
  const target = formatHundredths(targetMs);
  switch (visibility) {
    case 'blind':
      return `Can you stop ${target} without looking?`;
    case 'peek':
      return `Can you stop ${target} after a 3 s peek?`;
    case 'visible':
      return `Can you stop at exactly ${target}?`;
  }
}

/** Displayed miss in whole milliseconds, so it agrees with the grade. 0.04 s is 40 ms. */
export function missMs(score: RoundScore): number {
  return score.errorHundredths * 10;
}

/** "+40 ms", "−60 ms" or "0 ms". Uses the same minus sign as the rest of the app. */
export function missLine(score: RoundScore): string {
  const ms = missMs(score);
  if (ms === 0) {
    return '0 ms';
  }
  return `${ms > 0 ? '+' : '−'}${Math.abs(ms)} ms`;
}

/** Short line under the score: "Dead on." or "Late. Excellent." */
export function verdictLine(score: RoundScore): string {
  if (score.grade === 'dead-on') {
    return 'Dead on.';
  }
  const way = score.direction === 'early' ? 'Early' : 'Late';
  return `${way}. ${GRADE_LABEL[score.grade]}.`;
}

/** UTC date, en-GB order, so a daily card matches the UTC day and tests stay stable. */
export function formatShareDate(date: Date): string {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function shareDateLine(date: Date, dailyNumber: number | null, practice: boolean): string {
  const when = formatShareDate(date);
  if (dailyNumber === null) {
    return when;
  }
  return `Daily #${dailyNumber}${practice ? ' · Practice' : ''} · ${when}`;
}

/** Plain-text fallback when the picture card cannot be shared. No URL unless one is set. */
export function resultShareText(input: {
  score: RoundScore;
  visibility: Visibility;
  dailyNumber: number | null;
  practice: boolean;
  date: Date;
  storeUrl: string;
}): string {
  const target = formatHundredths(input.score.targetMs);
  const actual = formatHundredths(input.score.elapsedMs);
  const lines = [
    'Clockblind',
    challengeLine(input.visibility, input.score.targetMs),
    `${actual} on ${target}. ${missLine(input.score)}. ${verdictLine(input.score)}`,
    shareDateLine(input.date, input.dailyNumber, input.practice),
  ];
  const url = input.storeUrl.trim();
  if (url !== '') {
    lines.push(url);
  }
  return lines.join('\n');
}

/** Party fallback. Names are included only because the group chose to share. */
export function partyShareText(input: {
  ranked: RankedResult[];
  targetMs: number;
  visibility: Visibility;
  date: Date;
  storeUrl: string;
}): string {
  const lines = [
    'Clockblind',
    challengeLine(input.visibility, input.targetMs),
    formatShareDate(input.date),
  ];
  for (const entry of input.ranked) {
    if (entry.elapsedMs === null || entry.errorMs === null || entry.place === null) {
      lines.push(`${entry.name}. No time`);
      continue;
    }
    lines.push(
      `${entry.place}. ${entry.name}. ${formatHundredths(entry.elapsedMs)}. ${formatSignedMs(entry.errorMs)} s`,
    );
  }
  const url = input.storeUrl.trim();
  if (url !== '') {
    lines.push(url);
  }
  return lines.join('\n');
}
