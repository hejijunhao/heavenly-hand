import { describe, expect, it } from "vitest";
import { createGame, isGameOver, pendingOptions, pendingSeats, submit } from "../src/core/engine";
import type { GameConfig, Intent, SeatConfig } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";
import { all, answer, discard, isAsked, last, optionTypes, options, send, start } from "./helpers/driver";
import { JUNK, hands } from "./helpers/fixtures";
import { checkStream } from "./helpers/replay";

const catalog = defaultCatalog();
const rules = catalog.rules[0];

describe("starting a game", () => {
  it("emits gameStarted, handStarted, dealt, then the dealer's draw and a request", () => {
    const d = start({ wall: { hands: JUNK, front: "C9" } });
    expect(d.events.map((e) => e.type)).toEqual(["gameStarted", "handStarted", "dealt", "drew", "intentRequested"]);
    expect(d.events[0]).toEqual({
      seq: 0,
      type: "gameStarted",
      rules: "sg-v1",
      seed: 1,
      seats: [0, 1, 2, 3].map((seat) => ({ seat: seat, controller: "scripted", profile: null })),
    });
    expect(d.events[1]).toEqual({
      seq: 1,
      type: "handStarted",
      hand: 0,
      roundWind: "E",
      dealer: 0,
      dealerStreak: 0,
      wallSize: 148,
      deadWall: 15,
    });
  });

  it("deals thirteen tiles to each seat, ids in wall order", () => {
    const d = start({ wall: { hands: JUNK, front: "C9" } });
    const dealt = all(d.events, "dealt")[0];
    expect(dealt.hands.map((hand) => hand.length)).toEqual([13, 13, 13, 13]);
    expect(dealt.hands[0].map((tile) => tile.id)).toEqual([0, 1, 2, 3, 16, 17, 18, 19, 32, 33, 34, 35, 48]);
    expect(dealt.hands[3].map((tile) => tile.id)).toEqual([12, 13, 14, 15, 28, 29, 30, 31, 44, 45, 46, 47, 51]);
    expect(dealt.hands[1].map((tile) => tile.kind).join(" ")).toBe(JUNK[1]);
  });

  it("gives the dealer a fourteenth tile from the front as the first draw", () => {
    const d = start({ wall: { hands: JUNK, front: "C9" } });
    expect(all(d.events, "drew")[0]).toEqual({
      seq: 3,
      type: "drew",
      seat: 0,
      tile: { id: 52, kind: "C9" },
      from: "front",
      reason: "turn",
      wallLeft: 80,
    });
  });

  it("asks the seat on turn with one discard option per tile in hand", () => {
    const d = start({ wall: { hands: JUNK, front: "C9" } });
    const request = last(d, "intentRequested")!;
    expect(request.seat).toBe(0);
    expect(request.context).toBe("turn");
    expect(request.tile).toBeNull();
    expect(request.options.length).toBe(14);
    expect(request.options.every((o) => o.type === "discard" && o.seat === 0)).toBe(true);
    expect(new Set(request.options.map((o) => (o as { tileId: number }).tileId)).size).toBe(14);
    expect(pendingSeats(d.state)).toEqual([0]);
  });

  it("starts with another dealer when asked", () => {
    const d = start({ firstDealer: 2, wall: { hands: JUNK, front: "C9" } });
    expect(all(d.events, "handStarted")[0].dealer).toBe(2);
    expect(all(d.events, "dealt")[0].hands[2].map((tile) => tile.id).slice(0, 4)).toEqual([0, 1, 2, 3]);
    expect(all(d.events, "drew")[0].seat).toBe(2);
  });

  it("refuses a config it cannot use", () => {
    const good: GameConfig = { rules: "sg-v1", seed: 1, seats: [{ controller: "human" }, { controller: "ai", profile: "kai" }, { controller: "ai", profile: "kai" }, { controller: "ai", profile: "kai" }] };
    expect(() => createGame(good, catalog)).not.toThrow();
    expect(() => createGame({ ...good, rules: "nope" }, catalog)).toThrow(/Unknown rules id/);
    expect(() => createGame({ ...good, seed: -1 }, catalog)).toThrow(/seed/);
    expect(() => createGame({ ...good, seed: 1.5 }, catalog)).toThrow(/seed/);
    expect(() => createGame({ ...good, seed: 4294967296 }, catalog)).toThrow(/seed/);
    expect(() => createGame({ ...good, seats: good.seats.slice(0, 3) }, catalog)).toThrow(/four seats/);
    expect(() => createGame({ ...good, seats: [{ controller: "ai", profile: "nobody" }, ...good.seats.slice(1)] }, catalog)).toThrow(/unknown AI profile/);
    expect(() => createGame({ ...good, seats: [{ controller: "ai" }, ...good.seats.slice(1)] }, catalog)).toThrow(/unknown AI profile/);
    expect(() => createGame({ ...good, seats: [null as unknown as SeatConfig, ...good.seats.slice(1)] }, catalog)).toThrow(/must be an object/);
    expect(() => createGame({ ...good, seats: [{ controller: "robot" as unknown as "ai" }, ...good.seats.slice(1)] }, catalog)).toThrow(/unknown controller/);
    expect(() => createGame({ ...good, firstDealer: 4 }, catalog)).toThrow(/firstDealer/);
    expect(() => createGame({ ...good, maxHands: 0 }, catalog)).toThrow(/maxHands/);
    expect(() => createGame({ ...good, wall: ["C1"] }, catalog)).toThrow(/Invalid wall/);
  });
});

