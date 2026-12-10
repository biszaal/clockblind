import type { Transport } from '@/stage/transport';

type MessageCb = (peerId: string, data: string, receivedAt: number) => void;
type PeerCb = (e: { peerId: string; connected: boolean }) => void;
type Route = { to: FakeTransport; as: string; latencyMs: number };

/**
 * In-memory transport for tests. Its clock is jest's fake clock plus this
 * device's own offset, so two linked transports behave like two devices whose
 * monotonic clocks disagree. Use with `jest.useFakeTimers()`.
 */
export class FakeTransport implements Transport {
  readonly sent: { peerId: string; data: string }[] = [];
  private readonly routes = new Map<string, Route>();
  private readonly messageCbs = new Set<MessageCb>();
  private readonly peerCbs = new Set<PeerCb>();

  constructor(private readonly offsetMs = 0) {}

  now(): number {
    return jest.now() + this.offsetMs;
  }

  /** Like the native module: frames to unknown or closed peers are dropped. */
  send(peerId: string, data: string): void {
    this.sent.push({ peerId, data });
    const route = this.routes.get(peerId);
    if (!route) return;
    setTimeout(() => {
      if (this.routes.get(peerId) === route) route.to.receive(route.as, data);
    }, route.latencyMs);
  }

  onMessage(cb: MessageCb): () => void {
    this.messageCbs.add(cb);
    return () => this.messageCbs.delete(cb);
  }

  onPeer(cb: PeerCb): () => void {
    this.peerCbs.add(cb);
    return () => this.peerCbs.delete(cb);
  }

  /** Deliver a frame now, stamped on this device's clock unless `receivedAt` is given. */
  receive(peerId: string, data: string | object, receivedAt = this.now()): void {
    const raw = typeof data === 'string' ? data : JSON.stringify(data);
    for (const cb of [...this.messageCbs]) cb(peerId, raw, receivedAt);
  }

  peer(peerId: string, connected: boolean): void {
    for (const cb of [...this.peerCbs]) cb({ peerId, connected });
  }

  /** Decoded frames sent to `peerId`, oldest first. */
  to(peerId: string): Record<string, unknown>[] {
    return this.sent.filter((m) => m.peerId === peerId).map((m) => JSON.parse(m.data));
  }

  /** The last decoded frame sent to `peerId`. */
  last(peerId: string): Record<string, unknown> | undefined {
    return this.to(peerId).at(-1);
  }

  setRoute(peerId: string, route: Route | null): void {
    if (route) this.routes.set(peerId, route);
    else this.routes.delete(peerId);
  }
}

/** Connect a player to a host; the host sees the player as `playerPeerId`, the player sees `'host'`. */
export function link(host: FakeTransport, player: FakeTransport, playerPeerId: string, latencyMs = 0): void {
  host.setRoute(playerPeerId, { to: player, as: 'host', latencyMs });
  player.setRoute('host', { to: host, as: playerPeerId, latencyMs });
  host.peer(playerPeerId, true);
  player.peer('host', true);
}

/** Drop the connection; frames still in flight are lost. */
export function unlink(host: FakeTransport, player: FakeTransport, playerPeerId: string): void {
  host.setRoute(playerPeerId, null);
  player.setRoute('host', null);
  host.peer(playerPeerId, false);
  player.peer('host', false);
}
