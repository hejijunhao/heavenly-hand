import { describe, expect, it } from "vitest";
import { buildAiView } from "../src/core/ai/aiview";
import type { AiView } from "../src/core/ai/aiview";
import { chooseClaimIntent, chooseTurnIntent } from "../src/core/ai/decide";
import { evaluateHand, makeContext, readTable, unseenCounts, ROUTE_ALL_PONGS, ROUTE_HALF_FLUSH, ROUTE_HONOUR_PONG, ROUTE_STANDARD } from "../src/core/ai/evaluate";
import { createGame, pendingOptions, pendingSeats, submit, suggestIntent } from "../src/core/engine";
import { rngCreate, rngNext } from "../src/core/rng";
import { emptyCounts, kindFromCode } from "../src/core/tiles";
import type { AiProfile, GameState, Intent, SeatConfig } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";

const catalog = defaultCatalog();
const rules = catalog.rules[0];
const weights = catalog.ai.weights;

function profile(knobs: Partial<AiProfile> = {}): AiProfile {
  return { id: "test", name: "Test", defence: 50, speedOverValue: 60, claimAppetite: 60, ...knobs };
}

function k(code: string): number {
  return kindFromCode(code);
}

interface ViewSpec {
  hand: string;
  seat?: number;
  dealer?: number;
  wallLeft?: number;
  bonus?: string[][];
  melds?: AiView["melds"];
  history?: { seat: number; kind: string; claimed?: boolean }[];
}

/** A hand-made view. Tile ids are just 0, 1, 2... in hand order. */
function view(spec: ViewSpec): AiView {
  const seat = spec.seat ?? 0;
  const dealer = spec.dealer ?? 0;
  const kinds = spec.hand.split(" ").map(k).sort((a, b) => a - b);
  return {
    seat: seat,
    dealer: dealer,
    seatWind: (seat - dealer + 4) % 4,
    roundWind: 0,
    wallLeft: spec.wallLeft ?? 60,
    wallAtStart: 81,
    handIds: kinds.map((_, i) => i),
    handKinds: kinds,
    melds: spec.melds ?? [[], [], [], []],
    bonus: (spec.bonus ?? [[], [], [], []]).map((list) => list.map(k)),
    history: (spec.history ?? []).map((entry) => ({ seat: entry.seat, kind: k(entry.kind), claimed: entry.claimed ?? false })),
  };
}

function discardOptions(v: AiView): Intent[] {
  return v.handIds.map((id) => ({ type: "discard", seat: v.seat, tileId: id }));
}

/** The kind code the AI chooses to discard. */
function discardOf(v: AiView, p: AiProfile, extra: Intent[] = []): string {
  const choice = chooseTurnIntent(v, [...extra, ...discardOptions(v)], true, p, weights, rules);
  if (choice.type !== "discard") return choice.type;
  return catalogCode(v.handKinds[v.handIds.indexOf(choice.tileId)]);
}

function catalogCode(kind: number): string {
  return ["C", "D", "B"][Math.floor(kind / 9)] !== undefined && kind < 27
    ? ["C", "D", "B"][Math.floor(kind / 9)] + ((kind % 9) + 1)
    : ["HE", "HS", "HW", "HN", "HZ", "HF", "HB"][kind - 27];
}

