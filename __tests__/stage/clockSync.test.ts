import {
  estimateOffset,
  hostToLocal,
  sampleOffset,
  syncIsGood,
} from '@/stage/clockSync';

describe('sampleOffset', () => {
  it('finds the offset from a symmetric exchange', () => {
    // phone clock is 1000 ms behind host; 4 ms each way; host replies at once
    expect(sampleOffset({ t0: 0, t1: 1004, t3: 1004, t2: 8 })).toEqual({ offsetMs: 1000, rttMs: 8 });
  });

  it('is not biased by the host taking time to reply', () => {
    // same link, but the host holds the ping 20 ms before replying
    expect(sampleOffset({ t0: 0, t1: 1004, t3: 1024, t2: 28 })).toEqual({ offsetMs: 1000, rttMs: 8 });
  });
});

describe('estimateOffset', () => {
  it('trusts the fastest exchanges and ignores slow outliers', () => {
    const fast = [2, 3, 2, 4, 3].map((h) => ({ t0: 0, t1: 1000 + h, t3: 1000 + h, t2: 2 * h }));
    const slow = { t0: 0, t1: 1090, t3: 1090, t2: 100 }; // asymmetric 90/10, would say 1040
    const e = estimateOffset([...fast, slow])!;
    expect(e.offsetMs).toBe(1000);
    expect(e.bestRttMs).toBe(4);
    expect(e.spreadMs).toBe(0);
    expect(e.used).toBe(5);
  });

  it('needs at least five samples', () => {
    expect(estimateOffset([{ t0: 0, t1: 1, t3: 1, t2: 2 }])).toBeNull();
  });
});

describe('syncIsGood', () => {
  it('rejects slow or noisy links', () => {
    expect(syncIsGood({ offsetMs: 0, bestRttMs: 12, spreadMs: 2, used: 5 })).toBe(true);
    expect(syncIsGood({ offsetMs: 0, bestRttMs: 45, spreadMs: 2, used: 5 })).toBe(false);
    expect(syncIsGood({ offsetMs: 0, bestRttMs: 12, spreadMs: 9, used: 5 })).toBe(false);
  });
});

it('hostToLocal converts the scheduled Go', () => {
  expect(hostToLocal(51000, 1000)).toBe(50000);
});
