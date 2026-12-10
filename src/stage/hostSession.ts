import { MAX_PLAYERS, MIN_PLAYERS, type RankedResult } from '@/party';
import { isValidTargetMs, type Visibility } from '@/timing';

import {
  applyRound,
  eligiblePlayers,
  newMatch,
  rankRound,
  roundWinners,
  type MatchState,
  type RoundOutcome,
} from './match';
import {
  cleanName,
  decodeToHost,
  encode,
  PROTOCOL_VERSION,
  type PlayerId,
  type ToHost,
  type ToPlayer,
} from './protocol';
import type { Transport } from './transport';

/** Go is scheduled this far ahead of Start, on the host clock. */
export const COUNTDOWN_MS = 3000;
/** How long after the target the host waits for results before "No time". */
export const RESULT_GRACE_MS = 10000;
const MAX_NAME_LENGTH = 16;

type TimerId = ReturnType<typeof setTimeout>;
export type Clock = {
  setTimeout(cb: () => void, ms: number): TimerId;
  clearTimeout(id: TimerId): void;
};

export type HostOptions = {
  /** Fewest connected players a round needs. Defaults to `MIN_PLAYERS`; the sync check uses 1. */
  minPlayers?: number;
};

export type HostPlayerStatus = 'waiting' | 'running' | 'locked' | 'no_time';
export type HostPlayer = {
  id: PlayerId;
  name: string;
  connected: boolean;
  status: HostPlayerStatus;
  /** The player's last reported clock sync was good enough to play on. */
  syncOk: boolean;
};

export type HostRound = {
  roundId: number;
  targetMs: number;
  visibility: Visibility;
  goAtHostMs: number;
  /** Still waiting for results. */
  open: boolean;
};

type Player = { id: PlayerId; name: string; peerId: string | null; status: HostPlayerStatus; syncOk: boolean };

type Round = HostRound & {
  /** Every player contesting the round, including any away when it started. */
  ids: PlayerId[];
  /** Players the round was sent to; the round closes once all of them answer. */
  expected: Set<PlayerId>;
  results: Map<PlayerId, number | null>;
  timer: TimerId;
};

/** "Sam", then "Sam 2", "Sam 3", trimming the base so the name stays within 16 characters. */
function uniqueName(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const name = base.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd() + suffix;
    if (!taken.includes(name)) return name;
  }
}

/** The match without a removed player; a sudden death left with one contender is won. */
function withoutPlayer(state: MatchState, id: PlayerId): MatchState {
  const points = { ...state.points };
  delete points[id];
  const left = state.suddenDeath?.filter((p) => p !== id) ?? null;
  if (left !== null && left.length === 1 && state.winner === null) {
    return { points, suddenDeath: null, winner: left[0] };
  }
  return { points, suddenDeath: left, winner: state.winner };
}

/**
 * Runs a Stage match on the host. Pure TypeScript over a `Transport`; it never
 * looks at app state, so the match carries on while the host is `inactive`
 * (Control Center screen recording) or in the background.
 */
export class HostSession {
  private list: Player[] = [];
  private state: MatchState | null = null;
  private current: Round | null = null;
  private reveal: RankedResult[] | null = null;
  private outcome: RoundOutcome | null = null;
  private reveals = new Map<PlayerId, ToPlayer>();
  private nextPlayer = 1;
  private roundCount = 0;
  private ended = false;
  private readonly listeners = new Set<() => void>();
  private readonly detach: (() => void)[];
  private readonly minPlayers: number;

  constructor(
    private readonly t: Transport,
    private readonly clock: Clock = globalThis,
    { minPlayers = MIN_PLAYERS }: HostOptions = {},
  ) {
    this.minPlayers = minPlayers;
    this.detach = [t.onMessage(this.onMessage), t.onPeer(this.onPeer)];
  }

  players(): HostPlayer[] {
    return this.list.map(({ id, name, peerId, status, syncOk }) => ({
      id,
      name,
      connected: peerId !== null,
      status,
      syncOk,
    }));
  }

  match(): MatchState | null {
    return this.state;
  }

