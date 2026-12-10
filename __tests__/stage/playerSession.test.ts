import { HostSession } from '@/stage/hostSession';
import { PlayerSession } from '@/stage/playerSession';
import { SYNC_SAMPLES } from '@/stage/clockSync';

import { FakeTransport, link, unlink } from './fakeTransport';

const ONE_WAY_MS = 3;
/** Long enough for any sync to finish. */
const SYNC_TIME = 2000;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(0);
});

afterEach(() => {
  jest.useRealTimers();
});

/** A real host and `n` players on the fake network; player clocks run 1000 ms behind the host's. */
async function stage(n: number) {
  const hostT = new FakeTransport(1000);
  const host = new HostSession(hostT);
  const players = Array.from({ length: n }, (_, i) => {
    const t = new FakeTransport();
    link(hostT, t, `peer${i}`, ONE_WAY_MS);
    const session = new PlayerSession(t, `P${i}`);
    session.join();
    return { t, session };
  });
  await jest.advanceTimersByTimeAsync(SYNC_TIME);
  return { hostT, host, players };
}

const pings = (t: FakeTransport) => t.sent.filter((m) => JSON.parse(m.data).t === 'ping').length;

describe('joining', () => {
  it('takes the name the host assigns and syncs to the host clock', async () => {
    const hostT = new FakeTransport(1000);
    const host = new HostSession(hostT);
    const t = new FakeTransport();
    link(hostT, t, 'peer0', ONE_WAY_MS);
    const other = new FakeTransport();
    link(hostT, other, 'peer1', ONE_WAY_MS);
    new PlayerSession(other, 'Sam').join();
    const session = new PlayerSession(t, '  Sam  ');
    expect(session.state).toBe('joining');
    session.join();
    await jest.advanceTimersByTimeAsync(SYNC_TIME);

    expect(session.state).toBe('lobby');
    expect(session.name).toBe('Sam 2');
    expect(session.syncOk).toBe(true);
    expect(session.estimate?.offsetMs).toBe(1000);
    expect(host.players().map((p) => [p.name, p.syncOk])).toEqual([
      ['Sam', true],
      ['Sam 2', true],
    ]);
  });

  it('records a rejection', async () => {
    const hostT = new FakeTransport();
    new HostSession(hostT);
    const ts = Array.from({ length: 7 }, (_, i) => {
      const t = new FakeTransport();
      link(hostT, t, `peer${i}`, ONE_WAY_MS);
      return t;
    });
    const sessions = ts.map((t, i) => new PlayerSession(t, `P${i}`));
    sessions.forEach((s) => s.join());
    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    expect(sessions[6].state).toBe('rejected');
    expect(sessions[6].rejectReason).toBe('full');
    expect(pings(ts[6])).toBe(0);
  });
});

