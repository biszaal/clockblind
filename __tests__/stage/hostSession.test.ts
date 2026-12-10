import { AppState } from 'react-native';

import { COUNTDOWN_MS, HostSession, RESULT_GRACE_MS } from '@/stage/hostSession';
import { PROTOCOL_VERSION } from '@/stage/protocol';

import { FakeTransport } from './fakeTransport';

const TARGET = 10000;
const TIMEOUT = COUNTDOWN_MS + TARGET + RESULT_GRACE_MS;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(100000);
});

afterEach(() => {
  jest.useRealTimers();
});

function hello(t: FakeTransport, peer: string, name: string, v = PROTOCOL_VERSION) {
  t.peer(peer, true);
  t.receive(peer, { t: 'hello', v, name });
}

function join(t: FakeTransport, peer: string, name: string, syncOk = true) {
  hello(t, peer, name);
  t.receive(peer, { t: 'sync', ok: syncOk, bestRttMs: 5 });
}

/** A host with one player per name, on peers peer0, peer1, … */
function lobby(names: string[]) {
  const t = new FakeTransport();
  const host = new HostSession(t);
  names.forEach((name, i) => join(t, `peer${i}`, name));
  return { t, host };
}

function result(t: FakeTransport, peer: string, roundId: number, elapsedMs: number | null) {
  t.receive(peer, {
    t: 'result',
    roundId,
    elapsedMs,
    voidReason: elapsedMs === null ? 'background' : null,
  });
}

const rounds = (t: FakeTransport, peer: string) => t.to(peer).filter((m) => m.t === 'round');
const statuses = (host: HostSession) => host.players().map((p) => p.status);
const idOf = (host: HostSession, name: string) => host.players().find((p) => p.name === name)!.id;

describe('clock sync replies', () => {
  it('answers a ping with the native receive stamp as t1 and its send time as t3', () => {
    const t = new FakeTransport(500);
    new HostSession(t);
    t.peer('peer0', true);
    t.receive('peer0', { t: 'ping', t0: 42 }, 99999.5);
    expect(t.last('peer0')).toEqual({ t: 'pong', t0: 42, t1: 99999.5, t3: 100500 });
  });
});

describe('joining', () => {
  it('makes duplicate names unique', () => {
    const { t, host } = lobby(['Sam', ' Sam ']);
    expect(t.last('peer0')).toMatchObject({ t: 'welcome', name: 'Sam' });
    expect(t.last('peer1')).toMatchObject({ t: 'welcome', name: 'Sam 2' });
    hello(t, 'peer2', 'Sam');
    expect(t.last('peer2')).toMatchObject({ t: 'welcome', name: 'Sam 3' });
    expect(host.players().map((p) => p.name)).toEqual(['Sam', 'Sam 2', 'Sam 3']);
    expect(new Set(host.players().map((p) => p.id)).size).toBe(3);
  });

  it('keeps a numbered name within 16 characters', () => {
    const { t } = lobby(['Alexandria Smith', 'Alexandria Smith']);
    expect(t.last('peer1')).toMatchObject({ name: 'Alexandria Smi 2' });
  });

  it('rejects an old protocol version', () => {
    const t = new FakeTransport();
    const host = new HostSession(t);
    hello(t, 'peer0', 'Ada', 0);
    expect(t.last('peer0')).toEqual({ t: 'reject', reason: 'version' });
    expect(host.players()).toEqual([]);
  });

  it('rejects a seventh player', () => {
    const { t, host } = lobby(['A', 'B', 'C', 'D', 'E', 'F']);
    hello(t, 'peer6', 'G');
    expect(t.last('peer6')).toEqual({ t: 'reject', reason: 'full' });
    expect(host.players()).toHaveLength(6);
  });

  it('drops a player who disconnects in the lobby', () => {
    const { t, host } = lobby(['A', 'B']);
    t.peer('peer0', false);
    expect(host.players().map((p) => p.name)).toEqual(['B']);
  });

  it('reports each player as connected, waiting, with their last sync', () => {
    const { t, host } = lobby(['A']);
    hello(t, 'peer1', 'B');
    expect(host.players()).toEqual([
      { id: expect.any(String), name: 'A', connected: true, status: 'waiting', syncOk: true },
      { id: expect.any(String), name: 'B', connected: true, status: 'waiting', syncOk: false },
    ]);
  });
});

