import { describe, expect, it } from "vitest";
import { createGame } from "../src/core/engine";
import type { GameEvent, SeatConfig } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";
import { aiPolicy, playGame, tsumogiri } from "../src/headless/play";

const catalog = defaultCatalog();
const AI_TABLE: SeatConfig[] = [
  { controller: "ai", profile: "balanced" },
  { controller: "ai", profile: "kai" },
  { controller: "ai", profile: "ah-ma" },
  { controller: "ai", profile: "pak-rahim" },
];

function fullGame(seed: number): GameEvent[] {
  return createGame({ rules: "sg-v1", seed: seed, seats: AI_TABLE }, defaultCatalog()).events;
}

/** Walks any JSON-like value and reports what is not plain data. */
function problemsIn(value: unknown, path: string, out: string[]): void {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isInteger(value)) out.push(path + " is not an integer: " + value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => problemsIn(item, path + "[" + i + "]", out));
    return;
  }
  if (typeof value === "object") {
    if (Object.getPrototypeOf(value) !== Object.prototype) out.push(path + " is not a plain object");
    for (const [key, item] of Object.entries(value as object)) problemsIn(item, path + "." + key, out);
    return;
  }
  out.push(path + " is a " + typeof value);
}

describe("determinism", () => {
  it("gives the same complete event stream for the same seed, every run", () => {
    for (const seed of [1, 2, 3, 99, 12345, 4294967295]) {
      const a = JSON.stringify(fullGame(seed));
      const b = JSON.stringify(fullGame(seed));
      const c = JSON.stringify(fullGame(seed));
      expect(a).toBe(b);
      expect(b).toBe(c);
    }
  });

  it("gives the same wall and deal for the same seed", () => {
    const a = fullGame(7);
    const b = fullGame(7);
    expect(a[2]).toEqual(b[2]);
    expect(a[2].type).toBe("dealt");
  });

  it("gives a different game for a different seed", () => {
    expect(JSON.stringify(fullGame(1))).not.toBe(JSON.stringify(fullGame(2)));
  });

  it("does not depend on what was played before in the same process", () => {
    const first = JSON.stringify(fullGame(31));
    for (let seed = 100; seed < 110; seed++) fullGame(seed);
    expect(JSON.stringify(fullGame(31))).toBe(first);
  });

  it("is the same whether a seat is played inside core or answered from outside by the same AI", () => {
    // Seat 0 as an AI seat, and seat 0 as a human seat answered by that AI's
    // policy, must make the same moves: the only difference is the requests.
    const profile = catalog.ai.profiles.find((p) => p.id === "balanced")!;
    for (const seed of [5, 6, 7]) {
      const inside = createGame({ rules: "sg-v1", seed: seed, seats: AI_TABLE, maxHands: 1 }, catalog).events;
      const seats: SeatConfig[] = [{ controller: "human" }, AI_TABLE[1], AI_TABLE[2], AI_TABLE[3]];
      const outside = playGame({ rules: "sg-v1", seed: seed, seats: seats, maxHands: 1 }, catalog, [aiPolicy(profile), null, null, null]).events;
      const strip = (events: GameEvent[]) =>
        events
          .filter((e) => e.type !== "intentRequested" && e.type !== "gameStarted")
          .map((e) => JSON.stringify({ ...e, seq: 0 }));
      expect(strip(outside)).toEqual(strip(inside));
    }
  });

  it("replays exactly from the recorded intents", () => {
    const seats: SeatConfig[] = [{ controller: "scripted" }, AI_TABLE[1], { controller: "scripted" }, AI_TABLE[3]];
    const config = { rules: "sg-v1", seed: 17, seats: seats, maxHands: 2 };
    const first = playGame(config, catalog, [tsumogiri, null, tsumogiri, null]);
    let next = 0;
    const replay = playGame(config, catalog, [() => first.intents[next++], null, () => first.intents[next++], null]);
    expect(replay.events).toEqual(first.events);
    expect(next).toBe(first.intents.length);
  });
});

describe("events are plain data", () => {
  it("survive a JSON round trip unchanged", () => {
    const events = fullGame(3);
    expect(JSON.parse(JSON.stringify(events))).toEqual(events);
  });

  it("hold only strings, integers, booleans, arrays, nulls and plain objects", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const problems: string[] = [];
      fullGame(seed).forEach((event, i) => problemsIn(event, "events[" + i + "]", problems));
      expect(problems).toEqual([]);
    }
  });

  it("have no undefined values", () => {
    const events = fullGame(4);
    for (const event of events) {
      const keys = Object.keys(event);
      const back = Object.keys(JSON.parse(JSON.stringify(event)));
      expect(back).toEqual(keys);
    }
  });

  it("number seq from 0 upward with no gaps", () => {
    const events = fullGame(5);
    events.forEach((event, i) => expect(event.seq).toBe(i));
  });
});
