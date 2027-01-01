import { describe, expect, it } from "vitest";
import { createGame } from "../src/core/engine";
import { kindCode } from "../src/core/tiles";
import type { SeatConfig } from "../src/core/types";
import { shuffledWall } from "../src/core/wall";
import { defaultCatalog } from "../src/data/catalog";
import { all, answer, discard, last, start, tsumogiriUntil } from "./helpers/driver";
import type { Driver } from "./helpers/driver";
import { JUNK, hands } from "./helpers/fixtures";
import { checkStream, dealPassesIn } from "./helpers/replay";

const catalog = defaultCatalog();
const rules = catalog.rules[0];
const DRAGON_WAIT = "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1";
const AI_TABLE: SeatConfig[] = [
  { controller: "ai", profile: "balanced" },
  { controller: "ai", profile: "kai" },
  { controller: "ai", profile: "ah-ma" },
  { controller: "ai", profile: "pak-rahim" },
];

const handOver = (d: Driver): boolean => last(d, "handEnded") !== undefined;

describe("a drawn hand", () => {
  // Four seats that never claim and never win.
  const drawn = () => {
    const d = start({ maxHands: null, wall: { hands: JUNK } });
    tsumogiriUntil(d, handOver);
    return d;
  };

  it("ends when fifteen tiles remain in the wall", () => {
    const d = drawn();
    expect(last(d, "handDrawn")).toMatchObject({ reason: "wallExhausted", wallLeft: 0 });
    // 148 tiles, 52 dealt, 15 left: 81 were drawn.
    const drew = all(d.events, "drew");
    expect(drew.length).toBe(81);
    expect(drew[drew.length - 1].wallLeft).toBe(0);
    expect(d.state.h.back - d.state.h.front + 1).toBe(15);
    expect(all(d.events, "won")).toEqual([]);
    expect(all(d.events, "scored")).toEqual([]);
  });

  it("lets the last tile be drawn and discarded before the hand is called", () => {
    const d = drawn();
    const types = d.events.map((e) => e.type);
    const at = types.lastIndexOf("handDrawn");
    expect(types[at - 1]).toBe("discarded");
    expect(types.slice(at)).toEqual(["handDrawn", "handEnded", "intentRequested"]);
  });

  it("changes no scores and keeps the deal with East", () => {
    const d = drawn();
    expect(d.state.scores).toEqual([0, 0, 0, 0]);
    const ended = last(d, "handEnded")!;
    expect(ended).toMatchObject({ result: "draw", dealerStays: true, nextDealer: 0 });
    expect(ended.hands.map((hand) => hand.length)).toEqual([13, 13, 13, 13]);
    const out = answer(d, 0, "nextHand");
    expect(out[0]).toMatchObject({ type: "handStarted", hand: 1, dealer: 0, dealerStreak: 1, roundWind: "E" });
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("is called during the deal if the dealt bonus tiles use up the wall", () => {
    // One drawable tile and two dealt flowers: the first is replaced, the second cannot be.
    const short = defaultCatalog();
    short.rules[0].deadWall = 95;
    const d = start({
      catalog: short,
      wall: { hands: hands({ 0: "C1 C4 C7 D1 D4 D7 B1 B4 B7 HE HS F1 F2" }), back: "HW" },
    });
    expect(d.events.slice(3).map((e) => e.type)).toEqual(["flower", "drew", "flower", "handDrawn", "handEnded", "intentRequested"]);
    expect(last(d, "handEnded")).toMatchObject({ result: "draw", dealerStays: true });
    expect(last(d, "handEnded")!.hands[0].length).toBe(12);
    expect(d.state.h.bonus[0].length).toBe(2);
  });

  it("is also called when a bonus tile cannot be replaced", () => {
    // One drawable tile, and it is a flower: it is set aside, and that is the end.
    const short = defaultCatalog();
    short.rules[0].deadWall = 95;
    const d = start({ catalog: short, wall: { hands: JUNK, front: "F1" } });
    expect(d.events.slice(3).map((e) => e.type)).toEqual(["drew", "flower", "handDrawn", "handEnded", "intentRequested"]);
    expect(last(d, "handEnded")!.hands[0].length).toBe(13);
  });
});

describe("the deal", () => {
  it("stays with East when East wins", () => {
    const d = start({ maxHands: null, wall: { hands: hands({ 0: DRAGON_WAIT }), front: "D1" } });
    answer(d, 0, "win");
    expect(last(d, "handEnded")).toMatchObject({ result: "win", dealerStays: true, nextDealer: 0 });
    const out = answer(d, 0, "nextHand");
    expect(out[0]).toMatchObject({ type: "handStarted", hand: 1, dealer: 0, dealerStreak: 1 });
    expect(dealPassesIn(d.events)).toBe(0);
  });

  it("passes to the next seat when anyone else wins", () => {
    const d = start({ maxHands: null, wall: { hands: hands({ 1: DRAGON_WAIT }), front: "D9 D9" } });
    discard(d, 0, "D1");
    answer(d, 1, "win");
    expect(last(d, "handEnded")).toMatchObject({ result: "win", dealerStays: false, nextDealer: 1 });
    const out = answer(d, 0, "nextHand");
    expect(out[0]).toMatchObject({ type: "handStarted", hand: 1, dealer: 1, dealerStreak: 0 });
    // The new dealer is dealt first and draws first.
    expect(all(out, "dealt")[0].hands[1].map((tile) => tile.id).slice(0, 4)).toEqual([0, 1, 2, 3]);
    expect(all(out, "drew").filter((e) => e.from === "front")[0].seat).toBe(1);
  });

  it("wraps from seat 3 back to seat 0", () => {
    const d = start({
      maxHands: null,
      firstDealer: 3,
      wall: { hands: [DRAGON_WAIT, JUNK[1], JUNK[2], JUNK[0]], front: "D9 D9" },
    });
    discard(d, 3, "D1");
    answer(d, 0, "win");
    expect(last(d, "handEnded")).toMatchObject({ dealerStays: false, nextDealer: 0 });
  });

  it("uses the explicit wall for the first hand only: later hands are shuffled from the seed", () => {
    const d = start({ maxHands: null, seed: 77, wall: { hands: hands({ 0: DRAGON_WAIT }), front: "D1" } });
    answer(d, 0, "win");
    const out = answer(d, 0, "nextHand");
    // Hand 1 is the seed's hand 1, whatever happened in hand 0: tile ids are
    // wall positions, so the dealt tiles must match the shuffled wall.
    const wall = shuffledWall(77, 1);
    for (const hand of all(out, "dealt")[0].hands) {
      for (const tile of hand) expect(tile.kind).toBe(kindCode(wall[tile.id]));
    }
  });
});

describe("a round", () => {
  const fullGame = (seed: number, firstDealer: number) =>
    createGame({ rules: "sg-v1", seed: seed, seats: AI_TABLE, firstDealer: firstDealer }, catalog).events;

  it("ends when the deal has passed four times, for many seeds", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const firstDealer = seed % 4;
      const events = fullGame(seed, firstDealer);
      const summary = checkStream(events, rules);
      expect(summary.finished).toBe(true);
      expect(summary.rejected).toBe(0);
      expect(dealPassesIn(events)).toBe(4);
      const ends = all(events, "handEnded");
      // The last hand is the one where the deal passes for the fourth time,
      // which brings it back to the seat that dealt first.
      expect(ends[ends.length - 1].dealerStays).toBe(false);
      expect(ends[ends.length - 1].nextDealer).toBe(firstDealer);
      expect(ends.length).toBeGreaterThanOrEqual(4);
      expect(events[events.length - 1]).toMatchObject({ type: "gameEnded", handsPlayed: ends.length });
    }
  });

  it("gives every seat the deal once, in turn order", () => {
    const events = fullGame(5, 1);
    const dealers: number[] = [];
    for (const event of all(events, "handStarted")) {
      if (dealers[dealers.length - 1] !== event.dealer) dealers.push(event.dealer);
    }
    expect(dealers).toEqual([1, 2, 3, 0]);
  });

  it("counts the dealer's streak and resets it when the deal passes", () => {
    for (let seed = 1; seed <= 40; seed++) {
      let streak = 0;
      const events = fullGame(seed, 0);
      const starts = all(events, "handStarted");
      const ends = all(events, "handEnded");
      for (let i = 0; i < starts.length; i++) {
        expect(starts[i].dealerStreak).toBe(streak);
        expect(starts[i].hand).toBe(i);
        streak = ends[i].dealerStays ? streak + 1 : 0;
      }
    }
  });

  it("is an East round throughout in v1", () => {
    const events = fullGame(9, 0);
    expect(all(events, "handStarted").every((e) => e.roundWind === "E")).toBe(true);
  });

  it("reports final scores that are the running totals and sum to zero", () => {
    const events = fullGame(11, 2);
    const ended = events[events.length - 1];
    if (ended.type !== "gameEnded") throw new Error("the game did not end");
    const scored = all(events, "scored");
    expect(ended.scores).toEqual(scored.length > 0 ? scored[scored.length - 1].scores : [0, 0, 0, 0]);
    expect(ended.scores.reduce((sum, value) => sum + value, 0)).toBe(0);
  });

  it("plays more rounds, with the prevailing wind moving on, when config says so", () => {
    const long = defaultCatalog();
    long.rules[0].rounds = 2;
    const events = createGame({ rules: "sg-v1", seed: 3, seats: AI_TABLE }, long).events;
    expect(() => checkStream(events, long.rules[0])).not.toThrow();
    expect(dealPassesIn(events)).toBe(8);
    const winds = all(events, "handStarted").map((e) => e.roundWind);
    expect(new Set(winds)).toEqual(new Set(["E", "S"]));
    expect(winds.indexOf("S")).toBeGreaterThanOrEqual(4);
    expect(winds.lastIndexOf("E")).toBeLessThan(winds.indexOf("S"));
  });

  it("stops after maxHands when that is set", () => {
    const events = createGame({ rules: "sg-v1", seed: 4, seats: AI_TABLE, maxHands: 2 }, catalog).events;
    expect(all(events, "handEnded").length).toBe(2);
    expect(events[events.length - 1]).toMatchObject({ type: "gameEnded", handsPlayed: 2 });
  });

  it("asks the lowest non-AI seat to continue, and ends the game after the last hand", () => {
    const seats: SeatConfig[] = [AI_TABLE[0], { controller: "human" }, { controller: "scripted" }, AI_TABLE[3]];
    const d = start({ seats: seats, maxHands: 1, seed: 21 });
    tsumogiriUntil(d, handOver);
    expect(last(d, "intentRequested")).toMatchObject({ seat: 1, context: "handEnd" });
    const out = answer(d, 1, "nextHand");
    expect(out.map((e) => e.type)).toEqual(["gameEnded"]);
  });
});
