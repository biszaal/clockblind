import {
  directionOf,
  displayErrorHundredths,
  errorMs,
  formatSignedHundredths,
  gradeOf,
  scoreRound,
  toWholeMs,
} from '@/timing';

describe('toWholeMs', () => {
  it('truncates to whole milliseconds, like the display does', () => {
    expect(toWholeMs(10009.7)).toBe(10009);
    expect(toWholeMs(10000)).toBe(10000);
  });

  it('ignores floating-point noise from iOS timestamps', () => {
    expect(toWholeMs(1024.0836 * 1000 - 1014.0836 * 1000)).toBe(10000);
  });
});

describe('errorMs', () => {
  it('is signed: negative is early, positive is late', () => {
    expect(errorMs(9960, 10000)).toBe(-40);
    expect(errorMs(10009, 10000)).toBe(9);
  });
});

describe('displayErrorHundredths', () => {
  it('compares what the player sees: truncated display minus target', () => {
    expect(displayErrorHundredths(10009, 10000)).toBe(0); // shows 10.00
    expect(displayErrorHundredths(9999, 10000)).toBe(-1); // shows 9.99
    expect(displayErrorHundredths(10059, 10000)).toBe(5); // shows 10.05
  });
});

describe('directionOf', () => {
  it('names the direction from the displayed error', () => {
    expect(directionOf(-3)).toBe('early');
    expect(directionOf(4)).toBe('late');
    expect(directionOf(0)).toBe('exact');
  });
});

describe('gradeOf (bands from the handoff, on the displayed error)', () => {
  it.each([
    [0, 'dead-on'],
    [1, 'excellent'],
    [-5, 'excellent'],
    [6, 'good'],
    [-10, 'good'],
    [11, 'close'],
    [25, 'close'],
    [-26, 'off'],
    [400, 'off'],
  ] as const)('%i hundredths is %s', (hundredths, grade) => {
    expect(gradeOf(hundredths)).toBe(grade);
  });
});

describe('scoreRound', () => {
  it('scores a 10,009 ms stop on a 10.00 target as dead on', () => {
    expect(scoreRound(10009, 10000)).toEqual({
      elapsedMs: 10009,
      targetMs: 10000,
      errorMs: 9,
      errorHundredths: 0,
      direction: 'exact',
      grade: 'dead-on',
    });
  });

  it('scores an early stop', () => {
    expect(scoreRound(9940, 10000)).toMatchObject({ errorHundredths: -6, direction: 'early', grade: 'good' });
  });
});

describe('formatSignedHundredths', () => {
  it('shows a sign and two decimals', () => {
    expect(formatSignedHundredths(4)).toBe('+0.04');
    expect(formatSignedHundredths(-123)).toBe('−1.23');
    expect(formatSignedHundredths(0)).toBe('0.00');
  });
});