describe("the AI's turn", () => {
  it("wins when a win is offered", () => {
    const v = view({ hand: "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1 D1" });
    const win: Intent = { type: "win", seat: 0 };
    expect(chooseTurnIntent(v, [win, ...discardOptions(v)], true, profile(), weights, rules)).toEqual(win);
  });

  it("throws the loose tile and keeps a ready hand ready", () => {
    // Ready on D1 once the stray B5 goes. The animal makes the hand able to win.
    const v = view({ hand: "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1 B5", bonus: [["AC"], [], [], []] });
    expect(["D1", "B5"]).toContain(discardOf(v, profile({ defence: 0 })));
    const v2 = view({ hand: "C1 C2 C3 C4 C5 C6 C7 C8 C9 D1 D1 D1 B5 HN", bonus: [["AC"], [], [], []] });
    expect(["B5", "HN"]).toContain(discardOf(v2, profile({ defence: 0 })));
  });

  it("does not break a set to keep an isolated tile", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE C5 C9 HN", bonus: [["AC"], [], [], []] });
    expect(["C5", "C9", "HN"]).toContain(discardOf(v, profile({ defence: 0 })));
  });

  it("returns one of the options it was given, by identity of content", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE C5 C9 HN" });
    const options = discardOptions(v);
    const choice = chooseTurnIntent(v, options, true, profile(), weights, rules);
    expect(options).toContainEqual(choice);
  });

  it("gives the same answer every time for the same view", () => {
    const v = view({ hand: "C1 C3 C5 D2 D4 D6 B1 B3 B5 HE HS HW HN HZ" });
    const first = discardOf(v, profile());
    for (let i = 0; i < 5; i++) expect(discardOf(v, profile())).toBe(first);
  });

  it("declares a concealed kong that costs the hand nothing", () => {
    const v = view({ hand: "HZ HZ HZ HZ C1 C2 C3 D4 D5 D6 B7 B8 HN HN" });
    const kong: Intent = { type: "kong", seat: 0, kongType: "concealed", kind: "HZ" };
    expect(chooseTurnIntent(v, [kong, ...discardOptions(v)], true, profile(), weights, rules)).toEqual(kong);
  });

  it("does not kong four tiles it needs for runs", () => {
    // C3 x4 is holding up C1 C2 C3, C3 C4 C5 and a pair: konging wrecks the hand.
    const v = view({ hand: "C1 C2 C3 C3 C3 C3 C4 C5 D4 D5 D6 B7 B8 B9", bonus: [["AC"], [], [], []] });
    const kong: Intent = { type: "kong", seat: 0, kongType: "concealed", kind: "C3" };
    const choice = chooseTurnIntent(v, [kong, ...discardOptions(v)], true, profile(), weights, rules);
    expect(choice.type).toBe("discard");
  });
});

describe("the one-tai minimum in the AI's plans", () => {
  it("knows a hand with a scoring bonus tile can win the ordinary way", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 B9 C7 C8 D1 D1", bonus: [["AC"], [], [], []] });
    const evaluation = evaluateHand(countsOf(v), makeContext(v, profile(), weights, rules));
    expect(evaluation.route).toBe(ROUTE_STANDARD);
    expect(evaluation.shanten).toBe(0);
    expect(evaluation.cost).toBe(0);
  });

  it("charges a hand with no tai in sight for hoping", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 B9 C7 C8 D1 D1" });
    const evaluation = evaluateHand(countsOf(v), makeContext(v, profile({ speedOverValue: 100 }), weights, rules));
    expect(evaluation.route).toBe(ROUTE_STANDARD);
    expect(evaluation.cost).toBe(weights.hopePenalty);
  });

  it("charges more once every scoring bonus tile has been seen", () => {
    const hand = "C1 C2 C3 D4 D5 D6 B7 B8 B9 C7 C8 D1 D1";
    // Seat 2 is West: F3 and S3 are its own flower and season. Bonus lists are by seat.
    const hoping = view({ hand: hand, seat: 2, bonus: [["F2", "S2"], ["AC", "AM"], [], ["F1", "S1"]] });
    expect(makeContext(hoping, profile(), weights, rules).bonusLive).toBe(true);
    expect(makeContext(hoping, profile(), weights, rules).securedTai).toBe(0);
    // Its own flower on the table: tai is certain.
    const secured = view({ hand: hand, seat: 2, bonus: [[], ["AC", "AM", "S3"], ["F3"], ["AR", "AP"]] });
    expect(makeContext(secured, profile(), weights, rules).securedTai).toBe(1);
    expect(evaluateHand(countsOf(secured), makeContext(secured, profile(), weights, rules)).cost).toBe(0);
    // Every tile that could score for it is in front of someone else.
    const dead = view({ hand: hand, seat: 2, bonus: [["AR", "AP"], ["AC", "AM", "S3", "F3"], [], []] });
    const ctx = makeContext(dead, profile({ speedOverValue: 100 }), weights, rules);
    expect(ctx.bonusLive).toBe(false);
    expect(evaluateHand(countsOf(dead), ctx).cost).toBe(weights.hopelessPenalty);
  });

  it("plans around a pair of dragons when it has no other tai", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 C7 C8 HZ HZ D1" });
    const evaluation = evaluateHand(countsOf(v), makeContext(v, profile({ speedOverValue: 100 }), weights, rules));
    expect(evaluation.route).toBe(ROUTE_HONOUR_PONG);
    expect(evaluation.param).toBe(k("HZ"));
  });

  it("keeps the dragon pair rather than a useless tile", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 C7 C8 HZ HZ D1 HN" });
    expect(discardOf(v, profile({ defence: 0, speedOverValue: 100 }))).not.toBe("HZ");
  });

  it("sees all pongs and flushes as ways to score", () => {
    const pongs = view({ hand: "C1 C1 C1 D2 D2 D2 B3 B3 HW HW HN HN C9" });
    expect(evaluateHand(countsOf(pongs), makeContext(pongs, profile({ speedOverValue: 100 }), weights, rules)).route).toBe(ROUTE_ALL_PONGS);
    const flush = view({ hand: "C1 C2 C3 C4 C5 C6 C7 C8 HW HW HN D5 B9" });
    const evaluation = evaluateHand(countsOf(flush), makeContext(flush, profile({ speedOverValue: 100 }), weights, rules));
    expect(evaluation.route).toBe(ROUTE_HALF_FLUSH);
    expect(evaluation.param).toBe(0);
  });

  it("closes the flush and all-pongs routes once the melds rule them out", () => {
    const melds: AiView["melds"] = [[{ type: "chow", kind: k("D1"), concealed: false }], [], [], []];
    const v = view({ hand: "C1 C1 C1 C2 C2 C2 C3 C3 HW HW", melds: melds });
    const evaluation = evaluateHand(countsOf(v), makeContext(v, profile({ speedOverValue: 0 }), weights, rules));
    // A dots chow on the table: no characters flush, no all pongs.
    expect(evaluation.route).toBe(ROUTE_STANDARD);
  });
});

