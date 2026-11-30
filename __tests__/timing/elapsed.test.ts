import { elapsedMs } from '@/timing';

describe('elapsedMs', () => {
  it('is stop minus start', () => {
    expect(elapsedMs(1000, 11009)).toBe(10009);
  });

  it('keeps sub-millisecond precision from iOS touch timestamps', () => {
    expect(elapsedMs(83211.25, 93211.75)).toBeCloseTo(10000.5, 6);
  });

  it('works with Android whole-millisecond uptime timestamps', () => {
    expect(elapsedMs(5_400_000, 5_410_000)).toBe(10000);
  });

  it('rejects timestamps that are not finite numbers', () => {
    expect(() => elapsedMs(Number.NaN, 10)).toThrow(RangeError);
    expect(() => elapsedMs(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