describe('startRound', () => {
  it('schedules Go three seconds ahead on the host clock', () => {
    const { t, host } = lobby(['A', 'B']);
    const now = t.now();
    host.startRound(TARGET, 'blind');
    for (const peer of ['peer0', 'peer1']) {
      expect(rounds(t, peer)).toEqual([
        { t: 'round', roundId: 1, targetMs: TARGET, visibility: 'blind', goAtHostMs: now + 3000 },
      ]);
    }
    expect(statuses(host)).toEqual(['running', 'running']);
    expect(host.match()?.points).toEqual({ [idOf(host, 'A')]: 0, [idOf(host, 'B')]: 0 });
  });

  it('refuses with one player', () => {
    const { t, host } = lobby(['A']);
    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer0')).toEqual([]);
    expect(host.match()).toBeNull();
  });

  it('runs with one player when minPlayers is 1', () => {
    const t = new FakeTransport();
    const host = new HostSession(t, globalThis, { minPlayers: 1 });
    join(t, 'peer0', 'A');
    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer0')).toHaveLength(1);
    result(t, 'peer0', 1, null);
    expect(host.round()?.open).toBe(false);
  });

  it('still refuses with nobody when minPlayers is 1', () => {
    const t = new FakeTransport();
    const host = new HostSession(t, globalThis, { minPlayers: 1 });
    host.startRound(TARGET, 'blind');
    expect(host.round()).toBeNull();
  });

  it('refuses while a player has a weak sync, until it is fixed', () => {
    const { t, host } = lobby(['A']);
    join(t, 'peer1', 'B', false);
    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer0')).toEqual([]);
    t.receive('peer1', { t: 'sync', ok: true, bestRttMs: 8 });
    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer0')).toHaveLength(1);
  });

  it('refuses while a round is still open', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer0')).toHaveLength(1);
  });
});