describe('sync and the scheduled Go', () => {
  it('converts Go to the phone clock using the measured offset', async () => {
    const hostT = new FakeTransport(1000);
    new HostSession(hostT);
    const t = new FakeTransport();
    link(hostT, t, 'peer0', ONE_WAY_MS);
    const session = new PlayerSession(t, 'Ada');

    const done = session.sync();
    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    const estimate = await done;
    expect(estimate?.offsetMs).toBeCloseTo(1000, 6);
    expect(estimate?.bestRttMs).toBe(2 * ONE_WAY_MS);
    expect(pings(t)).toBe(SYNC_SAMPLES);

    hostT.send('peer0', JSON.stringify({ t: 'round', roundId: 1, targetMs: 10000, visibility: 'blind', goAtHostMs: 51000 }));
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    expect(session.state).toBe('countdown');
    expect(session.round).toEqual({ roundId: 1, targetMs: 10000, visibility: 'blind', goAtLocalMs: expect.any(Number) });
    expect(Math.abs(session.round!.goAtLocalMs - 50000)).toBeLessThanOrEqual(1);
    expect(pings(t)).toBe(SYNC_SAMPLES);
  });

  it('re-syncs before a round when the last sync is old and there is time', async () => {
    const { host, players } = await stage(2);
    const { t, session } = players[0];
    await jest.advanceTimersByTimeAsync(30001);
    const before = pings(t);

    host.startRound(10000, 'blind');
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    expect(pings(t)).toBeGreaterThan(before);
    expect(session.round).toBeNull();

    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    expect(pings(t)).toBe(before + SYNC_SAMPLES);
    expect(session.state).toBe('countdown');
    expect(session.round!.goAtLocalMs).toBeCloseTo(host.round()!.goAtHostMs - 1000, 6);
  });

  it('keeps the current offset when the last sync is recent', async () => {
    const { host, players } = await stage(2);
    const { t, session } = players[0];
    await jest.advanceTimersByTimeAsync(27000);
    const before = pings(t);
    host.startRound(10000, 'blind');
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    expect(pings(t)).toBe(before);
    expect(session.state).toBe('countdown');
  });

  it('keeps the current offset when Go is too close to re-sync', async () => {
    const hostT = new FakeTransport(1000);
    new HostSession(hostT);
    const t = new FakeTransport();
    link(hostT, t, 'peer0', ONE_WAY_MS);
    const session = new PlayerSession(t, 'Ada');
    const done = session.sync();
    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    await done;
    await jest.advanceTimersByTimeAsync(40000);
    const before = pings(t);

    const goAtHostMs = hostT.now() + ONE_WAY_MS + 1500;
    hostT.send('peer0', JSON.stringify({ t: 'round', roundId: 1, targetMs: 10000, visibility: 'blind', goAtHostMs }));
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    expect(pings(t)).toBe(before);
    expect(session.round?.goAtLocalMs).toBeCloseTo(goAtHostMs - 1000, 6);
  });

  it('reports a weak sync to the host and keeps retrying', async () => {
    const hostT = new FakeTransport(1000);
    const host = new HostSession(hostT);
    const t = new FakeTransport();
    link(hostT, t, 'peer0', 40);
    const session = new PlayerSession(t, 'Ada');
    session.join();
    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    expect(session.syncOk).toBe(false);
    expect(host.players()[0].syncOk).toBe(false);
    expect(t.sent.map((m) => JSON.parse(m.data)).filter((m) => m.t === 'sync')).toEqual([
      { t: 'sync', ok: false, bestRttMs: 80 },
    ]);

    const before = pings(t);
    await jest.advanceTimersByTimeAsync(10000);
    expect(pings(t)).toBeGreaterThan(before);
  });
});

