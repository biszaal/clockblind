import { isValidTargetMs, parseTargetInput, parseVisibility } from '@/timing';

describe('parseTargetInput', () => {
  it.each([
    ['7', 7000],
    ['7.5', 7500],
    ['7.25', 7250],
    ['1.00', 1000],
    ['15', 15000],
    [' 12.05 ', 12050],
    ['8,40', 8400], // comma decimal keyboards
  ])('reads %p as %i ms', (text, ms) => {
    expect(parseTargetInput(text)).toEqual({ ok: true, ms });
  });

  it.each(['', 'abc', '7.255', '-3', '1e3', '.5'])('rejects %p as not a time', (text) => {
    expect(parseTargetInput(text)).toMatchObject({ ok: false });
  });

  it.each(['0.99', '15.01', '60', '75'])('rejects %p as out of range', (text) => {
    expect(parseTargetInput(text)).toEqual({ ok: false, error: 'Pick between 1.00 and 15.00 seconds.' });
  });
});

describe('isValidTargetMs', () => {
  it('accepts whole hundredths between 1.00 and 15.00 s', () => {
    expect(isValidTargetMs(10000)).toBe(true);
    expect(isValidTargetMs(1000)).toBe(true);
    expect(isValidTargetMs(15000)).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isValidTargetMs(999)).toBe(false);
    expect(isValidTargetMs(15010)).toBe(false);
    expect(isValidTargetMs(60000)).toBe(false);
    expect(isValidTargetMs(10005)).toBe(false);
    expect(isValidTargetMs(Number.NaN)).toBe(false);
  });
});

describe('parseVisibility', () => {
  it('accepts the three modes and rejects the rest', () => {
    expect(parseVisibility('visible')).toBe('visible');
    expect(parseVisibility('peek')).toBe('peek');
    expect(parseVisibility('blind')).toBe('blind');
    expect(parseVisibility('Blind')).toBeNull();
    expect(parseVisibility(undefined)).toBeNull();
  });
});