  /** The last round's results, ranked closest first. */
  lastReveal(): RankedResult[] | null {
    return this.reveal;
  }

  /** Who won the last round under the match rules (displayed error first). */
  lastOutcome(): RoundOutcome | null {
    return this.outcome;
  }

  round(): HostRound | null {
    if (!this.current) return null;
    const { roundId, targetMs, visibility, goAtHostMs, open } = this.current;
    return { roundId, targetMs, visibility, goAtHostMs, open };
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Does nothing unless at least `minPlayers` (two by default) eligible players are connected and all of them synced well. */
  startRound(targetMs: number, visibility: Visibility): void {
    if (this.ended || this.current?.open || this.state?.winner || !isValidTargetMs(targetMs)) return;
    const all = this.state ? Object.keys(this.state.points) : this.list.map((p) => p.id);
    const ids = this.state ? eligiblePlayers(this.state, all) : all;
    const live = this.list.filter((p) => ids.includes(p.id) && p.peerId !== null);
    if (live.length < this.minPlayers || live.some((p) => !p.syncOk)) return;

    this.state ??= newMatch(ids);
    const roundId = ++this.roundCount;
    const goAtHostMs = this.t.now() + COUNTDOWN_MS;
    const msg: ToPlayer = { t: 'round', roundId, targetMs, visibility, goAtHostMs };
    this.current = {
      roundId,
      targetMs,
      visibility,
      goAtHostMs,
      open: true,
      ids: [...ids],
      expected: new Set(live.map((p) => p.id)),
      results: new Map(),
      timer: this.clock.setTimeout(() => this.finish(), COUNTDOWN_MS + targetMs + RESULT_GRACE_MS),
    };
    this.reveal = null;
    this.outcome = null;
    this.reveals.clear();
    for (const p of this.list) p.status = live.includes(p) ? 'running' : 'waiting';
    for (const p of live) this.send(p, msg);
    this.emit();
  }

  /** Same players, scores reset. Anyone still away is dropped. */
  rematch(): void {
    if (this.ended) return;
    this.closeRound();
    this.current = null;
    this.state = null;
    this.reveal = null;
    this.outcome = null;
    this.reveals.clear();
    this.list = this.list.filter((p) => p.peerId !== null);
    for (const p of this.list) p.status = 'waiting';
    this.emit();
  }

  remove(id: PlayerId): void {
    const p = this.list.find((x) => x.id === id);
    if (this.ended || !p) return;
    this.send(p, { t: 'removed' });
    this.list = this.list.filter((x) => x !== p);
    if (this.state) this.state = withoutPlayer(this.state, id);
    const r = this.current;
    if (r) {
      r.ids = r.ids.filter((x) => x !== id);
      r.expected.delete(id);
      r.results.delete(id);
      if (r.open && this.allIn(r)) {
        this.finish();
        return;
      }
    }
    this.emit();
  }

  /** Tells every phone the stage is over and stops listening. */
  end(): void {
    if (this.ended) return;
    this.ended = true;
    this.closeRound();
    for (const p of this.list) this.send(p, { t: 'ended' });
    for (const off of this.detach) off();
    this.emit();
  }

  private readonly onMessage = (peerId: string, data: string, receivedAt: number): void => {
    if (this.ended) return;
    const msg = decodeToHost(data);
    if (!msg) return;
    if (msg.t === 'ping') {
      // t1 is the native receive stamp; t3 is taken as late as possible before sending.
      this.t.send(peerId, encode({ t: 'pong', t0: msg.t0, t1: receivedAt, t3: this.t.now() }));
      return;
    }
    if (msg.t === 'hello') {
      this.hello(peerId, msg);
      return;
    }
    const p = this.list.find((x) => x.peerId === peerId);
    if (!p) return;
    if (msg.t === 'sync') {
      p.syncOk = msg.ok;
      this.emit();
    } else if (msg.t === 'result') {
      this.result(p, msg);
    } else {
      this.drop(p);
    }
  };

  private readonly onPeer = ({ peerId, connected }: { peerId: string; connected: boolean }): void => {
    if (connected || this.ended) return;
    const p = this.list.find((x) => x.peerId === peerId);
    if (p) this.drop(p);
  };

  private hello(peerId: string, msg: Extract<ToHost, { t: 'hello' }>): void {
    const known = this.list.find((x) => x.peerId === peerId);
    if (known) {
      this.send(known, { t: 'welcome', playerId: known.id, name: known.name });
      return;
    }
    const reject = (reason: 'version' | 'full' | 'in_match') =>
      this.t.send(peerId, encode({ t: 'reject', reason }));
    if (msg.v !== PROTOCOL_VERSION) return reject('version');

    const name = cleanName(msg.name);
    const back = this.list.find((x) => x.peerId === null && x.name === name);
    if (back) {
      back.peerId = peerId;
      // It may be a fresh app on a new clock: it must sync again before the next Start.
      back.syncOk = false;
      this.send(back, { t: 'welcome', playerId: back.id, name: back.name });
      const reveal = this.reveals.get(back.id);
      if (reveal && !this.current?.open) this.send(back, reveal);
      this.emit();
      return;
    }
    if (this.state && this.state.winner === null) return reject('in_match');
    if (this.list.length >= MAX_PLAYERS) return reject('full');

    const p: Player = {
      id: `p${this.nextPlayer++}`,
      name: uniqueName(
        name,
        this.list.map((x) => x.name),
      ),
      peerId,
      status: 'waiting',
      syncOk: false,
    };
    this.list.push(p);
    this.send(p, { t: 'welcome', playerId: p.id, name: p.name });
    this.emit();
  }

  private result(p: Player, msg: Extract<ToHost, { t: 'result' }>): void {
    const r = this.current;
    if (!r?.open || msg.roundId !== r.roundId || !r.expected.has(p.id) || r.results.has(p.id)) return;
    r.results.set(p.id, msg.elapsedMs);
    p.status = 'locked';
    if (this.allIn(r)) this.finish();
    else this.emit();
  }

  /** Away mid-match keeps the player and their points; away in the lobby drops them. */
  private drop(p: Player): void {
    if (this.state) p.peerId = null;
    else this.list = this.list.filter((x) => x !== p);
    this.emit();
  }

  private allIn(r: Round): boolean {
    return [...r.expected].every((id) => r.results.has(id));
  }

  private closeRound(): void {
    if (!this.current) return;
    this.clock.clearTimeout(this.current.timer);
    this.current.open = false;
  }

  /** Decide the round from what has arrived; anyone missing has no time. */
  private finish(): void {
    const r = this.current;
    if (!r?.open || !this.state) return;
    this.closeRound();
    const entries = r.ids.map((id) => ({ id, elapsedMs: r.results.get(id) ?? null }));
    this.outcome = roundWinners(entries, r.targetMs);
    this.state = applyRound(this.state, this.outcome);

    const byId = new Map(this.list.map((p) => [p.id, p]));
    for (const id of r.ids) {
      const p = byId.get(id);
      if (p && !r.results.has(id)) p.status = 'no_time';
    }
    this.reveal = rankRound(
      r.ids.map((id) => ({ name: byId.get(id)?.name ?? id, elapsedMs: r.results.get(id) ?? null })),
      r.targetMs,
    );
    const place = new Map(this.reveal.map((x) => [x.name, x.place]));
    const winner = this.state.winner;
    const matchWinner = winner === null ? null : (byId.get(winner)?.name ?? null);

    for (const p of this.list) {
      const mine = r.ids.includes(p.id)
        ? { elapsedMs: r.results.get(p.id) ?? null, place: place.get(p.name) ?? null }
        : { elapsedMs: null, place: null };
      const msg: ToPlayer = {
        t: 'reveal',
        roundId: r.roundId,
        mine,
        points: this.state.points[p.id] ?? 0,
        matchWinner,
      };
      this.reveals.set(p.id, msg);
      this.send(p, msg);
    }
    this.emit();
  }

  private send(p: Player, msg: ToPlayer): void {
    if (p.peerId !== null) this.t.send(p.peerId, encode(msg));
  }

  private emit(): void {
    for (const cb of [...this.listeners]) cb();
  }
}