describe('reconnecting', () => {
  it('re-syncs after a lobby reconnect so the host can start', async () => {
    const { hostT, host, players } = await stage(2);
    unlink(hostT, players[1].t, 'peer1');
    link(hostT, players[1].t, 'peer8', ONE_WAY_MS);
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS * 2);
    expect(host.players()[1]).toMatchObject({ name: 'P1', connected: true, syncOk: false });

    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    expect(host.players().map((p) => p.syncOk)).toEqual([true, true]);
    host.startRound(10000, 'blind');
    expect(host.round()).not.toBeNull();
  });

  /** Round 1 is played, then P1's app restarts: a fresh session on a clock unrelated to the old one. */
  async function restartMidMatch() {
    const { hostT, host, players } = await stage(2);
    host.startRound(10000, 'blind');
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    players[0].session.submit(10000, null);
    players[1].session.submit(10500, null);
    await jest.advanceTimersByTimeAsync(10 * ONE_WAY_MS);
    unlink(hostT, players[1].t, 'peer1');

    const t = new FakeTransport(250000);
    link(hostT, t, 'peer9', ONE_WAY_MS);
    const session = new PlayerSession(t, 'P1');
    session.join();
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS * 2);
    expect(session.playerId).toBe(host.players()[1].id);
    expect(host.players()[1].syncOk).toBe(false);
    return { hostT, host, t, session };
  }

  const sendRound = (hostT: FakeTransport, goAtHostMs: number) =>
    hostT.send('peer9', JSON.stringify({ t: 'round', roundId: 9, targetMs: 10000, visibility: 'blind', goAtHostMs }));

  it('holds a round that arrives before the first sync until the offset is known', async () => {
    const { hostT, host, session } = await restartMidMatch();
    const goAtHostMs = hostT.now() + 3000;
    sendRound(hostT, goAtHostMs);
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    expect(session.round).toBeNull();

    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    expect(host.players()[1].syncOk).toBe(true);
    expect(session.state).toBe('countdown');
    // host clock 1000 ahead of true time, this phone 250000 ahead
    expect(session.round!.goAtLocalMs).toBeCloseTo(goAtHostMs + 249000, 6);
  });

  it('sits out with no time when Go comes before the first sync can finish', async () => {
    const { hostT, t, session } = await restartMidMatch();
    sendRound(hostT, hostT.now() + 500);
    await jest.advanceTimersByTimeAsync(SYNC_TIME);
    expect(session.round).toBeNull();
    expect(session.state).not.toBe('countdown');
    expect(t.sent.map((m) => JSON.parse(m.data)).filter((m) => m.t === 'result')).toEqual([
      { t: 'result', roundId: 9, elapsedMs: null, voidReason: null },
    ]);
  });
});

describe('results', () => {
  it('sends the result and shows its own reveal', async () => {
    const { host, players } = await stage(2);
    host.startRound(10000, 'blind');
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    players[0].session.submit(10020, null);
    expect(players[0].session.state).toBe('locked');
    players[1].session.submit(null, 'too_fast');
    await jest.advanceTimersByTimeAsync(10 * ONE_WAY_MS);

    expect(players[0].session.state).toBe('revealed');
    expect(players[0].session.reveal).toEqual({
      roundId: 1,
      mine: { elapsedMs: 10020, place: 1 },
      points: 1,
      matchWinner: null,
    });
    expect(players[1].session.reveal?.mine).toEqual({ elapsedMs: null, place: null });
  });

  it('delivers a result submitted while disconnected once it reconnects', async () => {
    const { hostT, host, players } = await stage(2);
    const { t, session } = players[1];
    host.startRound(10000, 'blind');
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    players[0].session.submit(10500, null);

    unlink(hostT, t, 'peer1');
    session.submit(10000, null);
    await jest.advanceTimersByTimeAsync(5000);
    expect(host.players()[1]).toMatchObject({ connected: false, status: 'running' });

    link(hostT, t, 'peer7', ONE_WAY_MS);
    await jest.advanceTimersByTimeAsync(10 * ONE_WAY_MS);
    expect(host.players()[1]).toMatchObject({ name: 'P1', connected: true });
    expect(session.state).toBe('revealed');
    expect(session.reveal).toMatchObject({ mine: { elapsedMs: 10000, place: 1 }, points: 1 });
  });
});

describe('the stage ending', () => {
  it.each(['ended', 'removed'] as const)('ends on %s', async (how) => {
    const { host, players } = await stage(2);
    if (how === 'ended') host.end();
    else host.remove(host.players()[0].id);
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS);
    expect(players[0].session.state).toBe('ended');
    expect(players[0].session.endReason).toBe(how);
  });

  it('notifies subscribers', async () => {
    const hostT = new FakeTransport();
    new HostSession(hostT);
    const t = new FakeTransport();
    link(hostT, t, 'peer0', ONE_WAY_MS);
    const session = new PlayerSession(t, 'Ada');
    const cb = jest.fn();
    const off = session.subscribe(cb);
    session.join();
    await jest.advanceTimersByTimeAsync(ONE_WAY_MS * 2);
    expect(cb).toHaveBeenCalled();
    off();
  });
});
