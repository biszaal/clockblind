import {
  isValidTargetMs,
  parseVisibility,
  type Visibility,
  type VoidReason,
} from "@/timing";

export const PROTOCOL_VERSION = 1;

export type PlayerId = string;

export type ToHost =
  | { t: "hello"; v: number; name: string }
  | { t: "ping"; t0: number }
  | {
      t: "result";
      roundId: number;
      elapsedMs: number | null;
      voidReason: VoidReason | null;
    }
  /** Sent after each clock sync so the host can hold Start while a link is weak. */
  | { t: "sync"; ok: boolean; bestRttMs: number }
  | { t: "bye" };

export type ToPlayer =
  | { t: "welcome"; playerId: PlayerId; name: string }
  | { t: "reject"; reason: "version" | "full" | "in_match" }
  | { t: "pong"; t0: number; t1: number; t3: number }
  | {
      t: "round";
      roundId: number;
      targetMs: number;
      visibility: Visibility;
      goAtHostMs: number;
    }
  | {
      t: "reveal";
      roundId: number;
      mine: { elapsedMs: number | null; place: number | null };
      points: number;
      matchWinner: string | null;
    }
  | { t: "removed" }
  | { t: "ended" };

const MAX_NAME_LENGTH = 16;
const VOID_REASONS: readonly string[] = [
  "background",
  "too_fast",
  "second_touch",
];
const REJECT_REASONS: readonly string[] = ["version", "full", "in_match"];

/** A name as it goes on the wire: trimmed, at most 16 characters, never blank. */
export function cleanName(raw: string): string {
  return raw.trim().slice(0, MAX_NAME_LENGTH) || "Player";
}

export function encode(msg: ToHost | ToPlayer): string {
  return JSON.stringify(msg);
}

type Obj = Record<string, unknown>;

function parseObject(raw: string): Obj | null {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Obj)
      : null;
  } catch {
    return null;
  }
}

const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const isInt = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v);
const isCount = (v: unknown): v is number => isInt(v) && v >= 0;
const isName = (v: unknown): v is string =>
  typeof v === "string" && v.length >= 1 && v.length <= MAX_NAME_LENGTH;
const isNullOr = (v: unknown, ok: (x: unknown) => boolean): boolean =>
  v === null || ok(v);

export function decodeToHost(raw: string): ToHost | null {
  const o = parseObject(raw);
  if (!o) return null;
  switch (o.t) {
    case "hello":
      return isNum(o.v) && isName(o.name)
        ? { t: "hello", v: o.v, name: o.name }
        : null;
    case "ping":
      return isNum(o.t0) ? { t: "ping", t0: o.t0 } : null;
    case "result": {
      const { roundId, elapsedMs, voidReason } = o;
      if (!isInt(roundId) || !isNullOr(elapsedMs, isCount)) return null;
      if (
        voidReason !== null &&
        !(typeof voidReason === "string" && VOID_REASONS.includes(voidReason))
      ) {
        return null;
      }
      return {
        t: "result",
        roundId,
        elapsedMs: elapsedMs as number | null,
        voidReason: voidReason as VoidReason | null,
      };
    }
    case "sync":
      return typeof o.ok === "boolean" && isNum(o.bestRttMs) && o.bestRttMs >= 0
        ? { t: "sync", ok: o.ok, bestRttMs: o.bestRttMs }
        : null;
    case "bye":
      return { t: "bye" };
    default:
      return null;
  }
}

export function decodeToPlayer(raw: string): ToPlayer | null {
  const o = parseObject(raw);
  if (!o) return null;
  switch (o.t) {
    case "welcome":
      return typeof o.playerId === "string" && isName(o.name)
        ? { t: "welcome", playerId: o.playerId, name: o.name }
        : null;
    case "reject":
      return typeof o.reason === "string" && REJECT_REASONS.includes(o.reason)
        ? { t: "reject", reason: o.reason as "version" | "full" | "in_match" }
        : null;
    case "pong":
      return isNum(o.t0) && isNum(o.t1) && isNum(o.t3)
        ? { t: "pong", t0: o.t0, t1: o.t1, t3: o.t3 }
        : null;
    case "round": {
      const visibility = parseVisibility(o.visibility);
      if (
        !isInt(o.roundId) ||
        !isNum(o.targetMs) ||
        !isValidTargetMs(o.targetMs) ||
        visibility === null ||
        !isNum(o.goAtHostMs)
      ) {
        return null;
      }
      return {
        t: "round",
        roundId: o.roundId,
        targetMs: o.targetMs,
        visibility,
        goAtHostMs: o.goAtHostMs,
      };
    }
    case "reveal": {
      const mine = o.mine;
      if (typeof mine !== "object" || mine === null || Array.isArray(mine))
        return null;
      const { elapsedMs, place } = mine as Obj;
      if (
        !isInt(o.roundId) ||
        !isNullOr(elapsedMs, isCount) ||
        !isNullOr(place, (p) => isInt(p) && p >= 1) ||
        !isCount(o.points) ||
        !isNullOr(o.matchWinner, (w) => typeof w === "string")
      ) {
        return null;
      }
      return {
        t: "reveal",
        roundId: o.roundId,
        mine: {
          elapsedMs: elapsedMs as number | null,
          place: place as number | null,
        },
        points: o.points,
        matchWinner: o.matchWinner as string | null,
      };
    }
    case "removed":
      return { t: "removed" };
    case "ended":
      return { t: "ended" };
    default:
      return null;
  }
}
