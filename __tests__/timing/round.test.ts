import { MIN_ELAPSED_MS, initialRound, roundReducer, type RoundState } from '@/timing';

const running = (startTs = 1000): RoundState => ({ status: 'running', startTs });

describe('roundReducer', () => {
  it('starts on the first press', () => {
    expect(roundReducer(initialRound, { type: 'press', ts: 1000 })).toEqual(running(1000));
  });

  it('stops on the second press with whole-ms elapsed from touch timestamps', () => {
    expect(roundReducer(running(1000.4), { type: 'press', ts: 11009.9 })).toEqual({
      status: 'stopped',
      elapsedMs: 10009,
    });
  });

  it('voids a stop under 300 ms (a quick double tap)', () => {
    expect(roundReducer(running(1000), { type: 'press', ts: 1000 + MIN_ELAPSED_MS - 1 })).toEqual({
      status: 'voided',
      reason: 'too_fast',
    });
  });

  it('accepts exactly 300 ms', () => {
    expect(roundReducer(running(1000), { type: 'press', ts: 1300 })).toEqual({ status: 'stopped', elapsedMs: 300 });
  });

  it('voids when the app leaves the foreground mid-run', () => {
    expect(roundReducer(running(), { type: 'background' })).toEqual({ status: 'voided', reason: 'background' });
  });

  it('voids on a second touch mid-run', () => {
    expect(roundReducer(running(), { type: 'second_touch' })).toEqual({ status: 'voided', reason: 'second_touch' });
  });

  it('ignores background and second touches when not running', () => {
    expect(roundReducer(initialRound, { type: 'background' })).toBe(initialRound);
    expect(roundReducer(initialRound, { type: 'second_touch' })).toBe(initialRound);
    const stopped: RoundState = { status: 'stopped', elapsedMs: 10000 };
    expect(roundReducer(stopped, { type: 'background' })).toBe(stopped);
  });

  it('ignores presses after a result so a stray tap cannot change it', () => {
    const stopped: RoundState = { status: 'stopped', elapsedMs: 10000 };
    expect(roundReducer(stopped, { type: 'press', ts: 99999 })).toBe(stopped);
  });

  it('starts a fresh run from a void', () => {
    const voided: RoundState = { status: 'voided', reason: 'too_fast' };
    expect(roundReducer(voided, { type: 'press', ts: 5000 })).toEqual(running(5000));
  });

  it('resets to idle', () => {
    expect(roundReducer(running(), { type: 'reset' })).toEqual(initialRound);
  });
});