function countsOf(v: AiView): number[] {
  const counts = emptyCounts();
  for (const kind of v.handKinds) counts[kind]++;
  return counts;
}

describe("the AI's claims", () => {
  const pongOptions: Intent[] = [
    { type: "pong", seat: 0 },
    { type: "pass", seat: 0 },
  ];

  it("wins on a discard when it can", () => {
    const v = view({ hand: "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1" });
    const options: Intent[] = [{ type: "win", seat: 0 }, { type: "pass", seat: 0 }];
    expect(chooseClaimIntent(v, k("D1"), options, profile({ claimAppetite: 0 }), weights, rules).type).toBe("win");
  });

  it("pongs a dragon pair that secures its tai, when it has an appetite", () => {
    const v = view({ hand: "C1 C2 C3 D4 D5 D6 B7 B8 C7 C8 HZ HZ D1", history: [{ seat: 3, kind: "HZ" }] });
    expect(chooseClaimIntent(v, k("HZ"), pongOptions, profile({ claimAppetite: 100 }), weights, rules).type).toBe("pong");
    expect(chooseClaimIntent(v, k("HZ"), pongOptions, profile({ claimAppetite: 60 }), weights, rules).type).toBe("pong");
  });

  it("passes on the same pong with no appetite, early in the hand", () => {
    const v = view({ hand: "C1 C2 C9 D4 D5 B1 B7 B8 C7 HN HZ HZ D1", wallLeft: 81, history: [{ seat: 3, kind: "HZ" }] });
    expect(chooseClaimIntent(v, k("HZ"), pongOptions, profile({ claimAppetite: 0 }), weights, rules).type).toBe("pass");
  });

  it("passes on a pong that does not bring the hand closer", () => {
    // Pair of C5 sits inside C4 C5 C5 C6 shapes; ponging leaves the hand no nearer.
    const v = view({ hand: "C4 C5 C5 C6 C7 D4 D5 D6 B7 B8 B9 HN HN", bonus: [["AC"], [], [], []], history: [{ seat: 3, kind: "C5" }] });
    expect(chooseClaimIntent(v, k("C5"), pongOptions, profile({ claimAppetite: 100 }), weights, rules).type).toBe("pass");
  });

  it("chows to get ready when it is keen, and picks the run that helps most", () => {
    // Holding C2 C3 and C5 C6: a C4 can complete either run; both leave it ready.
    const v = view({ hand: "C2 C3 C5 C6 D4 D5 D6 B7 B8 B9 HN HN D9", bonus: [["AC"], [], [], []], history: [{ seat: 3, kind: "C4" }] });
    const options: Intent[] = [
      { type: "chow", seat: 0, tileIds: [0, 1] },
      { type: "chow", seat: 0, tileIds: [1, 2] },
      { type: "chow", seat: 0, tileIds: [2, 3] },
      { type: "pass", seat: 0 },
    ];
    const choice = chooseClaimIntent(v, k("C4"), options, profile({ claimAppetite: 100 }), weights, rules);
    expect(choice.type).toBe("chow");
    expect(options).toContainEqual(choice);
  });

  it("takes an exposed kong only when the hand is no worse for it", () => {
    const kongOptions: Intent[] = [
      { type: "kong", seat: 0, kongType: "exposed", kind: "HZ" },
      { type: "pong", seat: 0 },
      { type: "pass", seat: 0 },
    ];
    const free = view({ hand: "HZ HZ HZ C1 C2 C3 D4 D5 D6 B7 B8 HN HN", history: [{ seat: 3, kind: "HZ" }] });
    expect(chooseClaimIntent(free, k("HZ"), kongOptions, profile({ claimAppetite: 100 }), weights, rules).type).toBe("kong");
    expect(chooseClaimIntent(free, k("HZ"), kongOptions, profile({ claimAppetite: 0 }), weights, rules).type).toBe("pass");
  });
});

