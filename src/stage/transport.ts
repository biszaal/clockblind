import ClockblindLink from '../../modules/clockblind-link';

/**
 * What the Stage sessions need from the network. `receivedAt` is stamped in
 * native code on the same clock as `now()`, so JS delay never skews sync.
 */
export type Transport = {
  now(): number;
  send(peerId: string, data: string): void;
  onMessage(cb: (peerId: string, data: string, receivedAt: number) => void): () => void;
  onPeer(cb: (e: { peerId: string; connected: boolean }) => void): () => void;
};

/**
 * The real transport over the local network link module. This is the only
 * file in `src/stage` that loads the native module; everything else takes a
 * `Transport`, so tests never touch native code.
 */
export function linkTransport(): Transport {
  return {
    now: () => ClockblindLink.now(),
    send: (peerId, data) => ClockblindLink.send(peerId, data),
    onMessage(cb) {
      const sub = ClockblindLink.addListener('message', (e) => cb(e.peerId, e.data, e.receivedAt));
      return () => sub.remove();
    },
    onPeer(cb) {
      const up = ClockblindLink.addListener('peerConnected', (e) => cb({ peerId: e.peerId, connected: true }));
      const down = ClockblindLink.addListener('peerDisconnected', (e) =>
        cb({ peerId: e.peerId, connected: false }),
      );
      return () => {
        up.remove();
        down.remove();
      };
    },
  };
}
