import {
  decodeToHost,
  decodeToPlayer,
  encode,
  PROTOCOL_VERSION,
  type ToHost,
  type ToPlayer,
} from "@/stage/protocol";

const toHost: ToHost[] = [
  { t: "hello", v: PROTOCOL_VERSION, name: "Ada" },
  { t: "ping", t0: 1234.5 },
  { t: "result", roundId: 3, elapsedMs: 9980, voidReason: null },
  { t: "result", roundId: 3, elapsedMs: null, voidReason: "background" },
  { t: "result", roundId: 4, elapsedMs: null, voidReason: "too_fast" },
  { t: "result", roundId: 5, elapsedMs: null, voidReason: "second_touch" },
  { t: "sync", ok: true, bestRttMs: 6.25 },
  { t: "sync", ok: false, bestRttMs: 48 },
  { t: "bye" },
];

const toPlayer: ToPlayer[] = [
  { t: "welcome", playerId: "p1", name: "Ada" },
  { t: "reject", reason: "version" },
  { t: "reject", reason: "full" },
  { t: "reject", reason: "in_match" },
  { t: "pong", t0: 10, t1: 1010.25, t3: 1012.5 },
  {
    t: "round",
    roundId: 1,
    targetMs: 10000,
    visibility: "blind",
    goAtHostMs: 5000.5,
  },
  {
    t: "round",
    roundId: 2,
    targetMs: 15000,
    visibility: "peek",
    goAtHostMs: 1,
  },
  {
    t: "round",
    roundId: 3,
    targetMs: 1000,
    visibility: "visible",
    goAtHostMs: 1,
  },
  {
    t: "reveal",
    roundId: 1,
    mine: { elapsedMs: 10020, place: 2 },
    points: 3,
    matchWinner: null,
  },
  {
    t: "reveal",
    roundId: 2,
    mine: { elapsedMs: null, place: null },
    points: 0,
    matchWinner: "Ada",
  },
  { t: "removed" },
  { t: "ended" },
];

describe("round trips", () => {
  it.each(toHost)("ToHost %j", (msg) => {
    expect(decodeToHost(encode(msg))).toEqual(msg);
  });

  it.each(toPlayer)("ToPlayer %j", (msg) => {
    expect(decodeToPlayer(encode(msg))).toEqual(msg);
  });

  it("keeps each direction separate", () => {
    expect(decodeToPlayer(encode({ t: "bye" }))).toBeNull();
    expect(decodeToHost(encode({ t: "ended" }))).toBeNull();
  });
});

describe("decodeToHost rejects", () => {
  it.each([
    ["bad json", "not json"],
    ["non-object", "42"],
    ["null", "null"],
    ["array", "[]"],
    ["unknown t", '{"t":"nope"}'],
    ["missing t", "{}"],
    ["name too long", '{"t":"hello","v":1,"name":"' + "x".repeat(17) + '"}'],
    ["empty name", '{"t":"hello","v":1,"name":""}'],
    ["name not a string", '{"t":"hello","v":1,"name":5}'],
    ["version not a number", '{"t":"hello","v":"1","name":"a"}'],
    ["ping t0 string", '{"t":"ping","t0":"1"}'],
    ["ping t0 missing", '{"t":"ping"}'],
    [
      "unknown void reason",
      '{"t":"result","roundId":1,"elapsedMs":null,"voidReason":"cheat"}',
    ],
    [
      "fractional roundId",
      '{"t":"result","roundId":1.5,"elapsedMs":10,"voidReason":null}',
    ],
    [
      "negative elapsed",
      '{"t":"result","roundId":1,"elapsedMs":-1,"voidReason":null}',
    ],
    [
      "fractional elapsed",
      '{"t":"result","roundId":1,"elapsedMs":1.5,"voidReason":null}',
    ],
    [
      "elapsed string",
      '{"t":"result","roundId":1,"elapsedMs":"9","voidReason":null}',
    ],
    ["voidReason missing", '{"t":"result","roundId":1,"elapsedMs":5}'],
    ["sync ok not a boolean", '{"t":"sync","ok":1,"bestRttMs":5}'],
    ["sync ok missing", '{"t":"sync","bestRttMs":5}'],
    ["sync rtt missing", '{"t":"sync","ok":true}'],
    ["sync rtt string", '{"t":"sync","ok":true,"bestRttMs":"5"}'],
    ["sync rtt negative", '{"t":"sync","ok":true,"bestRttMs":-1}'],
  ])("%s", (_label, raw) => {
    expect(decodeToHost(raw)).toBeNull();
  });

  it("accepts a 16 character name and ignores extra fields", () => {
    expect(
      decodeToHost(
        '{"t":"hello","v":1,"name":"' + "x".repeat(16) + '","extra":1}',
      ),
    ).toEqual({
      t: "hello",
      v: 1,
      name: "x".repeat(16),
    });
  });

  it("rejects non-finite numbers", () => {
    // JSON.stringify turns Infinity/NaN into null, so decode sees null.
    expect(
      decodeToHost(JSON.stringify({ t: "ping", t0: Infinity })),
    ).toBeNull();
    expect(decodeToHost('{"t":"ping","t0":1e999}')).toBeNull();
  });
});

