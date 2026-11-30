import { formatHundredths, formatSignedMs } from '@/timing';

describe('formatSignedMs', () => {
  it('shows a whole-ms error as signed seconds with three decimals', () => {
    expect(formatSignedMs(9)).toBe('+0.009');
    expect(formatSignedMs(-120)).toBe('−0.120');
    expect(formatSignedMs(1234)).toBe('+1.234');
    expect(formatSignedMs(0)).toBe('0.000');
  });
});

describe('formatHundredths', () => {
  it('truncates like a stopwatch instead of rounding', () => {
    expect(formatHundredths(10009)).toBe('10.00');
    expect(formatHundredths(9999)).toBe('9.99');
    expect(formatHundredths(10019.9)).toBe('10.01');
  });

  it('always shows two decimals', () => {
    expect(formatHundredths(0)).toBe('0.00');
    expect(formatHundredths(1000)).toBe('1.00');
    expect(formatHundredths(5070)).toBe('5.07');
    expect(formatHundredths(61234)).toBe('61.23');
  });

  it('does not lose a hundredth to floating-point subtraction noise', () => {
    // iOS reports UITouch.timestamp (seconds) x 1000. A true 10 s gap between
    // 1014.0836 s and 1024.0836 s subtracts to 9999.999999999884 in doubles;
    // a stopwatch must still show 10.00, not 9.99.
    const start = 1014.0836 * 1000;
    const stop = 1024.0836 * 1000;
    expect(stop - start).toBeLessThan(10000);
    expect(formatHundredths(stop - start)).toBe('10.00');
  });

  it('shows 0.00 for negative or non-finite input rather than garbage', () => {
    expect(formatHundredths(-5)).toBe('0.00');
    expect(formatHundredths(Number.NaN)).toBe('0.00');
  });
});