describe('results and reveal', () => {
  it('reveals to each player their own place and points once everyone is in', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'visible');
    result(t, 'peer0', 1, 10020);
    expect(statuses(host)).toEqual(['locked', 'running']);
    expect(t.last('peer0')?.t).toBe('round');
    result(t, 'peer1', 1, 9990);

    expect(t.last('peer0')).toEqual({
      t: 'reveal',
      roundId: 1,
      mine: { elapsedMs: 10020, place: 2 },
      points: 0,
      matchWinner: null,
    });
    expect(t.last('peer1')).toEqual({
      t: 'reveal',
      roundId: 1,
      mine: { elapsedMs: 9990, place: 1 },
      points: 1,
      matchWinner: null,
    });
    expect(host.match()?.points).toEqual({ [idOf(host, 'A')]: 0, [idOf(host, 'B')]: 1 });
    expect(host.lastReveal()?.map((r) => [r.name, r.place])).toEqual([
      ['B', 1],
      ['A', 2],
    ]);
    expect(host.lastOutcome()).toEqual({ winners: [idOf(host, 'B')], replay: false });
  });

  it('places the round winner first even when another player has a smaller raw error', () => {
    const { t, host } = lobby(['A', 'B', 'C']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 9999); // shows 9.99, raw -1 ms
    result(t, 'peer1', 1, 10009); // shows 10.00, raw +9 ms: the winner
    result(t, 'peer2', 1, null);

    expect(host.lastOutcome()?.winners).toEqual([idOf(host, 'B')]);
    expect(host.lastReveal()?.map((r) => [r.name, r.place])).toEqual([
      ['B', 1],
      ['A', 2],
      ['C', null],
    ]);
    expect(t.last('peer1')).toMatchObject({ mine: { elapsedMs: 10009, place: 1 }, points: 1 });
    expect(t.last('peer0')).toMatchObject({ mine: { elapsedMs: 9999, place: 2 }, points: 0 });
    expect(t.last('peer2')).toMatchObject({ mine: { elapsedMs: null, place: null }, points: 0 });
  });

  it('gives a missing player no time when the round times out, and still reveals', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10020);
    jest.advanceTimersByTime(TIMEOUT - 1);
    expect(t.last('peer0')?.t).toBe('round');
    jest.advanceTimersByTime(1);

    expect(statuses(host)).toEqual(['locked', 'no_time']);
    expect(t.last('peer1')).toEqual({
      t: 'reveal',
      roundId: 1,
      mine: { elapsedMs: null, place: null },
      points: 0,
      matchWinner: null,
    });
    expect(t.last('peer0')).toMatchObject({ mine: { elapsedMs: 10020, place: 1 }, points: 1 });
  });

  it('ignores a result that arrives after the timeout', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10020);
    jest.advanceTimersByTime(TIMEOUT);
    const match = host.match();
    const reveal = host.lastReveal();
    const sent = t.sent.length;

    result(t, 'peer1', 1, 10000);
    expect(host.match()).toBe(match);
    expect(host.lastReveal()).toBe(reveal);
    expect(statuses(host)).toEqual(['locked', 'no_time']);
    expect(t.sent).toHaveLength(sent);
  });

  it('ignores a result for an old round', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10020);
    jest.advanceTimersByTime(TIMEOUT);
    host.startRound(TARGET, 'blind');

    result(t, 'peer1', 1, 10000);
    expect(statuses(host)).toEqual(['running', 'running']);
    result(t, 'peer0', 2, 10000);
    expect(statuses(host)).toEqual(['locked', 'running']);
  });

  it('keeps the first result a player sends for a round', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10500);
    result(t, 'peer0', 1, 10000);
    result(t, 'peer1', 1, 10300);
    expect(t.last('peer0')).toMatchObject({ mine: { elapsedMs: 10500, place: 2 } });
  });

  it('counts a void as locked in, then as no time', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, null);
    expect(statuses(host)).toEqual(['locked', 'running']);
    result(t, 'peer1', 1, 12000);
    expect(t.last('peer0')).toMatchObject({ mine: { elapsedMs: null, place: null } });
    expect(t.last('peer1')).toMatchObject({ points: 1 });
  });

  it('plays a match to three and names the winner', () => {
    const { t, host } = lobby(['A', 'B']);
    for (let round = 1; round <= 3; round++) {
      host.startRound(TARGET, 'blind');
      result(t, 'peer0', round, 10000);
      result(t, 'peer1', round, 10500);
    }
    expect(host.match()?.winner).toBe(idOf(host, 'A'));
    expect(t.last('peer1')).toMatchObject({ points: 0, matchWinner: 'A' });

    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer0')).toHaveLength(3);

    host.rematch();
    expect(host.match()).toBeNull();
    expect(host.lastReveal()).toBeNull();
    expect(statuses(host)).toEqual(['waiting', 'waiting']);
    host.startRound(TARGET, 'blind');
    expect(host.match()?.points).toEqual({ [idOf(host, 'A')]: 0, [idOf(host, 'B')]: 0 });
  });
});

