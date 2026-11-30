import { randomTargetMs } from '@/timing';

describe('randomTargetMs', () => {
  it('maps the random source onto 3.00–15.00 s in whole hundredths', () => {
    expect(randomTargetMs(() => 0)).toBe(3000);
    expect(randomTargetMs(() => 0.999999)).toBe(15000);
    expect(randomTargetMs(() => 0.5)).toBe(9000);
  });

  it('never returns the excluded target', () => {
    const values = [0.5, 0.5, 0.25];
    let i = 0;
    const rng = () => values[i++];
    // 0.5 maps to 9.00, which is excluded twice, so the third draw (0.25 → 6.00) is used.
    expect(randomTargetMs(rng, 9000)).toBe(6000);
  });
});
