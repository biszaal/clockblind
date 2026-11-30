import { formatHundredths, formatSignedHundredths, type RoundScore, type Visibility } from '@/timing';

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
