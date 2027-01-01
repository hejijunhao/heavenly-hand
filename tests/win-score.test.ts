import { describe, expect, it } from "vitest";
import { defaultCatalog } from "../src/data/catalog";
import { all, answer, discard, isAsked, last, optionTypes, start } from "./helpers/driver";
import { JUNK, hands } from "./helpers/fixtures";
import { checkStream } from "./helpers/replay";

const rules = defaultCatalog().rules[0];

// Nine characters in three runs, a pong of red dragons, waiting on D1 for the pair.
const DRAGON_WAIT = "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1";
// The same shape with no tai in it: two suits, no honours.
const NO_TAI_WAIT = "C1 C2 C3 C4 C5 C6 C7 C8 C9 D5 D5 D5 D1";

describe("a self-drawn win", () => {
  const setup = () => start({ wall: { hands: hands({ 0: DRAGON_WAIT }), front: "D1" } });

  it("is offered on the draw, before the discards", () => {
    const d = setup();
    expect(optionTypes(d, 0)).toEqual(["win", "discard"]);
  });

  it("emits won with the decomposition that was scored", () => {
    const d = setup();
    const out = answer(d, 0, "win");
    expect(out.map((e) => e.type)).toEqual(["won", "scored", "handEnded", "intentRequested"]);
    const won = last(d, "won")!;
    expect(won).toMatchObject({ seat: 0, winType: "selfDraw", from: null, tile: { id: 52, kind: "D1" }, special: null, melds: [], bonus: [] });
    expect(won.concealed.length).toBe(14);
    expect(won.sets.map((set) => set.type + " " + set.tiles.map((t) => t.kind).join(""))).toEqual([
      "chow C1C2C3",
      "chow C4C5C6",
      "chow C7C8C9",
      "pong HZHZHZ",
    ]);
    expect(won.sets.every((set) => set.concealed && set.from === null)).toBe(true);
    expect(won.pair.map((t) => t.kind)).toEqual(["D1", "D1"]);
  });

  it("is paid by all three other seats", () => {
    const d = setup();
    answer(d, 0, "win");
    expect(last(d, "scored")).toEqual({
      seq: last(d, "scored")!.seq,
      type: "scored",
      seat: 0,
      tai: 1,
      taiUncapped: 1,
      items: [{ rule: "dragonPong", count: 1, tai: 1 }],
      payments: [
        { from: 1, to: 0, amount: 2 },
        { from: 2, to: 0, amount: 2 },
        { from: 3, to: 0, amount: 2 },
      ],
      scores: [6, -2, -2, -2],
    });
  });

  it("ends the hand and shows every seat's tiles", () => {
    const d = setup();
    answer(d, 0, "win");
    const ended = last(d, "handEnded")!;
    expect(ended.result).toBe("win");
    expect(ended.hands.map((hand) => hand.length)).toEqual([14, 13, 13, 13]);
    expect(ended.hands.flat().every((tile) => tile.kind !== null)).toBe(true);
    expect(last(d, "intentRequested")).toMatchObject({ seat: 0, context: "handEnd", tile: null, options: [{ type: "nextHand", seat: 0 }] });
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("can be passed up by discarding", () => {
    const d = setup();
    const out = discard(d, 0, "D1");
    expect(out[0].type).toBe("discarded");
    expect(all(d.events, "won")).toEqual([]);
  });
});

describe("a win on a discard", () => {
  const setup = () => {
    const d = start({ wall: { hands: hands({ 1: DRAGON_WAIT }), front: "D9 D9" } });
    discard(d, 0, "D1");
    return d;
  };

  it("is offered to the seat that can use the tile", () => {
    const d = setup();
    expect(last(d, "intentRequested")).toMatchObject({ seat: 1, context: "claim", tile: { kind: "D1" } });
    expect(optionTypes(d, 1)).toEqual(["win", "pass"]);
  });

  it("is paid by the shooter alone", () => {
    const d = setup();
    answer(d, 1, "win");
    expect(last(d, "won")).toMatchObject({ seat: 1, winType: "discard", from: 0 });
    const scored = last(d, "scored")!;
    expect(scored.payments).toEqual([{ from: 0, to: 1, amount: 4 }]);
    expect(scored.scores).toEqual([-4, 4, 0, 0]);
  });

  it("moves the tile from the discard pool into the winner's hand", () => {
    const d = setup();
    answer(d, 1, "win");
    const won = last(d, "won")!;
    expect(won.concealed.length).toBe(14);
    expect(won.concealed.map((t) => t.id)).toContain(won.tile.id);
    expect(d.state.h.discards[0]).toEqual([]);
    expect(last(d, "handEnded")!.hands.map((hand) => hand.length)).toEqual([13, 14, 13, 13]);
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("can be declined, and play goes on", () => {
    const d = setup();
    const out = answer(d, 1, "pass");
    expect(out[0]).toMatchObject({ type: "drew", seat: 1 });
    expect(all(d.events, "won")).toEqual([]);
  });
});

describe("the one-tai minimum", () => {
  it("does not offer a self-drawn win on a complete hand with no tai", () => {
    const d = start({ wall: { hands: hands({ 0: NO_TAI_WAIT }), front: "D1" } });
    expect(optionTypes(d, 0)).toEqual(["discard"]);
  });

  it("does not ask a seat about a discard that completes a hand with no tai", () => {
    const d = start({ wall: { hands: hands({ 1: NO_TAI_WAIT }), front: "D9 D9" } });
    const out = discard(d, 0, "D1");
    expect(out.map((e) => e.type)).toEqual(["discarded", "drew", "intentRequested"]);
    expect(out[2]).toMatchObject({ seat: 1, context: "turn" });
  });

  it("offers the same win once a bonus tile gives it a tai", () => {
    // Seat 1 is dealt an animal in place of the D1 and draws the D1 as its replacement.
    const d = start({
      wall: { hands: hands({ 1: "C1 C2 C3 C4 C5 C6 C7 C8 C9 D5 D5 D5 AM" }), front: "D9 D9", back: "D1" },
    });
    discard(d, 0, "D1");
    expect(optionTypes(d, 1)).toEqual(["win", "pass"]);
    answer(d, 1, "win");
    expect(last(d, "scored")!.items).toEqual([{ rule: "animal", count: 1, tai: 1 }]);
    expect(last(d, "won")!.bonus.map((t) => t.kind)).toEqual(["AM"]);
  });

  it("offers a no-tai hand the win on a flower's replacement tile", () => {
    // F2 is not East's flower, so the only tai is the replacement itself.
    const d = start({ wall: { hands: hands({ 0: NO_TAI_WAIT }), front: "F2", back: "D1" } });
    expect(optionTypes(d, 0)).toEqual(["win", "discard"]);
    answer(d, 0, "win");
    expect(last(d, "won")).toMatchObject({ winType: "replacement", tile: { id: 147, kind: "D1" } });
    expect(last(d, "scored")!.items).toEqual([{ rule: "replacementWin", count: 1, tai: 1 }]);
  });

  it("counts a seat's own flower", () => {
    // F1 is East's flower: one tai for it, one for the replacement win.
    const d = start({ wall: { hands: hands({ 0: NO_TAI_WAIT }), front: "F1", back: "D1" } });
    answer(d, 0, "win");
    expect(last(d, "scored")!.items).toEqual([
      { rule: "seatFlower", count: 1, tai: 1 },
      { rule: "replacementWin", count: 1, tai: 1 },
    ]);
    expect(last(d, "scored")!.tai).toBe(2);
    expect(last(d, "scored")!.scores).toEqual([12, -4, -4, -4]);
  });
});

describe("the tai cap", () => {
  it("pays five tai for a hand worth six", () => {
    // All pongs (2) in one suit (4).
    const d = start({ wall: { hands: hands({ 0: "C1 C1 C1 C3 C3 C3 C5 C5 C5 C7 C7 C7 C9" }), front: "C9" } });
    answer(d, 0, "win");
    const scored = last(d, "scored")!;
    expect(scored.items).toEqual([
      { rule: "allPongs", count: 1, tai: 2 },
      { rule: "fullFlush", count: 1, tai: 4 },
    ]);
    expect(scored.taiUncapped).toBe(6);
    expect(scored.tai).toBe(5);
    expect(scored.payments.map((p) => p.amount)).toEqual([32, 32, 32]);
    expect(scored.scores).toEqual([96, -32, -32, -32]);
  });

  it("charges the shooter four times the capped points", () => {
    const d = start({
      wall: {
        hands: hands({
          1: "C1 C1 C1 C3 C3 C3 C5 C5 C5 C7 C7 C7 C9",
          2: "C6 C8 D3 D6 D9 B3 B6 B9 HE HS HW HN HZ",
          3: "C4 C6 C8 D1 D4 D7 B1 B4 B7 HZ HF HB HE",
        }),
        front: "C9",
      },
    });
    discard(d, 0, "C9");
    answer(d, 1, "win");
    expect(last(d, "scored")!.payments).toEqual([{ from: 0, to: 1, amount: 64 }]);
  });
});

describe("the scored reading", () => {
  it("reads 111222333 as three pongs when that scores more", () => {
    const d = start({
      wall: {
        hands: hands({ 0: "C1 C1 C1 C2 C2 C2 C3 C3 C3 D7 D7 D7 HN", 1: "C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HZ HF", 2: "C6 C9 D3 D6 D9 B3 B6 B9 HE HS HW HZ HF" }),
        front: "HN",
      },
    });
    answer(d, 0, "win");
    expect(last(d, "won")!.sets.map((set) => set.type)).toEqual(["pong", "pong", "pong", "pong"]);
    expect(last(d, "scored")!.items).toEqual([{ rule: "allPongs", count: 1, tai: 2 }]);
  });

  it("lists melds on the table first, then the concealed sets", () => {
    // Seat 1 pongs HZ from seat 0, then wins on D1 from seat 0 later.
    const d = start({
      wall: {
        hands: [JUNK[0].replace("HN", "HZ"), "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ D1 B5", JUNK[2], JUNK[0].replace("HE", "HB")],
        front: "D9 D9 D9 B9 B9",
      },
    });
    discard(d, 0, "HZ");
    answer(d, 1, "pong");
    discard(d, 1, "B5");
    // Seats 2, 3 and 0 draw and discard; seat 0 throws its D1.
    discard(d, 2, last(d, "drew")!.tile.kind!);
    discard(d, 3, last(d, "drew")!.tile.kind!);
    discard(d, 0, "D1");
    expect(isAsked(d, 1)).toBe(true);
    answer(d, 1, "win");
    const won = last(d, "won")!;
    expect(won.melds.length).toBe(1);
    expect(won.sets[0]).toMatchObject({ type: "pong", concealed: false, from: 0 });
    expect(won.sets.slice(1).every((set) => set.concealed)).toBe(true);
    expect(won.concealed.length).toBe(11);
    expect(last(d, "scored")!.items).toEqual([{ rule: "dragonPong", count: 1, tai: 1 }]);
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });
});