describe("decodeToPlayer rejects", () => {
  const round = (over: Record<string, unknown>) =>
    JSON.stringify({
      t: "round",
      roundId: 1,
      targetMs: 10000,
      visibility: "blind",
      goAtHostMs: 5,
      ...over,
    });
  const reveal = (over: Record<string, unknown>) =>
    JSON.stringify({
      t: "reveal",
      roundId: 1,
      mine: { elapsedMs: 10000, place: 1 },
      points: 1,
      matchWinner: null,
      ...over,
    });

  it("bad json and unknown t", () => {
    expect(decodeToPlayer("{")).toBeNull();
    expect(decodeToPlayer('{"t":"nope"}')).toBeNull();
  });

  it("invalid targetMs", () => {
    expect(
      decodeToPlayer(
        '{"t":"round","roundId":1,"targetMs":10001,"visibility":"blind","goAtHostMs":5}',
      ),
    ).toBeNull();
    expect(decodeToPlayer(round({ targetMs: 15010 }))).toBeNull();
    expect(decodeToPlayer(round({ targetMs: 990 }))).toBeNull();
    expect(decodeToPlayer(round({ targetMs: "10000" }))).toBeNull();
  });

  it("unknown visibility", () => {
    expect(decodeToPlayer(round({ visibility: "hidden" }))).toBeNull();
    expect(decodeToPlayer(round({ visibility: undefined }))).toBeNull();
  });

  it("bad round fields", () => {
    expect(decodeToPlayer(round({ roundId: 1.2 }))).toBeNull();
    expect(decodeToPlayer(round({ goAtHostMs: "now" }))).toBeNull();
  });

  it("bad welcome and reject", () => {
    expect(
      decodeToPlayer('{"t":"welcome","playerId":1,"name":"a"}'),
    ).toBeNull();
    expect(
      decodeToPlayer(
        '{"t":"welcome","playerId":"p","name":"' + "x".repeat(17) + '"}',
      ),
    ).toBeNull();
    expect(decodeToPlayer('{"t":"reject","reason":"nope"}')).toBeNull();
  });

  it("bad pong", () => {
    expect(decodeToPlayer('{"t":"pong","t0":1}')).toBeNull();
    expect(decodeToPlayer('{"t":"pong","t0":1,"t1":2}')).toBeNull();
    expect(decodeToPlayer('{"t":"pong","t0":1,"t1":2,"t3":"3"}')).toBeNull();
  });

  it("bad reveal", () => {
    expect(decodeToPlayer(reveal({ mine: null }))).toBeNull();
    expect(
      decodeToPlayer(reveal({ mine: { elapsedMs: -5, place: 1 } })),
    ).toBeNull();
    expect(
      decodeToPlayer(reveal({ mine: { elapsedMs: 5, place: 0 } })),
    ).toBeNull();
    expect(
      decodeToPlayer(reveal({ mine: { elapsedMs: 5, place: 1.5 } })),
    ).toBeNull();
    expect(decodeToPlayer(reveal({ mine: { elapsedMs: 5 } }))).toBeNull();
    expect(decodeToPlayer(reveal({ points: -1 }))).toBeNull();
    expect(decodeToPlayer(reveal({ points: 1.5 }))).toBeNull();
    expect(decodeToPlayer(reveal({ matchWinner: 7 }))).toBeNull();
    expect(decodeToPlayer(reveal({ matchWinner: undefined }))).toBeNull();
  });
});
