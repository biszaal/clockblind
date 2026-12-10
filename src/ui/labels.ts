import { formatHundredths, type Direction, type Grade, type Visibility, type VoidReason } from '@/timing';

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  visible: 'Visible',
  peek: 'Peek',
  blind: 'Blind',
};

export const VISIBILITY_HINT: Record<Visibility, string> = {
  visible: 'See the clock the whole time.',
  peek: 'See it for the first 3 s, then it hides.',
  blind: 'Never see it until the result.',
};

export const GRADE_LABEL: Record<Grade, string> = {
  'dead-on': 'Dead on',
  excellent: 'Excellent',
  good: 'Good',
  close: 'Close',
  off: 'Off',
};

export const GRADE_DETAIL: Record<Grade, string> = {
  'dead-on': 'on the target',
  excellent: 'within 0.05 s',
  good: 'within 0.10 s',
  close: 'within 0.25 s',
  off: 'over 0.25 s out',
};

export const DIRECTION_LABEL: Record<Direction, string> = {
  early: 'Early',
  late: 'Late',
  exact: 'Exact',
};

/** The one-line challenge. Blind 10.00 is the one on Home. */
export function challengeLine(visibility: Visibility, targetMs: number): string {
  return `Stop it on exactly ${formatHundredths(targetMs)}. ${VISIBILITY_LABEL[visibility]}.`;
}

export const VOID_DETAIL: Record<VoidReason, string> = {
  too_fast: 'That stop came in under 0.30 s.',
  background: 'The app left the screen during the run.',
  second_touch: 'A second finger touched the screen.',
};
