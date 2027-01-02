import { describe, expect, it } from "vitest";
import { viewFor } from "../src/core/view";
import { defaultCatalog } from "../src/data/catalog";
import { all, answer, discard, last, optionTypes, options, start } from "./helpers/driver";
import { hands } from "./helpers/fixtures";
import { checkStream } from "./helpers/replay";

const rules = defaultCatalog().rules[0];

describe("concealed kong", () => {
  // Seat 0 holds three C2 and draws the fourth.
  const setup = () =>
    start({
      wall: {
        hands: hands({ 0: "C2 C2 C2 D1 D4 D7 B1 B4 B7 HE HS HW HN", 1: "C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HN HZ" }),
        front: "C2 D9",
        back: "B9",
      },
    });

  it("is offered on the seat's own turn when it holds four", () => {
    const d = setup();
    expect(optionTypes(d, 0)).toEqual(["kong", "discard"]);
    expect(options(d, 0)[0]).toEqual({ type: "kong", seat: 0, kongType: "concealed", kind: "C2" });
  });

  it("sets four tiles aside concealed and draws a replacement from the back", () => {
    const d = setup();
    const out = answer(d, 0, "kong");
    expect(out.map((e) => e.type)).toEqual(["kongDeclared", "drew", "intentRequested"]);
    if (out[0].type !== "kongDeclared") throw new Error("unreachable");
    expect(out[0]).toMatchObject({ seat: 0, kongType: "concealed" });
    expect(out[0].meld).toMatchObject({ type: "kong", concealed: true, from: null });
    expect(out[0].meld.tiles.map((t) => t.kind)).toEqual(["C2", "C2", "C2", "C2"]);
    expect(out[1]).toMatchObject({ seat: 0, tile: { id: 147, kind: "B9" }, from: "back", reason: "kong", wallLeft: 79 });
    // Ten tiles in hand plus the replacement.
    expect(options(d, 0).length).toBe(11);
    discard(d, 0, "B9");
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("can be skipped by discarding instead", () => {
    const d = setup();
    const out = discard(d, 0, "C2");
    expect(out[0].type).toBe("discarded");
    expect(all(d.events, "kongDeclared")).toEqual([]);
  });

  it("is hidden from the other seats until the hand ends", () => {
    const d = setup();
    answer(d, 0, "kong");
    const own = all(viewFor(d.events, 0), "kongDeclared")[0];
    const other = all(viewFor(d.events, 2), "kongDeclared")[0];
    expect(own.meld.tiles.every((t) => t.kind === "C2")).toBe(true);
    expect(other.meld.tiles.map((t) => t.kind)).toEqual([null, null, null, null]);
    expect(other.meld.tiles.map((t) => t.id)).toEqual(own.meld.tiles.map((t) => t.id));
  });
});

describe("added kong", () => {
  // Seat 0 pongs seat 1's C2, and later draws the fourth C2.
  const setup = () => {
    const d = start({
      wall: {
        hands: hands({ 0: "C2 C2 C4 D1 D4 D7 B1 B4 B7 HE HS HW HN", 1: "C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HN" }),
        // Draws: S0, S1, (S0 pongs), S1, S2, S3, S0.
        front: "D9 D9 B9 B9 D9 C2 B9",
        back: "HZ",
      },
    });
    discard(d, 0, "D9");
    discard(d, 1, "C2");
    answer(d, 0, "pong");
    return d;
  };

  it("is not offered straight after the pong: a kong needs a draw", () => {
    const d = setup();
    expect(optionTypes(d, 0)).toEqual(["discard"]);
  });

  it("is offered when the fourth tile is drawn, and turns the pong into a kong", () => {
    const d = setup();
    discard(d, 0, "HN");
    discard(d, 1, "B9");
    discard(d, 2, "B9");
    discard(d, 3, "D9");
    expect(last(d, "drew")).toMatchObject({ seat: 0, tile: { kind: "C2" }, from: "front" });
    expect(options(d, 0)[0]).toEqual({ type: "kong", seat: 0, kongType: "added", kind: "C2" });

    const out = answer(d, 0, "kong");
    expect(out.map((e) => e.type)).toEqual(["kongDeclared", "drew", "intentRequested"]);
    if (out[0].type !== "kongDeclared") throw new Error("unreachable");
    expect(out[0]).toMatchObject({ seat: 0, kongType: "added" });
    expect(out[0].meld).toMatchObject({ type: "kong", concealed: false, from: 1 });
    expect(out[0].meld.tiles.length).toBe(4);
    expect(out[1]).toMatchObject({ seat: 0, tile: { kind: "HZ" }, from: "back", reason: "kong" });
    expect(d.state.h.melds[0].length).toBe(1);
    // An added kong is public.
    expect(all(viewFor(d.events, 3), "kongDeclared")[0].meld.tiles.every((t) => t.kind === "C2")).toBe(true);
    discard(d, 0, "HZ");
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });
});

describe("kong and the end of the wall", () => {
  it("is not offered when there is no replacement tile left", () => {
    // A dead wall of 95 leaves exactly one tile to draw: the dealer's fourteenth.
    const catalog = defaultCatalog();
    catalog.rules[0].deadWall = 95;
    const d = start({
      catalog: catalog,
      wall: { hands: hands({ 0: "C2 C2 C2 D1 D4 D7 B1 B4 B7 HE HS HW HN", 1: "C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HN HZ" }), front: "C2" },
    });
    expect(last(d, "drew")).toMatchObject({ seat: 0, tile: { kind: "C2" }, wallLeft: 0 });
    expect(optionTypes(d, 0)).toEqual(["discard"]);
  });

  it("does not offer an exposed kong on the last discard either, only the pong", () => {
    const catalog = defaultCatalog();
    catalog.rules[0].deadWall = 95;
    const d = start({
      catalog: catalog,
      wall: {
        hands: hands({
          2: "C6 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN HZ",
          3: "C3 C3 C3 D1 D4 D7 B1 B4 B7 HZ HF HB HE",
        }),
        front: "C3",
      },
    });
    discard(d, 0, "C3");
    expect(optionTypes(d, 3)).toEqual(["pong", "pass"]);
  });
});

describe("winning on a kong's replacement tile", () => {
  it("counts as a replacement win, with its tai", () => {
    // Seat 0: D5 x3, C1 to C9, B2. Draws the fourth D5, kongs, and the
    // replacement is the second B2.
    const d = start({
      wall: {
        hands: hands({ 0: "D5 D5 D5 C1 C2 C3 C4 C5 C6 C7 C8 C9 B2", 1: "C2 C5 C8 D2 D8 B5 B8 HE HS HW HN HZ HF" }),
        front: "D5",
        back: "B2",
      },
    });
    expect(optionTypes(d, 0)).toEqual(["kong", "discard"]);
    answer(d, 0, "kong");
    expect(optionTypes(d, 0)).toEqual(["win", "discard"]);
    answer(d, 0, "win");
    expect(last(d, "won")).toMatchObject({ seat: 0, winType: "replacement", from: null, tile: { id: 147, kind: "B2" } });
    const scored = last(d, "scored")!;
    expect(scored.items).toEqual([{ rule: "replacementWin", count: 1, tai: 1 }]);
    expect(scored.payments.map((p) => p.amount)).toEqual([2, 2, 2]);
    expect(() => checkStream(d.events, rules)).not.toThrow();
  });

  it("shows a concealed kong to everyone once its owner wins", () => {
    const d = start({
      wall: {
        hands: hands({ 0: "D5 D5 D5 C1 C2 C3 C4 C5 C6 C7 C8 C9 B2", 1: "C2 C5 C8 D2 D8 B5 B8 HE HS HW HN HZ HF" }),
        front: "D5",
        back: "B2",
      },
    });
    answer(d, 0, "kong");
    answer(d, 0, "win");
    const view = viewFor(d.events, 2);
    expect(all(view, "won")[0].melds[0].tiles.every((t) => t.kind === "D5")).toBe(true);
    expect(all(view, "handEnded")[0].melds[0][0].tiles.every((t) => t.kind === "D5")).toBe(true);
  });
});
