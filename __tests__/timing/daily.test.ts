import { addDays, dailyNumber, dailyTargetMs, streakLength, utcDateKey } from '@/timing';

describe('utcDateKey', () => {
  it('uses the UTC calendar date, not the local one', () => {
    // 23:30 on 25 Nov in New York is already 26 Nov in UTC.
    expect(utcDateKey(new Date('2026-11-26T04:30:00Z'))).toBe('2026-11-26');
    expect(utcDateKey(new Date('2026-11-25T23:59:59Z'))).toBe('2026-11-25');
  });
});

describe('addDays', () => {
  it('moves across month, year and leap-day boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
});

describe('dailyTargetMs', () => {
  it('gives the same target for the same date on every run (golden values)', () => {
    // If these change, phones on different app versions would disagree on the daily target.
    expect(dailyTargetMs('2026-11-25')).toBe(9210);
    expect(dailyTargetMs('2026-11-26')).toBe(14730);
    expect(dailyTargetMs('2026-12-14')).toBe(5930);
    expect(dailyTargetMs('2028-02-29')).toBe(8950);
  });

  it('is always 3.00–15.00 s in whole hundredths', () => {
    for (let i = 0; i < 400; i++) {
      const ms = dailyTargetMs(addDays('2026-11-25', i));
      expect(ms).toBeGreaterThanOrEqual(3000);
      expect(ms).toBeLessThanOrEqual(15000);
      expect(ms % 10).toBe(0);
    }
  });

  it('never repeats on two days in a row (ten years checked)', () => {
    let previous = dailyTargetMs('2026-11-24');
    for (let i = 0; i < 3700; i++) {
      const today = dailyTargetMs(addDays('2026-11-25', i));
      expect(today).not.toBe(previous);
      previous = today;
    }
  });

  it('rerolls the one day whose raw seed collides with the day before', () => {
    expect(dailyTargetMs('2027-09-25')).not.toBe(dailyTargetMs('2027-09-24'));
  });
});

describe('dailyNumber', () => {
  it('counts from #1 on the start date', () => {
    expect(dailyNumber('2026-11-25', '2026-11-25')).toBe(1);
    expect(dailyNumber('2026-11-26', '2026-11-25')).toBe(2);
    expect(dailyNumber('2027-11-25', '2026-11-25')).toBe(366);
  });

  it('has no number before the start date', () => {
    expect(dailyNumber('2026-11-24', '2026-11-25')).toBeNull();
  });
});

describe('streakLength', () => {
  const today = '2026-11-25';

  it('counts consecutive counted days ending today', () => {
    expect(streakLength(['2026-11-23', '2026-11-24', '2026-11-25'], today)).toBe(3);
  });

  it('stays alive through today if yesterday was played', () => {
    expect(streakLength(['2026-11-23', '2026-11-24'], today)).toBe(2);
  });

  it('is broken by a missed day', () => {
    expect(streakLength(['2026-11-22', '2026-11-23'], today)).toBe(0);
    expect(streakLength(['2026-11-21', '2026-11-23', '2026-11-24', '2026-11-25'], today)).toBe(3);
  });

  it('is 0 with no plays', () => {
    expect(streakLength([], today)).toBe(0);
  });
});
