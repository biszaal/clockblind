import type { Visibility, VoidReason } from '@/timing';

import {
  estimateOffset,
  hostToLocal,
  sampleOffset,
  SYNC_SAMPLES,
  syncIsGood,
  type SyncEstimate,
  type SyncSample,
} from './clockSync';
import type { Clock } from './hostSession';
import { cleanName, decodeToPlayer, encode, PROTOCOL_VERSION, type PlayerId, type ToHost, type ToPlayer } from './protocol';
import type { Transport } from './transport';

/** On a player, the host is always this peer. */
const HOST = 'host';
const PING_INTERVAL_MS = 50;
/** After the last ping, how long to wait for stragglers before estimating. */
const PONG_WAIT_MS = 500;
/** A sync older than this is redone before a round, if there is time. */
const RESYNC_AFTER_MS = 30000;
/** Only re-sync before a round when Go is more than this far away. */
const RESYNC_MIN_LEAD_MS = 1500;
/** While the link is weak and no round is on, try again this often. */
const WEAK_RETRY_MS = 3000;

export type PlayerState = 'joining' | 'rejected' | 'lobby' | 'countdown' | 'locked' | 'revealed' | 'ended';
export type PlayerRound = { roundId: number; targetMs: number; visibility: Visibility; goAtLocalMs: number };
type RevealMsg = Extract<ToPlayer, { t: 'reveal' }>;
type RoundMsg = Extract<ToPlayer, { t: 'round' }>;
type ResultMsg = Extract<ToHost, { t: 'result' }>;
type PongMsg = Extract<ToPlayer, { t: 'pong' }>;
export type PlayerReveal = Omit<RevealMsg, 't'>;

type View = {
  state: PlayerState;
  name: string;
  playerId: PlayerId | null;
  round: PlayerRound | null;
  reveal: PlayerReveal | null;
  syncOk: boolean;
  estimate: SyncEstimate | null;
  connected: boolean;
  rejectReason: 'version' | 'full' | 'in_match' | null;
  endReason: 'ended' | 'removed' | 'left' | null;
};

/**
 * One phone's side of a Stage match. Create it once the link to the host is
 * up. It syncs its clock to the host's, turns the scheduled Go into local
 * time, and keeps its result until the host has revealed the round, so a
 * dropped connection delays a result but never loses it.
 */
export class PlayerSession {
  private v: View;
  private offsetMs = 0;
  private lastSyncAt: number | null = null;
  private syncing: Promise<SyncEstimate | null> | null = null;
  private onPong: ((msg: PongMsg, receivedAt: number) => void) | null = null;
  private heldRound: RoundMsg | null = null;
  private pending: ResultMsg | null = null;
  private joined = false;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly detach: (() => void)[];

  constructor(
    private readonly t: Transport,
    name: string,
    private readonly clock: Clock = globalThis,
  ) {
    this.v = {
      state: 'joining',
      name: cleanName(name),
      playerId: null,
      round: null,
      reveal: null,
      syncOk: false,
      estimate: null,
      connected: true,
      rejectReason: null,
      endReason: null,
    };
    this.detach = [t.onMessage(this.onMessage), t.onPeer(this.onPeer)];
  }

  get state() { return this.v.state; }
  /** The name the host assigned (it may add a number), or the requested one before that. */
  get name() { return this.v.name; }
  get playerId() { return this.v.playerId; }
  get round() { return this.v.round; }
  get reveal() { return this.v.reveal; }
  get syncOk() { return this.v.syncOk; }
  get estimate() { return this.v.estimate; }
  get connected() { return this.v.connected; }
  get rejectReason() { return this.v.rejectReason; }
  get endReason() { return this.v.endReason; }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  join(): void {
    if (this.over()) return;
    this.joined = true;
    this.sendHost({ t: 'hello', v: PROTOCOL_VERSION, name: this.v.name });
  }