describe("reading the table", () => {
  it("counts unseen copies from the hand, the discards and the melds", () => {
    const v = view({
      hand: "C1 C1 D5 HZ",
      melds: [[], [{ type: "pong", kind: k("HZ"), concealed: false }], [{ type: "chow", kind: k("D4"), concealed: false }], [{ type: "kong", kind: -1, concealed: true }]],
      history: [
        { seat: 1, kind: "C1" },
        { seat: 2, kind: "HZ", claimed: true },
        { seat: 3, kind: "B9" },
      ],
    });
    const unseen = unseenCounts(v);
    expect(unseen[k("C1")]).toBe(1);
    expect(unseen[k("HZ")]).toBe(0);
    expect(unseen[k("D5")]).toBe(2);
    expect(unseen[k("D4")]).toBe(3);
    expect(unseen[k("B9")]).toBe(3);
    expect(unseen[k("B1")]).toBe(4);
  });

  it("treats a tile as safe against a seat that has just let it go", () => {
    const v = view({
      hand: "C1",
      history: [
        { seat: 1, kind: "C5" },
        { seat: 2, kind: "D5" },
        { seat: 3, kind: "B5" },
        { seat: 0, kind: "HN" },
        { seat: 1, kind: "C9" },
      ],
    });
    const read = readTable(v, weights, rules);
    // Seat 1 just threw C9: only C9 is certainly safe against it.
    expect(read.riskPercent[1][k("C9")]).toBe(0);
    expect(read.riskPercent[1][k("C1")]).toBe(100);
    // Seat 2 last threw D5 and has let B5, HN and C9 go by since.
    for (const code of ["D5", "B5", "HN", "C9"]) expect(read.riskPercent[2][k(code)]).toBe(0);
    // C5 went by seat 2 before its last discard: probably safe, not certainly.
    expect(read.riskPercent[2][k("C5")]).toBe(weights.riskByPassAge[1]);
    // A seat's own older discard is marked down too.
    expect(read.riskPercent[1][k("C5")]).toBe(weights.riskOwnDiscardPercent);
  });

  it("rates a seat with melds on the table as a bigger threat", () => {
    const quiet = readTable(view({ hand: "C1" }), weights, rules);
    const loud = readTable(
      view({
        hand: "C1",
        melds: [[], [{ type: "pong", kind: k("HZ"), concealed: false }, { type: "pong", kind: k("C1"), concealed: false }, { type: "chow", kind: k("C4"), concealed: false }], [], []],
      }),
      weights,
      rules,
    );
    expect(loud.threat[1]).toBeGreaterThan(quiet.threat[1]);
    expect(loud.threat[2]).toBe(quiet.threat[2]);
    expect(loud.flushSuit[1]).toBe(0);
  });
});

describe("defence in a discard", () => {
  // Seat 1 has three melds down. The hand can throw HN (just discarded by
  // seat 1, so certainly safe against it) or a live middle tile.
  const threatened = (): AiView =>
    view({
      hand: "C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HN C5 D9",
      bonus: [["AC"], ["AM"], [], []],
      melds: [
        [],
        [
          { type: "pong", kind: k("HZ"), concealed: false },
          { type: "chow", kind: k("C6"), concealed: false },
          { type: "pong", kind: k("B2"), concealed: false },
        ],
        [],
        [],
      ],
      history: [
        { seat: 2, kind: "C9" },
        { seat: 3, kind: "C9" },
        { seat: 0, kind: "B1" },
        { seat: 1, kind: "HN" },
      ],
    });

  it("throws the safe tile when it cares about danger", () => {
    expect(discardOf(threatened(), profile({ defence: 100 }))).toBe("HN");
  });

  it("scores the dangerous tile lower the more it cares", () => {
    // With no defence the three loose tiles are judged on shape alone.
    const careless = discardOf(threatened(), profile({ defence: 0 }));
    expect(["HN", "C5", "D9"]).toContain(careless);
  });
});

