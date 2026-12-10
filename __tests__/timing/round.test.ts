import { MIN_ELAPSED_MS, initialRound, roundReducer, stagePressEvents, type RoundEvent, type RoundState } from '@/timing';

const play = (state: RoundState, events: RoundEvent[]) => events.reduce(roundReducer, state);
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

  describe('scheduled start (Stage)', () => {
    it('an armed round ignores presses before Go', () => {
      const armed = roundReducer(initialRound, { type: 'arm', goTs: 5000 });
      expect(roundReducer(armed, { type: 'press', ts: 4990 })).toBe(armed);
    });

    it('Go starts the clock at the scheduled time, not when it is dispatched', () => {
      const running = roundReducer(roundReducer(initialRound, { type: 'arm', goTs: 5000 }), { type: 'go' });
      expect(running).toEqual({ status: 'running', startTs: 5000 });
      expect(roundReducer(running, { type: 'press', ts: 15009.6 })).toEqual({ status: 'stopped', elapsedMs: 10009 });
    });

    it('a stop under 300 ms after Go is too fast', () => {
      const running = roundReducer(roundReducer(initialRound, { type: 'arm', goTs: 5000 }), { type: 'go' });
      expect(roundReducer(running, { type: 'press', ts: 5200 })).toEqual({ status: 'voided', reason: 'too_fast' });
    });

    it('leaving the app during the countdown voids', () => {
      const armed = roundReducer(initialRound, { type: 'arm', goTs: 5000 });
      expect(roundReducer(armed, { type: 'background' })).toEqual({ status: 'voided', reason: 'background' });
    });

    it('a second touch during the countdown voids', () => {
      const armed = roundReducer(initialRound, { type: 'arm', goTs: 5000 });
      expect(roundReducer(armed, { type: 'second_touch' })).toEqual({ status: 'voided', reason: 'second_touch' });
    });

    it('arm only applies from idle, and go only from armed', () => {
      const live = running(1000);
      expect(roundReducer(live, { type: 'arm', goTs: 5000 })).toBe(live);
      expect(roundReducer(initialRound, { type: 'go' })).toBe(initialRound);
      expect(roundReducer(live, { type: 'go' })).toBe(live);
    });

    describe('a stage tap is judged by its own timestamp, not by when JS runs', () => {
      const armed = roundReducer(initialRound, { type: 'arm', goTs: 5000 });
      const live = roundReducer(armed, { type: 'go' });

      it('a tap stamped before Go does nothing, even if the go tick already ran', () => {
        expect(stagePressEvents(armed, 5000, 4990)).toEqual([]);
        expect(stagePressEvents(live, 5000, 4990)).toEqual([]);
        expect(play(live, stagePressEvents(live, 5000, 4990))).toBe(live);
      });

      it('a tap stamped after Go, delivered before the go tick, goes then voids as too fast', () => {
        const events = stagePressEvents(armed, 5000, 5100);
        expect(events).toEqual([{ type: 'go' }, { type: 'press', ts: 5100 }]);
        expect(play(armed, events)).toEqual({ status: 'voided', reason: 'too_fast' });
      });

      it('a late tap while still armed goes then stops with the right elapsed', () => {
        expect(play(armed, stagePressEvents(armed, 5000, 15009.6))).toEqual({ status: 'stopped', elapsedMs: 10009 });
      });

      it('a tap exactly at Go counts and is too fast', () => {
        expect(play(armed, stagePressEvents(armed, 5000, 5000))).toEqual({ status: 'voided', reason: 'too_fast' });
      });

      it('a normal stop while running just presses', () => {
        expect(stagePressEvents(live, 5000, 9000)).toEqual([{ type: 'press', ts: 9000 }]);
      });

      it('never starts or retries: voided, stopped and idle ignore taps', () => {
        expect(stagePressEvents({ status: 'voided', reason: 'too_fast' }, 5000, 9000)).toEqual([]);
        expect(stagePressEvents({ status: 'stopped', elapsedMs: 4000 }, 5000, 9000)).toEqual([]);
        expect(stagePressEvents(initialRound, 5000, 9000)).toEqual([]);
      });
    });

    // Stage gives no retry: RoundStage with goAtTs never dispatches a press-to-start,
    // so the reducer keeps today's "a void can start a fresh run" rule unchanged.
  });
});