describe("bonus tiles", () => {
  it("replaces dealt bonus tiles from the back, dealer first, before the first draw", () => {
    const d = start({
      wall: {
        hands: hands({ 0: "C1 C4 C7 D1 D4 D7 B1 B4 B7 HE HS HW F3", 2: "C3 C6 C9 D3 D6 D9 B3 B6 B9 HE HS AC HN" }),
        front: "C9",
        back: "HN HW",
      },
    });
    const body = d.events.slice(3, 8).map((e) => e.type);
    expect(body).toEqual(["flower", "drew", "flower", "drew", "drew"]);
    expect(d.events[3]).toMatchObject({ type: "flower", seat: 0, tile: { id: 48, kind: "F3" } });
    expect(d.events[4]).toMatchObject({ type: "drew", seat: 0, tile: { id: 147, kind: "HN" }, from: "back", reason: "flower", wallLeft: 80 });
    expect(d.events[5]).toMatchObject({ type: "flower", seat: 2, tile: { kind: "AC" } });
    expect(d.events[6]).toMatchObject({ type: "drew", seat: 2, tile: { id: 146, kind: "HW" }, from: "back", reason: "flower", wallLeft: 79 });
    expect(d.events[7]).toMatchObject({ type: "drew", seat: 0, tile: { id: 52 }, from: "front", reason: "turn", wallLeft: 78 });
  });

  it("chains: a replacement that is itself a bonus tile is replaced again", () => {
    const d = start({
      wall: {
        hands: hands({ 1: "C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS F1 AP" }),
        front: "C9",
        back: "S2 AM HW HN",
      },
    });
    const flowers = all(d.events, "flower");
    expect(flowers.map((e) => e.seat)).toEqual([1, 1, 1, 1]);
    expect(flowers.map((e) => e.tile.kind)).toEqual(["F1", "S2", "AM", "AP"]);
    // Every flower is followed at once by that seat's draw from the back.
    d.events.forEach((event, i) => {
      if (event.type !== "flower") return;
      expect(d.events[i + 1]).toMatchObject({ type: "drew", seat: event.seat, from: "back", reason: "flower" });
    });
    expect(all(d.events, "drew").filter((e) => e.from === "back").map((e) => e.tile.kind)).toEqual(["S2", "AM", "HW", "HN"]);
    expect(d.state.h.hands[1].length).toBe(13);
    expect(d.state.h.bonus[1].length).toBe(4);
  });

  it("sets aside a bonus tile drawn on a turn and draws again from the back", () => {
    const d = start({ wall: { hands: JUNK, front: "F2 C9", back: "S4 HN" } });
    const types = d.events.slice(3).map((e) => e.type);
    expect(types).toEqual(["drew", "flower", "drew", "flower", "drew", "intentRequested"]);
    expect(d.events[3]).toMatchObject({ seat: 0, tile: { id: 52, kind: "F2" }, from: "front", reason: "turn" });
    expect(d.events[4]).toMatchObject({ type: "flower", seat: 0, tile: { id: 52, kind: "F2" } });
    expect(d.events[5]).toMatchObject({ seat: 0, tile: { id: 147, kind: "S4" }, from: "back", reason: "flower" });
    expect(d.events[7]).toMatchObject({ seat: 0, tile: { id: 146, kind: "HN" }, from: "back", reason: "flower", wallLeft: 78 });
    expect(options(d, 0).length).toBe(14);
  });
});