describe('dropping out mid-match', () => {
  it('lets a player rejoin on the same name with their points', () => {
    const { t, host } = lobby(['A', 'B', 'C']);
    const b = idOf(host, 'B');
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10500);
    result(t, 'peer1', 1, 10000);
    result(t, 'peer2', 1, 10600);
    expect(host.match()?.points[b]).toBe(1);

    t.peer('peer1', false);
    expect(host.players().find((p) => p.id === b)).toMatchObject({ connected: false });

    hello(t, 'peer9', 'Z');
    expect(t.last('peer9')).toEqual({ t: 'reject', reason: 'in_match' });

    hello(t, 'peer9', 'B');
    // welcomed back, and shown the reveal they missed
    expect(t.to('peer9').slice(-2)).toEqual([
      { t: 'welcome', playerId: b, name: 'B' },
      { t: 'reveal', roundId: 1, mine: { elapsedMs: 10000, place: 1 }, points: 1, matchWinner: null },
    ]);
    expect(host.players().find((p) => p.id === b)).toMatchObject({ connected: true });
    expect(host.match()?.points[b]).toBe(1);
  });

  it('gives a player who is away for a whole round no time without waiting for them', () => {
    const { t, host } = lobby(['A', 'B', 'C']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10500);
    result(t, 'peer1', 1, 10000);
    result(t, 'peer2', 1, 10600);
    t.peer('peer2', false);

    host.startRound(TARGET, 'blind');
    expect(rounds(t, 'peer2')).toHaveLength(1);
    result(t, 'peer0', 2, 10000);
    result(t, 'peer1', 2, 10300);
    expect(statuses(host)).toEqual(['locked', 'locked', 'no_time']);
    expect(host.lastReveal()?.at(-1)).toMatchObject({ name: 'C', place: null });
  });

  it('accepts a result sent after reconnecting, before the timeout', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    t.peer('peer1', false);
    result(t, 'peer0', 1, 10500);
    hello(t, 'peer7', 'B');
    result(t, 'peer7', 1, 10000);
    expect(t.last('peer7')).toMatchObject({ t: 'reveal', mine: { place: 1 }, points: 1 });
  });

  it('keeps playing whatever the app state (screen recording makes the host inactive)', () => {
    const addListener = jest.spyOn(AppState, 'addEventListener');
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10000);
    result(t, 'peer1', 1, 10500);
    expect(addListener).not.toHaveBeenCalled();
    expect(host.match()?.points[idOf(host, 'A')]).toBe(1);
  });
});

describe('host controls', () => {
  it('removes a player and tells their phone', () => {
    const { t, host } = lobby(['A', 'B', 'C']);
    const a = idOf(host, 'A');
    host.remove(a);
    expect(t.last('peer0')).toEqual({ t: 'removed' });
    expect(host.players().map((p) => p.name)).toEqual(['B', 'C']);
    t.receive('peer0', { t: 'ping', t0: 1 });
    expect(t.last('peer0')?.t).toBe('pong');
  });

  it('finishes the round when the removed player was the last one out', () => {
    const { t, host } = lobby(['A', 'B', 'C']);
    host.startRound(TARGET, 'blind');
    result(t, 'peer0', 1, 10000);
    result(t, 'peer1', 1, 10500);
    host.remove(idOf(host, 'C'));
    expect(t.last('peer0')).toMatchObject({ t: 'reveal', points: 1 });
    expect(Object.keys(host.match()!.points)).toHaveLength(2);
  });

  it('ends the stage for everyone', () => {
    const { t, host } = lobby(['A', 'B']);
    host.startRound(TARGET, 'blind');
    host.end();
    expect(t.last('peer0')).toEqual({ t: 'ended' });
    expect(t.last('peer1')).toEqual({ t: 'ended' });
    const sent = t.sent.length;
    jest.advanceTimersByTime(TIMEOUT);
    hello(t, 'peer5', 'Z');
    expect(t.sent).toHaveLength(sent);
  });

  it('notifies subscribers on change until they unsubscribe', () => {
    const { t, host } = lobby(['A']);
    const cb = jest.fn();
    const off = host.subscribe(cb);
    join(t, 'peer1', 'B');
    expect(cb).toHaveBeenCalled();
    off();
    cb.mockClear();
    host.startRound(TARGET, 'blind');
    expect(cb).not.toHaveBeenCalled();
  });
});
