import { NativeModule, requireNativeModule } from 'expo';

/** The peer id a player uses for its host. */
export const HOST_PEER_ID = 'host';

export type HostFoundEvent = { hostId: string; name: string };
export type HostLostEvent = { hostId: string };
export type PeerEvent = { peerId: string };
export type MessageEvent = {
  peerId: string;
  /** One frame, without its trailing newline. */
  data: string;
  /** `now()` taken in native code when the frame was read off the socket. */
  receivedAt: number;
};

export type ClockblindLinkEvents = {
  hostFound: (event: HostFoundEvent) => void;
  hostLost: (event: HostLostEvent) => void;
  peerConnected: (event: PeerEvent) => void;
  peerDisconnected: (event: PeerEvent) => void;
  message: (event: MessageEvent) => void;
};

declare class ClockblindLinkModule extends NativeModule<ClockblindLinkEvents> {
  /**
   * Monotonic ms on the touch-timestamp base: iOS `systemUptime × 1000`,
   * Android `System.nanoTime() / 1e6`. Comparable with `nativeEvent.timestamp`
   * and `performance.now()`.
   */
  now(): number;
  /** Advertise `_clockblind._tcp` under `displayName` and accept players. */
  startHosting(displayName: string): Promise<void>;
  /** Stop advertising and close every player connection. */
  stopHosting(): Promise<void>;
  /** Look for hosts. Emits `hostFound` / `hostLost`. */
  startBrowsing(): Promise<void>;
  stopBrowsing(): Promise<void>;
  /** Connect to a found host (one at a time). The host is then peer `'host'`. */
  connect(hostId: string): Promise<void>;
  disconnect(): Promise<void>;
  /**
   * Send one frame. A newline is appended; `data` must not contain one.
   * Unknown or closed peers are ignored.
   */
  send(peerId: string, data: string): void;
}

export default requireNativeModule<ClockblindLinkModule>('ClockblindLink');