  /** Ping the host `SYNC_SAMPLES` times, 50 ms apart, and adopt the estimate. Joins a sync already running. */
  sync(): Promise<SyncEstimate | null> {
    this.syncing ??= this.runSync().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  /** Lock in this round's whole-ms elapsed time, or null with the void reason. */
  submit(elapsedMs: number | null, voidReason: VoidReason | null): void {
    const round = this.v.round;
    if (!round || this.v.state !== 'countdown') return;
    this.pending = { t: 'result', roundId: round.roundId, elapsedMs, voidReason };
    this.sendHost(this.pending);
    this.update({ state: 'locked' });
  }

  /** Leave the stage and stop listening. */
  leave(): void {
    if (this.v.state !== 'ended') this.sendHost({ t: 'bye' });
    this.end('left');
    for (const off of this.detach) off();
  }

  private readonly onMessage = (peerId: string, data: string, receivedAt: number): void => {
    if (peerId !== HOST) return;
    const msg = decodeToPlayer(data);
    if (!msg) return;
    if (msg.t === 'pong') {
      this.onPong?.(msg, receivedAt);
      return;
    }
    if (this.over()) return;
    switch (msg.t) {
      case 'welcome': {
        const first = this.v.state === 'joining';
        this.update({ playerId: msg.playerId, name: msg.name, ...(first ? { state: 'lobby' as const } : {}) });
        // Anything sent while the link was down goes again now that the host knows us.
        if (this.pending) this.sendHost(this.pending);
        // The host wants a fresh sync report after every welcome, rejoins included.
        void this.sync();
        break;
      }
      case 'reject':
        this.update({ state: 'rejected', rejectReason: msg.reason });
        this.stopTimers();
        break;
      case 'round':
        this.onRound(msg);
        break;
      case 'reveal': {
        const { t: _t, ...reveal } = msg;
        if (this.pending && this.pending.roundId <= msg.roundId) this.pending = null;
        this.update({ state: 'revealed', reveal });
        this.scheduleRetry();
        break;
      }
      case 'removed':
      case 'ended':
        this.end(msg.t);
        break;
    }
  };

  private readonly onPeer = ({ peerId, connected }: { peerId: string; connected: boolean }): void => {
    if (peerId !== HOST) return;
    this.update({ connected });
    if (connected && this.joined && !this.over()) {
      this.sendHost({ t: 'hello', v: PROTOCOL_VERSION, name: this.v.name });
    }
  };

  private onRound(msg: RoundMsg): void {
    if (this.v.round?.roundId === msg.roundId || this.heldRound?.roundId === msg.roundId) return;
    const now = this.t.now();
    const last = this.lastSyncAt;
    const unsynced = last === null;
    const stale = last === null || now - last > RESYNC_AFTER_MS;
    const lead = hostToLocal(msg.goAtHostMs, this.offsetMs) - now;
    // Without any sync the offset is meaningless, so always wait for one.
    if (!unsynced && (!stale || lead <= RESYNC_MIN_LEAD_MS)) {
      this.startRound(msg);
      return;
    }
    // Hold the round back until the fresh offset is in, so Go is only published once.
    this.heldRound = msg;
    void this.sync().then(() => {
      if (this.heldRound !== msg) return;
      this.heldRound = null;
      if (this.over()) return;
      const synced = this.lastSyncAt !== null;
      if (synced && hostToLocal(msg.goAtHostMs, this.offsetMs) > this.t.now()) this.startRound(msg);
      else this.sitOut(msg);
    });
  }

  /** Never play a round on an unsynced clock or after its Go: lock in no time instead. */
  private sitOut(msg: RoundMsg): void {
    this.pending = { t: 'result', roundId: msg.roundId, elapsedMs: null, voidReason: null };
    this.sendHost(this.pending);
    this.update({ round: null });
  }

  private startRound(msg: RoundMsg): void {
    const { roundId, targetMs, visibility, goAtHostMs } = msg;
    this.pending = null;
    this.clearRetry();
    this.update({
      state: 'countdown',
      round: { roundId, targetMs, visibility, goAtLocalMs: hostToLocal(goAtHostMs, this.offsetMs) },
      reveal: null,
    });
  }

  private runSync(): Promise<SyncEstimate | null> {
    return new Promise((resolve) => {
      const samples: SyncSample[] = [];
      const outstanding = new Set<number>();
      const started = this.t.now();
      let sent = 0;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const finish = () => {
        if (timer !== null) this.clock.clearTimeout(timer);
        this.onPong = null;
        resolve(this.adopt(samples, started));
      };
      this.onPong = (msg, t2) => {
        if (!outstanding.delete(msg.t0)) return;
        samples.push({ t0: msg.t0, t1: msg.t1, t3: msg.t3, t2 });
        if (sent === SYNC_SAMPLES && outstanding.size === 0) finish();
      };
      const ping = () => {
        if (this.over()) return finish();
        const t0 = this.t.now();
        outstanding.add(t0);
        sent++;
        this.sendHost({ t: 'ping', t0 });
        const more = sent < SYNC_SAMPLES;
        timer = this.clock.setTimeout(more ? ping : finish, more ? PING_INTERVAL_MS : PONG_WAIT_MS);
      };
      ping();
    });
  }

  /** Use the new estimate (even a weak one beats none) and tell the host how good it was. */
  private adopt(samples: readonly SyncSample[], started: number): SyncEstimate | null {
    const e = estimateOffset(samples);
    const now = this.t.now();
    if (e) {
      this.offsetMs = e.offsetMs;
      this.lastSyncAt = now;
    }
    const ok = e !== null && syncIsGood(e);
    // With too few replies, the best round trip seen (or the whole wait) stands in.
    const rtts = samples.map((s) => sampleOffset(s).rttMs);
    const bestRttMs = e?.bestRttMs ?? (rtts.length > 0 ? Math.min(...rtts) : now - started);
    if (!this.over()) this.sendHost({ t: 'sync', ok, bestRttMs: Math.max(0, bestRttMs) });
    this.update({ syncOk: ok, estimate: e ?? this.v.estimate });
    this.scheduleRetry();
    return e;
  }

  private scheduleRetry(): void {
    this.clearRetry();
    if (this.v.syncOk || (this.v.state !== 'lobby' && this.v.state !== 'revealed')) return;
    this.retry = this.clock.setTimeout(() => {
      this.retry = null;
      void this.sync();
    }, WEAK_RETRY_MS);
  }

  private clearRetry(): void {
    if (this.retry !== null) this.clock.clearTimeout(this.retry);
    this.retry = null;
  }

  private stopTimers(): void {
    this.clearRetry();
    this.heldRound = null;
  }

  private end(reason: 'ended' | 'removed' | 'left'): void {
    if (this.v.state === 'ended') return;
    this.stopTimers();
    this.update({ state: 'ended', endReason: reason });
  }

  private over(): boolean {
    return this.v.state === 'ended' || this.v.state === 'rejected';
  }

  private sendHost(msg: ToHost): void {
    this.t.send(HOST, encode(msg));
  }

  private update(patch: Partial<View>): void {
    this.v = { ...this.v, ...patch };
    for (const cb of [...this.listeners]) cb();
  }
}
