import { describe, expect, it } from "vitest";
import type { Intent } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";
import { all, answer, chow, discard, isAsked, last, optionTypes, options, start } from "./helpers/driver";
import type { Driver } from "./helpers/driver";
import { JUNK, hands } from "./helpers/fixtures";
import { checkStream } from "./helpers/replay";

const rules = defaultCatalog().rules[0];

function kindsOfChow(d: Driver, option: Intent): string {
  if (option.type !== "chow") return "";
  return option.tileIds.map((id) => d.kinds.get(id)).join(" ");
}

describe("chow", () => {
  // Seat 0 draws C3 and throws it. Seat 1 sits next and holds C1 C2 C4 C5.
  // Seat 2 also holds C2 C4 but is not next in turn.
  const setup = () =>
    start({
      wall: {
        hands: hands({
          1: "C1 C2 C4 C5 D2 D5 D8 B2 B5 B8 HE HS HW",
          2: "C2 C4 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN",
        }),
        front: "C3 D9 B9",
      },
    });

  it("offers every possible run to the next seat, lowest first, plus pass", () => {
    const d = setup();
    const out = discard(d, 0, "C3");
    expect(out.map((e) => e.type)).toEqual(["discarded", "intentRequested"]);
    expect(out[1]).toMatchObject({ seat: 1, context: "claim", tile: { id: 52, kind: "C3" } });
    const open = options(d, 1);
    expect(open.map((o) => o.type)).toEqual(["chow", "chow", "chow", "pass"]);
    expect(open.slice(0, 3).map((o) => kindsOfChow(d, o))).toEqual(["C1 C2", "C2 C4", "C4 C5"]);
  });

  it("is only offered to the seat next in turn after the discarder", () => {
    const d = setup();
    discard(d, 0, "C3");
    expect(isAsked(d, 1)).toBe(true);
    expect(isAsked(d, 2)).toBe(false);
    expect(isAsked(d, 3)).toBe(false);
  });

  it("forms the meld low to high and gives the claimer the turn, with no draw", () => {
    const d = setup();
    discard(d, 0, "C3");
    const out = chow(d, 1, "C2", "C4");
    expect(out.map((e) => e.type)).toEqual(["claimed", "intentRequested"]);
    const claimed = out[0];
    expect(claimed).toMatchObject({ type: "claimed", seat: 1, from: 0, claim: "chow", tile: { id: 52, kind: "C3" } });
    if (claimed.type !== "claimed") throw new Error("unreachable");
    expect(claimed.meld.type).toBe("chow");
    expect(claimed.meld.tiles.map((t) => t.kind)).toEqual(["C2", "C3", "C4"]);
    expect(claimed.meld.concealed).toBe(false);
    expect(claimed.meld.from).toBe(0);
    // Ten tiles left plus nothing drawn: eleven to choose a discard from.
    expect(out[1]).toMatchObject({ seat: 1, context: "turn" });
    expect(optionTypes(d, 1)).toEqual(["discard"]);
    expect(options(d, 1).length).toBe(11);
  });

  it("takes the discard out of the discarder's pool and play goes on from the claimer", () => {
    const d = setup();
    discard(d, 0, "C3");
    chow(d, 1, "C1", "C2");
    expect(d.state.h.discards[0]).toEqual([]);
    const out = discard(d, 1, "HE");
    expect(out.map((e) => e.type)).toEqual(["discarded", "drew", "intentRequested"]);
    expect(out[1]).toMatchObject({ seat: 2, from: "front" });
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("can be declined: the next seat then draws", () => {
    const d = setup();
    discard(d, 0, "C3");
    const out = answer(d, 1, "pass");
    expect(out.map((e) => e.type)).toEqual(["drew", "intentRequested"]);
    expect(out[0]).toMatchObject({ seat: 1, from: "front", reason: "turn" });
    expect(d.state.h.discards[0].length).toBe(1);
  });

  it("is not offered across the end of a suit or for honours", () => {
    // Seat 1 holds C8 C9 and D2: C8 C9 D1 is not a run. It holds HE HW: HE HS HW is not a run.
    const setup2 = () =>
      start({
        wall: {
          hands: hands({ 1: "C8 C9 D2 D5 D8 B2 B5 B8 HE HW HN HZ HF" }),
          front: "D9 D9",
        },
      });
    for (const code of ["D1", "HS"]) {
      const d = setup2();
      const out = discard(d, 0, code);
      expect(out.map((e) => e.type)).toEqual(["discarded", "drew", "intentRequested"]);
      expect(out[2]).toMatchObject({ seat: 1, context: "turn" });
    }
  });
});

describe("pong", () => {
  // Seat 0 throws C3. Seat 2 holds a pair of C3.
  const setup = () =>
    start({
      wall: {
        hands: hands({ 2: "C3 C3 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN" }),
        front: "C3 D9 B9 B9",
      },
    });

  it("is offered to any seat holding a pair, whoever discarded", () => {
    const d = setup();
    discard(d, 0, "C3");
    expect(isAsked(d, 1)).toBe(false);
    expect(options(d, 2)).toEqual([
      { type: "pong", seat: 2 },
      { type: "pass", seat: 2 },
    ]);
  });

  it("forms the meld and the turn jumps to the claimer", () => {
    const d = setup();
    discard(d, 0, "C3");
    const out = answer(d, 2, "pong");
    expect(out.map((e) => e.type)).toEqual(["claimed", "intentRequested"]);
    if (out[0].type !== "claimed") throw new Error("unreachable");
    expect(out[0]).toMatchObject({ seat: 2, from: 0, claim: "pong" });
    expect(out[0].meld.tiles.map((t) => t.kind)).toEqual(["C3", "C3", "C3"]);
    expect(out[0].meld.tiles.map((t) => t.id)).toContain(52);
    expect(optionTypes(d, 2)).toEqual(["discard"]);
    // Seat 1 lost its turn: after seat 2 discards, seat 3 draws.
    const next = discard(d, 2, "HE");
    expect(next[1]).toMatchObject({ type: "drew", seat: 3 });
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("is not offered to the discarder for its own tile", () => {
    const d = start({
      wall: { hands: hands({ 0: "C3 C3 C4 D1 D4 D7 B1 B4 B7 HE HS HW HN" }), front: "C3 D9" },
    });
    const out = discard(d, 0, "C3");
    expect(out.map((e) => e.type)).toEqual(["discarded", "drew", "intentRequested"]);
  });
});

describe("exposed kong", () => {
  const setup = () =>
    start({
      wall: {
        hands: hands({
          2: "C6 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN HZ",
          3: "C3 C3 C3 D1 D4 D7 B1 B4 B7 HZ HF HB HE",
        }),
        front: "C3 D9",
        back: "B9",
      },
    });

  it("is offered along with pong when a seat holds three", () => {
    const d = setup();
    discard(d, 0, "C3");
    expect(options(d, 3)).toEqual([
      { type: "kong", seat: 3, kongType: "exposed", kind: "C3" },
      { type: "pong", seat: 3 },
      { type: "pass", seat: 3 },
    ]);
  });

  it("takes four tiles, draws a replacement from the back, and may then discard", () => {
    const d = setup();
    discard(d, 0, "C3");
    const out = answer(d, 3, "kong");
    expect(out.map((e) => e.type)).toEqual(["claimed", "drew", "intentRequested"]);
    if (out[0].type !== "claimed") throw new Error("unreachable");
    expect(out[0]).toMatchObject({ seat: 3, from: 0, claim: "kong" });
    expect(out[0].meld).toMatchObject({ type: "kong", concealed: false, from: 0 });
    expect(out[0].meld.tiles.map((t) => t.kind)).toEqual(["C3", "C3", "C3", "C3"]);
    expect(out[1]).toMatchObject({ seat: 3, tile: { id: 147, kind: "B9" }, from: "back", reason: "kong" });
    expect(options(d, 3).length).toBe(11);
    const next = discard(d, 3, "B9");
    expect(next[1]).toMatchObject({ type: "drew", seat: 0 });
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("can be taken as a plain pong instead", () => {
    const d = setup();
    discard(d, 0, "C3");
    const out = answer(d, 3, "pong");
    if (out[0].type !== "claimed") throw new Error("unreachable");
    expect(out[0].claim).toBe("pong");
    expect(out[0].meld.tiles.length).toBe(3);
    expect(d.state.h.hands[3].length).toBe(11);
  });
});

describe("claim priority", () => {
  describe("pong beats chow", () => {
    // Seat 0 throws C3. Seat 1 can chow it, seat 2 can pong it.
    const setup = () => {
      const d = start({
        wall: {
          hands: hands({
            1: "C1 C2 C4 C5 D2 D5 D8 B2 B5 B8 HE HS HW",
            2: "C3 C3 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN",
          }),
          front: "C3 D9 B9",
        },
      });
      discard(d, 0, "C3");
      return d;
    };

    it("asks both seats at once, in turn order from the discarder", () => {
      const d = setup();
      const requests = all(d.events, "intentRequested").filter((e) => e.context === "claim");
      expect(requests.map((e) => e.seat)).toEqual([1, 2]);
      expect(optionTypes(d, 1)).toEqual(["chow", "pass"]);
      expect(optionTypes(d, 2)).toEqual(["pong", "pass"]);
    });

    it("waits for every answer before anything happens", () => {
      const d = setup();
      expect(chow(d, 1, "C2", "C4")).toEqual([]);
      expect(isAsked(d, 1)).toBe(false);
      expect(isAsked(d, 2)).toBe(true);
    });

    it("gives the tile to the pong when the chow answers first", () => {
      const d = setup();
      chow(d, 1, "C2", "C4");
      const out = answer(d, 2, "pong");
      expect(out[0]).toMatchObject({ type: "claimed", seat: 2, claim: "pong" });
      expect(all(d.events, "claimed").length).toBe(1);
      expect(d.state.h.hands[1].length).toBe(13);
    });

    it("gives the tile to the pong when the pong answers first", () => {
      const d = setup();
      expect(answer(d, 2, "pong")).toEqual([]);
      const out = chow(d, 1, "C2", "C4");
      expect(out[0]).toMatchObject({ type: "claimed", seat: 2, claim: "pong" });
      expect(all(d.events, "claimed").length).toBe(1);
    });

    it("lets the chow through when the pong is declined", () => {
      const d = setup();
      answer(d, 2, "pass");
      const out = chow(d, 1, "C2", "C4");
      expect(out[0]).toMatchObject({ type: "claimed", seat: 1, claim: "chow" });
    });

    it("moves on when both decline", () => {
      const d = setup();
      answer(d, 1, "pass");
      const out = answer(d, 2, "pass");
      expect(out[0]).toMatchObject({ type: "drew", seat: 1, from: "front" });
    });
  });

  describe("win beats pong", () => {
    // Seat 0 throws D1. Seat 1 wins on it (dragon pong, one tai). Seat 2 could pong it.
    const setup = () => {
      const d = start({
        wall: {
          hands: [
            JUNK[0],
            "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1",
            "D1 D1 C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS",
            JUNK[2],
          ],
          front: "B9 D9",
        },
      });
      discard(d, 0, "D1");
      return d;
    };

    it("offers the win and the pong", () => {
      const d = setup();
      expect(optionTypes(d, 1)).toEqual(["win", "pass"]);
      expect(optionTypes(d, 2)).toEqual(["pong", "pass"]);
    });

    it("gives the tile to the win, whichever answers first", () => {
      for (const order of [[1, 2], [2, 1]]) {
        const d = setup();
        for (const seat of order) answer(d, seat, seat === 1 ? "win" : "pong");
        expect(all(d.events, "claimed")).toEqual([]);
        expect(last(d, "won")).toMatchObject({ seat: 1, winType: "discard", from: 0, tile: { kind: "D1" } });
        expect(() => checkStream(d.events, rules)).not.toThrow();
      }
    });

    it("lets the pong through when the win is declined", () => {
      const d = setup();
      answer(d, 1, "pass");
      const out = answer(d, 2, "pong");
      expect(out[0]).toMatchObject({ type: "claimed", seat: 2, claim: "pong" });
      expect(all(d.events, "won")).toEqual([]);
    });
  });

  describe("two seats can win on one discard", () => {
    const WIN_A = "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1";
    const WIN_B = "B1 B2 B3 B4 B5 B6 B7 B8 B9 HF HF HF D1";

    it("goes to the seat nearest the discarder in turn order", () => {
      const d = start({ wall: { hands: [JUNK[0], WIN_A, JUNK[2], WIN_B], front: "D9 D9" } });
      discard(d, 0, "D1");
      expect(optionTypes(d, 1)).toEqual(["win", "pass"]);
      expect(optionTypes(d, 3)).toEqual(["win", "pass"]);
      answer(d, 3, "win");
      answer(d, 1, "win");
      expect(all(d.events, "won").map((e) => e.seat)).toEqual([1]);
      expect(last(d, "scored")!.payments).toEqual([{ from: 0, to: 1, amount: 4 }]);
    });

    it("goes to the farther seat when the nearer one declines", () => {
      const d = start({ wall: { hands: [JUNK[0], WIN_A, JUNK[2], WIN_B], front: "D9 D9" } });
      discard(d, 0, "D1");
      answer(d, 1, "pass");
      answer(d, 3, "win");
      expect(all(d.events, "won").map((e) => e.seat)).toEqual([3]);
    });

    it("counts nearness from the discarder, not from seat 0", () => {
      // Seat 2 deals and throws D1. Seats 3 and 1 can both win: 3 is nearer.
      const d = start({ firstDealer: 2, wall: { hands: [JUNK[2], WIN_A, JUNK[0], WIN_B], front: "D9 D9" } });
      discard(d, 2, "D1");
      answer(d, 1, "win");
      answer(d, 3, "win");
      expect(all(d.events, "won").map((e) => e.seat)).toEqual([3]);
      expect(last(d, "won")!.from).toBe(2);
    });
  });
});
