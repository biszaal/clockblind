/** Pings a phone sends the host when syncing. */
export const SYNC_SAMPLES = 20;
/** Fastest exchanges kept; the slow ones are the asymmetric, untrustworthy ones. */
export const SYNC_KEEP = 5;

/** One ping and reply. All values are ms on each device's own monotonic clock. */
export type SyncSample = {
  /** Phone clock when the ping was sent. */
  t0: number;
  /** Host clock when the ping arrived. */
  t1: number;
  /** Host clock just before the reply was sent. */
  t3: number;
  /** Phone clock when the reply arrived. */
  t2: number;
};

export type SyncEstimate = {
  /** Host clock minus phone clock, in ms. */
  offsetMs: number;
  bestRttMs: number;
  /** Max minus min offset among the kept samples. */
  spreadMs: number;
  used: number;
};

/**
 * Offset (host minus phone) and round trip for one exchange, assuming equal
 * travel each way. The host's time between receiving and replying (t1 to t3)
 * is taken out, so a busy host does not bias the offset.
 */
export function sampleOffset(s: SyncSample): { offsetMs: number; rttMs: number } {
  return {
    offsetMs: (s.t1 - s.t0 + (s.t3 - s.t2)) / 2,
    rttMs: s.t2 - s.t0 - (s.t3 - s.t1),
  };
}

function median(sorted: readonly number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median offset of the lowest-RTT samples, or null until there are enough samples. */
export function estimateOffset(samples: readonly SyncSample[]): SyncEstimate | null {
  if (samples.length < SYNC_KEEP) {
    return null;
  }
  const fastest = samples
    .map(sampleOffset)
    .sort((a, b) => a.rttMs - b.rttMs)
    .slice(0, SYNC_KEEP);
  const offsets = fastest.map((s) => s.offsetMs).sort((a, b) => a - b);
  return {
    offsetMs: median(offsets),
    bestRttMs: fastest[0].rttMs,
    spreadMs: offsets[offsets.length - 1] - offsets[0],
    used: fastest.length,
  };
}

/** A link is good enough to trust when it is fast and steady. */
export function syncIsGood(e: SyncEstimate): boolean {
  return e.bestRttMs <= 30 && e.spreadMs <= 4;
}

/** Turn a time on the host clock into the same moment on this phone's clock. */
export function hostToLocal(hostMs: number, offsetMs: number): number {
  return hostMs - offsetMs;
}