describe("draw and discard", () => {
  it("moves the turn East, South, West, North and back", () => {
    const d = start({ wall: { hands: JUNK, front: "C9 C9 C9 D9 D9 D9" } });
    const order: number[] = [];
    for (let turn = 0; turn < 6; turn++) {
      const seat = pendingSeats(d.state)[0];
      order.push(seat);
      const drawn = last(d, "drew")!;
      expect(drawn.seat).toBe(seat);
      discard(d, seat, drawn.tile.kind!);
    }
    expect(order).toEqual([0, 1, 2, 3, 0, 1]);
    expect(all(d.events, "discarded").map((e) => e.seat)).toEqual([0, 1, 2, 3, 0, 1]);
    expect(all(d.events, "drew").map((e) => e.tile.id)).toEqual([52, 53, 54, 55, 56, 57, 58]);
  });

  it("reports the wall shrinking by one per draw", () => {
    const d = start({ wall: { hands: JUNK, front: "C9 C9 C9 D9" } });
    discard(d, 0, "C9");
    discard(d, 1, "C9");
    expect(all(d.events, "drew").map((e) => e.wallLeft)).toEqual([80, 79, 78]);
    expect(all(d.events, "discarded").map((e) => e.wallLeft)).toEqual([80, 79]);
  });

  it("does not ask anyone about a discard nobody can use", () => {
    const d = start({ wall: { hands: JUNK, front: "C9 C9" } });
    const out = discard(d, 0, "HE");
    expect(out.map((e) => e.type)).toEqual(["discarded", "drew", "intentRequested"]);
    expect(out[2]).toMatchObject({ seat: 1, context: "turn" });
  });

  it("keeps a consistent stream over several turns", () => {
    const d = start({ wall: { hands: JUNK, front: "C9 C9 C9 D9 D9 D9 B9 B9" } });
    for (let turn = 0; turn < 8; turn++) {
      const seat = pendingSeats(d.state)[0];
      discard(d, seat, last(d, "drew")!.tile.kind!);
    }
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });
});

describe("intent validation", () => {
  const fresh = () => start({ wall: { hands: JUNK, front: "C9 C9" } });

  it("rejects an intent from a seat that is not being asked", () => {
    const d = fresh();
    const before = JSON.stringify(d.state);
    const out = send(d, { type: "discard", seat: 1, tileId: 4 });
    expect(out).toEqual([{ seq: 5, type: "intentRejected", seat: 1, intent: { type: "discard", seat: 1, tileId: 4 }, reason: "notYourTurn" }]);
    // Nothing moved except the sequence counter.
    expect(JSON.stringify({ ...d.state, seq: 5 })).toBe(before);
    expect(isAsked(d, 0)).toBe(true);
  });

  it("rejects an intent that was not offered and leaves the request open", () => {
    const d = fresh();
    const offered = options(d, 0);
    const bad: Intent[] = [
      { type: "discard", seat: 0, tileId: 99 },
      { type: "pong", seat: 0 },
      { type: "win", seat: 0 },
      { type: "pass", seat: 0 },
      { type: "kong", seat: 0, kongType: "concealed", kind: "C1" },
      { type: "chow", seat: 0, tileIds: [0, 1] },
      { type: "nextHand", seat: 0 },
    ];
    for (const intent of bad) {
      const out = send(d, intent);
      expect(out.length).toBe(1);
      expect(out[0]).toMatchObject({ type: "intentRejected", seat: 0, reason: "notOffered" });
    }
    expect(options(d, 0)).toEqual(offered);
    expect(discard(d, 0, "C9")[0].type).toBe("discarded");
  });

  it("rejects a seat number that is not a seat", () => {
    const d = fresh();
    expect(send(d, { type: "discard", seat: 7, tileId: 0 })[0]).toMatchObject({ type: "intentRejected", seat: -1, reason: "notYourTurn" });
    expect(send(d, { type: "discard", seat: -1, tileId: 0 })[0]).toMatchObject({ type: "intentRejected", seat: -1, reason: "notYourTurn" });
  });

  it("throws on something that is not an intent at all", () => {
    const d = fresh();
    expect(() => submit(d.state, null as unknown as Intent)).toThrow(/must be an object/);
  });

  it("accepts an equal copy of an offered intent, not only the same object", () => {
    const d = fresh();
    const offered = options(d, 0)[3] as { type: "discard"; seat: number; tileId: number };
    const out = send(d, { type: "discard", seat: 0, tileId: offered.tileId });
    expect(out[0]).toMatchObject({ type: "discarded", tile: { id: offered.tileId } });
  });

  it("hands out copies of the options: changing them does not change core", () => {
    const d = fresh();
    const request = last(d, "intentRequested")!;
    const first = request.options[0] as { tileId: number };
    const original = first.tileId;
    first.tileId = 999;
    const again = pendingOptions(d.state, 0)![0] as { tileId: number };
    expect(again.tileId).toBe(original);
    again.tileId = 998;
    expect((pendingOptions(d.state, 0)![0] as { tileId: number }).tileId).toBe(original);
  });

  it("rejects everything once the game is over", () => {
    const d = start({ maxHands: 1, wall: { hands: hands({ 0: "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1" }), front: "D1" } });
    expect(optionTypes(d, 0)).toEqual(["win", "discard"]);
    answer(d, 0, "win");
    answer(d, 0, "nextHand");
    expect(isGameOver(d.state)).toBe(true);
    expect(pendingSeats(d.state)).toEqual([]);
    const out = send(d, { type: "nextHand", seat: 0 });
    expect(out.length).toBe(1);
    expect(out[0]).toMatchObject({ type: "intentRejected", seat: 0, reason: "gameOver" });
  });
});