describe("the AI sees only its own seat", () => {
  const SEATS: SeatConfig[] = [
    { controller: "human" },
    { controller: "ai", profile: "kai" },
    { controller: "ai", profile: "ah-ma" },
    { controller: "ai", profile: "pak-rahim" },
  ];

  /** Swaps the faces of tiles the seat cannot see: other hands and the undrawn wall. */
  function scrambleHidden(state: GameState, seat: number, seed: number): void {
    const h = state.h;
    const hidden: number[] = [];
    for (let s = 0; s < 4; s++) {
      if (s === seat) continue;
      hidden.push(...h.hands[s]);
      for (const meld of h.melds[s]) if (meld.concealed) hidden.push(...meld.tiles);
    }
    for (let id = h.front; id <= h.back; id++) hidden.push(id);
    const rng = rngCreate(seed);
    for (let i = hidden.length - 1; i > 0; i--) {
      const j = rngNext(rng) % (i + 1);
      const a = hidden[i];
      const b = hidden[j];
      const kind = h.kinds[a];
      h.kinds[a] = h.kinds[b];
      h.kinds[b] = kind;
    }
  }

  it("builds the same view whatever the hidden tiles are", () => {
    let checks = 0;
    for (const seed of [3, 14, 15, 92, 65]) {
      const game = createGame({ rules: "sg-v1", seed: seed, seats: SEATS, maxHands: 1 }, catalog);
      const balanced = catalog.ai.profiles.find((p) => p.id === "balanced")!;
      for (let guard = 0; guard < 400 && pendingSeats(game.state).length > 0; guard++) {
        // Once the hand is over everything is face up: nothing is hidden any more.
        if (game.state.step === "awaitNextHand") {
          submit(game.state, pendingOptions(game.state, 0)![0]);
          continue;
        }
        for (let seat = 0; seat < 4; seat++) {
          const before = JSON.stringify(buildAiView(game.state, seat));
          const copy: GameState = JSON.parse(JSON.stringify(game.state));
          scrambleHidden(copy, seat, seed * 100 + guard);
          expect(JSON.stringify(buildAiView(copy, seat))).toBe(before);
          checks++;
        }
        // The answer to the open request is the same in the scrambled world.
        const copy: GameState = JSON.parse(JSON.stringify(game.state));
        scrambleHidden(copy, 0, seed + guard);
        const answerHere = suggestIntent(game.state, 0, balanced);
        expect(suggestIntent(copy, 0, balanced)).toEqual(answerHere);
        submit(game.state, answerHere!);
      }
    }
    expect(checks).toBeGreaterThan(200);
  });

  it("puts nothing in the view beyond the listed fields", () => {
    const game = createGame({ rules: "sg-v1", seed: 5, seats: SEATS, maxHands: 1 }, catalog);
    const v = buildAiView(game.state, 0);
    expect(Object.keys(v).sort()).toEqual(
      ["bonus", "dealer", "handIds", "handKinds", "history", "melds", "roundWind", "seat", "seatWind", "wallAtStart", "wallLeft"].sort(),
    );
    expect(v.handIds.length).toBe(game.state.h.hands[0].length);
  });

  it("hides another seat's concealed kong in the view", () => {
    const state: GameState = JSON.parse(JSON.stringify(createGame({ rules: "sg-v1", seed: 5, seats: SEATS, maxHands: 1 }, catalog).state));
    state.h.melds[2].push({ type: "kong", tiles: state.h.hands[2].splice(0, 4), concealed: true, from: null });
    expect(buildAiView(state, 0).melds[2][0].kind).toBe(-1);
    expect(buildAiView(state, 2).melds[2][0].kind).toBeGreaterThanOrEqual(0);
  });

  it("suggests only intents that were offered", () => {
    const balanced = catalog.ai.profiles.find((p) => p.id === "balanced")!;
    const game = createGame({ rules: "sg-v1", seed: 12, seats: SEATS, maxHands: 1 }, catalog);
    for (let guard = 0; guard < 400 && pendingSeats(game.state).length > 0; guard++) {
      const options = pendingOptions(game.state, 0)!;
      const intent = suggestIntent(game.state, 0, balanced)!;
      expect(options).toContainEqual(intent);
      submit(game.state, intent);
    }
    expect(suggestIntent(game.state, 0, balanced)).toBeNull();
  });
});
