import { gapMs, handlerDelayMs, summarizeGaps } from '@/timing';

describe('gapMs', () => {
  it('is perf elapsed minus native elapsed (positive when perf ran long)', () => {
    expect(gapMs(10000, 10003)).toBe(3);
    expect(gapMs(10000, 9998)).toBe(-2);
  });
});

describe('handlerDelayMs', () => {
  it('returns how long after the touch the handler ran when the clocks share a base', () => {
    expect(handlerDelayMs(120_004.5, 120_000)).toBeCloseTo(4.5, 6);
    expect(handlerDelayMs(120_210, 120_000)).toBe(210);
  });

  it('tolerates the touch landing up to 1 ms "after" the handler from whole-ms rounding', () => {
    expect(handlerDelayMs(120_000.2, 120_001)).toBeCloseTo(-0.8, 6);
  });

  it('returns null instead of guessing when the clocks clearly differ', () => {
    expect(handlerDelayMs(1_500, 9_000_000)).toBeNull();
    expect(handlerDelayMs(9_000_000, 1_500)).toBeNull();
    expect(handlerDelayMs(Number.NaN, 1_500)).toBeNull();
  });
});

describe('summarizeGaps', () => {
  it('returns null with no runs', () => {
    expect(summarizeGaps([])).toBeNull();
  });

  it('reports the median and worst absolute gap', () => {
    expect(summarizeGaps([1, -3, 2])).toEqual({ count: 3, medianAbsMs: 2, worstAbsMs: 3 });
  });

  it('averages the two middle values for an even count', () => {
    expect(summarizeGaps([1, 2, -4, 10])).toEqual({ count: 4, medianAbsMs: 3, worstAbsMs: 10 });
  });
});
