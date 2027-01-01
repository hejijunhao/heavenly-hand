// Records the golden scenarios in tests/scenarios/.
//
//   pnpm scenarios:record            rewrite every scenario file
//   pnpm scenarios:record --check    fail if any file on disk is out of date
//
// Each scenario below is a small script: a wall, then the moves. The script
// also states what must happen (the `check` function), so a scenario cannot
// be recorded unless the engine does what the scenario is there to prove.
// What lands in the JSON is language-neutral: config, wall, the intents in
// order, and the exact events and scores expected. tests/scenarios.test.ts
// replays the JSON and compares field for field.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { GameEvent, SeatConfig } from "../src/core/types";
import { scoresFrom } from "../src/headless/scenario";
import type { Scenario } from "../src/headless/scenario";
import { all, answer, chow, discard, isAsked, last, optionTypes, send, start, tsumogiriUntil } from "../tests/helpers/driver";
import type { Driver, StartOptions } from "../tests/helpers/driver";
import { JUNK, hands } from "../tests/helpers/fixtures";

const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../tests/scenarios");

interface Definition {
  name: string;
  description: string;
  options: StartOptions;
  play: (d: Driver) => void;
  check: (d: Driver) => void;
}

function expectThat(condition: boolean, message: string): void {
  if (!condition) throw new Error("scenario check failed: " + message);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

const AI_TABLE: SeatConfig[] = [
  { controller: "ai", profile: "balanced" },
  { controller: "ai", profile: "kai" },
  { controller: "ai", profile: "ah-ma" },
  { controller: "ai", profile: "pak-rahim" },
];

const DRAGON_WAIT = "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1";
const NO_TAI_WAIT = "C1 C2 C3 C4 C5 C6 C7 C8 C9 D5 D5 D5 D1";
const handOver = (d: Driver): boolean => last(d, "handEnded") !== undefined;

const DEFINITIONS: Definition[] = [
  {
    name: "self-draw-win",
    description: "East is ready on D1 with a pong of red dragons and draws it. One tai. All three others pay 2.",
    options: { wall: { hands: hands({ 0: DRAGON_WAIT }), front: "D1" } },
    play: (d) => {
      answer(d, 0, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      expectThat(last(d, "won")!.winType === "selfDraw" && last(d, "won")!.seat === 0, "seat 0 wins by self-draw");
      expectThat(same(last(d, "scored")!.scores, [6, -2, -2, -2]), "each of three pays 2");
      expectThat(last(d, "handEnded")!.dealerStays, "East keeps the deal");
      expectThat(d.events[d.events.length - 1].type === "gameEnded", "the game ends");
    },
  },
  {
    name: "discard-win-shooter-pays",
    description: "East throws D1. South wins on it with a pong of red dragons. One tai. The shooter alone pays 4, and the deal passes.",
    options: { wall: { hands: hands({ 1: DRAGON_WAIT }), front: "D9" } },
    play: (d) => {
      discard(d, 0, "D1");
      answer(d, 1, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      const won = last(d, "won")!;
      expectThat(won.winType === "discard" && won.seat === 1 && won.from === 0, "seat 1 wins on seat 0's discard");
      expectThat(same(last(d, "scored")!.payments, [{ from: 0, to: 1, amount: 4 }]), "the shooter pays 4");
      expectThat(same(last(d, "scored")!.scores, [-4, 4, 0, 0]), "scores");
      expectThat(!last(d, "handEnded")!.dealerStays && last(d, "handEnded")!.nextDealer === 1, "the deal passes to seat 1");
    },
  },
  {
    name: "drawn-hand",
    description: "Nobody claims and nobody wins. The hand is drawn when fifteen tiles remain. No scores change and East keeps the deal.",
    options: { wall: { hands: JUNK } },
    play: (d) => {
      tsumogiriUntil(d, handOver);
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      expectThat(all(d.events, "handDrawn").length === 1, "the hand is drawn");
      expectThat(all(d.events, "drew").length === 81, "81 tiles were drawn");
      expectThat(all(d.events, "won").length === 0, "nobody won");
      expectThat(last(d, "handEnded")!.result === "draw" && last(d, "handEnded")!.dealerStays, "a draw, East stays");
      expectThat(same(scoresFrom(d.events), [0, 0, 0, 0]), "no scores");
    },
  },
  {
    name: "claim-chow",
    description: "East throws C3. South, next in turn, holds C1 C2 C4 C5 and chows with C2 C4, then discards. West, who also holds C2 C4, is never asked.",
    options: {
      wall: {
        hands: hands({ 1: "C1 C2 C4 C5 D2 D5 D8 B2 B5 B8 HE HS HW", 2: "C2 C4 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN" }),
        front: "C3 D9",
      },
    },
    play: (d) => {
      discard(d, 0, "C3");
      chow(d, 1, "C2", "C4");
      discard(d, 1, "HE");
    },
    check: (d) => {
      const claimed = all(d.events, "claimed");
      expectThat(claimed.length === 1 && claimed[0].claim === "chow" && claimed[0].seat === 1, "seat 1 chows");
      expectThat(same(claimed[0].meld.tiles.map((t) => t.kind), ["C2", "C3", "C4"]), "the run is C2 C3 C4");
      expectThat(all(d.events, "intentRequested").every((e) => e.seat !== 2 || e.context !== "claim"), "seat 2 is never asked to claim");
      expectThat(last(d, "drew")!.seat === 2, "seat 2 draws next");
    },
  },
  {
    name: "claim-pong",
    description: "East throws C3. West holds a pair and pongs it, skipping South's turn. West discards and North draws.",
    options: { wall: { hands: hands({ 2: "C3 C3 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN" }), front: "C3 D9" } },
    play: (d) => {
      discard(d, 0, "C3");
      answer(d, 2, "pong");
      discard(d, 2, "HE");
    },
    check: (d) => {
      const claimed = all(d.events, "claimed");
      expectThat(claimed.length === 1 && claimed[0].claim === "pong" && claimed[0].seat === 2 && claimed[0].from === 0, "seat 2 pongs from seat 0");
      expectThat(last(d, "drew")!.seat === 3, "seat 3 draws next: seat 1 was skipped");
      expectThat(all(d.events, "drew").every((e) => e.seat !== 1), "seat 1 never drew");
    },
  },
  {
    name: "claim-kong-exposed",
    description: "East throws C3. North holds three and calls kong, draws a replacement from the back of the wall, and discards it.",
    options: {
      wall: {
        hands: hands({ 2: "C6 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN HZ", 3: "C3 C3 C3 D1 D4 D7 B1 B4 B7 HZ HF HB HE" }),
        front: "C3 D9",
        back: "B9",
      },
    },
    play: (d) => {
      discard(d, 0, "C3");
      answer(d, 3, "kong");
      discard(d, 3, "B9");
    },
    check: (d) => {
      const claimed = all(d.events, "claimed")[0];
      expectThat(claimed.claim === "kong" && claimed.meld.tiles.length === 4 && !claimed.meld.concealed, "an exposed kong of four");
      const replacement = all(d.events, "drew").find((e) => e.reason === "kong")!;
      expectThat(replacement.seat === 3 && replacement.from === "back" && replacement.tile.id === 147, "the replacement comes from the back");
      expectThat(last(d, "drew")!.seat === 0, "seat 0 draws next");
    },
  },
  {
    name: "kong-concealed",
    description: "East holds three C2 and draws the fourth. It declares a concealed kong, draws a replacement from the back and discards it.",
    options: {
      wall: {
        hands: hands({ 0: "C2 C2 C2 D1 D4 D7 B1 B4 B7 HE HS HW HN", 1: "C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HN HZ" }),
        front: "C2 D9",
        back: "B9",
      },
    },
    play: (d) => {
      answer(d, 0, "kong");
      discard(d, 0, "B9");
    },
    check: (d) => {
      const kong = all(d.events, "kongDeclared")[0];
      expectThat(kong.kongType === "concealed" && kong.meld.concealed && kong.meld.from === null, "a concealed kong");
      expectThat(all(d.events, "drew").some((e) => e.reason === "kong" && e.from === "back"), "a replacement from the back");
    },
  },
  {
    name: "kong-added",
    description: "East pongs South's C2, and four turns later draws the fourth C2 and adds it to the pong. A replacement is drawn from the back.",
    options: {
      wall: {
        hands: hands({ 0: "C2 C2 C4 D1 D4 D7 B1 B4 B7 HE HS HW HN", 1: "C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HN" }),
        front: "D9 D9 B9 B9 D9 C2 B9",
        back: "HZ",
      },
    },
    play: (d) => {
      discard(d, 0, "D9");
      discard(d, 1, "C2");
      answer(d, 0, "pong");
      discard(d, 0, "HN");
      discard(d, 1, "B9");
      discard(d, 2, "B9");
      discard(d, 3, "D9");
      answer(d, 0, "kong");
      discard(d, 0, "HZ");
    },
    check: (d) => {
      const kong = all(d.events, "kongDeclared")[0];
      expectThat(kong.kongType === "added" && !kong.meld.concealed && kong.meld.from === 1 && kong.meld.tiles.length === 4, "the pong became a kong");
      expectThat(all(d.events, "claimed")[0].claim === "pong", "it started as a pong");
      expectThat(d.state.h.melds[0].length === 1, "one meld, not two");
    },
  },
  {
    name: "priority-pong-beats-chow",
    description: "East throws C3. South asks to chow and West asks to pong. South answers first. The pong takes the tile.",
    options: {
      wall: {
        hands: hands({ 1: "C1 C2 C4 C5 D2 D5 D8 B2 B5 B8 HE HS HW", 2: "C3 C3 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN" }),
        front: "C3 D9",
      },
    },
    play: (d) => {
      discard(d, 0, "C3");
      chow(d, 1, "C2", "C4");
      answer(d, 2, "pong");
      discard(d, 2, "HE");
    },
    check: (d) => {
      const claimed = all(d.events, "claimed");
      expectThat(claimed.length === 1 && claimed[0].claim === "pong" && claimed[0].seat === 2, "the pong wins the tile");
      expectThat(d.intents[1].type === "chow" && d.intents[2].type === "pong", "the chow was sent before the pong");
    },
  },
  {
    name: "priority-win-beats-pong",
    description: "East throws D1. West asks to pong and South asks to win. West answers first. The win takes the tile.",
    options: {
      wall: {
        hands: [JUNK[0], DRAGON_WAIT, "D1 D1 C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS", JUNK[2]],
        front: "B9",
      },
    },
    play: (d) => {
      discard(d, 0, "D1");
      answer(d, 2, "pong");
      answer(d, 1, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      expectThat(all(d.events, "claimed").length === 0, "no pong happens");
      expectThat(last(d, "won")!.seat === 1, "seat 1 wins");
    },
  },
  {
    name: "priority-two-winners-nearest",
    description: "East throws D1. South and North can both win on it and both ask. North answers first. South, nearer in turn order, wins.",
    options: {
      wall: {
        hands: [JUNK[0], DRAGON_WAIT, JUNK[2], "B1 B2 B3 B4 B5 B6 B7 B8 B9 HF HF HF D1"],
        front: "D9",
      },
    },
    play: (d) => {
      discard(d, 0, "D1");
      answer(d, 3, "win");
      answer(d, 1, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      expectThat(all(d.events, "won").length === 1 && last(d, "won")!.seat === 1, "only seat 1 wins");
      expectThat(same(last(d, "scored")!.scores, [-4, 4, 0, 0]), "seat 3 gets nothing");
    },
  },
  {
    name: "bonus-chain",
    description: "South is dealt a flower and an animal. The flower's replacement is a season, whose replacement is another animal, and so on: four bonus tiles set aside before play starts. East then draws a flower on its first turn.",
    options: {
      wall: {
        hands: hands({ 1: "C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS F1 AP" }),
        front: "F4 D9",
        back: "S2 AM HW HN B9",
      },
    },
    play: (d) => {
      discard(d, 0, "B9");
    },
    check: (d) => {
      const flowers = all(d.events, "flower");
      expectThat(same(flowers.map((e) => e.tile.kind), ["F1", "S2", "AM", "AP", "F4"]), "the chain order");
      expectThat(same(flowers.map((e) => e.seat), [1, 1, 1, 1, 0]), "four for seat 1, one for seat 0");
      expectThat(all(d.events, "drew").filter((e) => e.from === "back").length === 5, "five replacements from the back");
      expectThat(d.state.h.bonus[1].length === 4, "seat 1 holds four bonus tiles");
    },
  },
  {
    name: "win-on-replacement",
    description: "East's hand is complete on D1 but has no tai. It draws North's flower, which scores nothing for East, and the replacement is the D1: a win on a replacement tile, one tai.",
    options: { wall: { hands: hands({ 0: NO_TAI_WAIT }), front: "F4", back: "D1" } },
    play: (d) => {
      answer(d, 0, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      expectThat(last(d, "won")!.winType === "replacement", "a replacement win");
      expectThat(same(last(d, "scored")!.items, [{ rule: "replacementWin", count: 1, tai: 1 }]), "one tai, for the replacement");
      expectThat(same(last(d, "scored")!.scores, [6, -2, -2, -2]), "paid like a self-drawn win");
    },
  },
  {
    name: "tai-cap",
    description: "East draws into all pongs in one suit: two tai plus four is six, capped at five. Each of the others pays 32.",
    options: { wall: { hands: hands({ 0: "C1 C1 C1 C3 C3 C3 C5 C5 C5 C7 C7 C7 C9" }), front: "C9" } },
    play: (d) => {
      answer(d, 0, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      const scored = last(d, "scored")!;
      expectThat(scored.taiUncapped === 6 && scored.tai === 5, "six tai capped to five");
      expectThat(same(scored.scores, [96, -32, -32, -32]), "32 each");
    },
  },
  {
    name: "no-tai-no-win",
    description: "East draws the tile that completes its hand, but the hand has no tai, so no win is offered. It throws the tile. South's hand is complete on that tile too, also with no tai, and is not asked either.",
    options: {
      wall: {
        hands: hands({ 0: NO_TAI_WAIT, 1: "B1 B2 B3 B4 B5 B6 B7 B8 B9 D9 D9 D9 D1" }),
        front: "D1 C9",
      },
    },
    play: (d) => {
      expectThat(same(optionTypes(d, 0), ["discard"]), "no win offered to seat 0");
      discard(d, 0, "D1");
      expectThat(!isAsked(d, 0) && isAsked(d, 1) && same(optionTypes(d, 1), ["discard"]), "seat 1 was not asked to claim; it is simply on turn");
      discard(d, 1, "C9");
    },
    check: (d) => {
      expectThat(all(d.events, "won").length === 0, "nobody wins");
      expectThat(all(d.events, "intentRequested").every((e) => e.context === "turn"), "only turn requests");
    },
  },
  {
    name: "intent-rejected",
    description: "Three intents that must be refused: one from a seat that is not being asked, one that was not offered, and one for a tile the seat does not hold. Each produces a single intentRejected and changes nothing. The right discard then goes through.",
    options: { wall: { hands: JUNK, front: "C9 D9" } },
    play: (d) => {
      send(d, { type: "discard", seat: 2, tileId: 8 });
      send(d, { type: "win", seat: 0 });
      send(d, { type: "discard", seat: 0, tileId: 100 });
      discard(d, 0, "C9");
    },
    check: (d) => {
      const rejected = all(d.events, "intentRejected");
      expectThat(same(rejected.map((e) => e.reason), ["notYourTurn", "notOffered", "notOffered"]), "three rejections with these reasons");
      expectThat(all(d.events, "discarded").length === 1, "one discard went through");
      expectThat(same(d.events.map((e) => e.seq), d.events.map((_, i) => i)), "seq has no gaps");
    },
  },
  {
    name: "flower-and-animal-tai",
    description: "South is dealt its own season and an animal. It wins on East's discard with a hand that has no other tai: two tai, and the shooter pays 8.",
    options: {
      wall: {
        hands: hands({ 1: "C1 C2 C3 C4 C5 C6 C7 C8 C9 D5 D5 S2 AR" }),
        front: "D9",
        back: "D5 D1",
      },
    },
    play: (d) => {
      discard(d, 0, "D1");
      answer(d, 1, "win");
      answer(d, 0, "nextHand");
    },
    check: (d) => {
      const scored = last(d, "scored")!;
      expectThat(
        same(scored.items, [
          { rule: "seatFlower", count: 1, tai: 1 },
          { rule: "animal", count: 1, tai: 1 },
        ]),
        "one tai for the season, one for the animal",
      );
      expectThat(same(scored.payments, [{ from: 0, to: 1, amount: 8 }]), "the shooter pays 8");
    },
  },
  {
    name: "ai-hand-seed-7",
    description: "One full hand between the four AI profiles from seed 7, with no outside intents. Pins the shuffle, the deal and every AI decision.",
    options: { seed: 7, seats: AI_TABLE, maxHands: 1, wall: null },
    play: () => {},
    check: (d) => {
      expectThat(all(d.events, "handEnded").length === 1 && d.events[d.events.length - 1].type === "gameEnded", "one hand, then the game ends");
      expectThat(d.intents.length === 0, "no outside intents");
    },
  },
  {
    name: "ai-round-seed-2027",
    description: "A full round between the four AI profiles from seed 2027, starting with seat 2 as East. Pins dealer rotation, every hand's shuffle and the running scores through to the end of the game.",
    options: { seed: 2027, seats: AI_TABLE, maxHands: null, firstDealer: 2, wall: null },
    play: () => {},
    check: (d) => {
      const ended = all(d.events, "handEnded");
      expectThat(ended.filter((e) => !e.dealerStays).length === 4, "the deal passes four times");
      expectThat(d.events[d.events.length - 1].type === "gameEnded", "the game ends");
      expectThat(all(d.events, "handStarted")[0].dealer === 2, "seat 2 deals first");
    },
  },
  {
    name: "human-seat-with-ai-opponents",
    description: "Seat 0 is a human seat against the three v1 opponents, seed 31. Seat 0 throws whatever it draws and passes on every claim. Pins the requests a client is sent, including claim requests, through one hand.",
    options: {
      seed: 31,
      seats: [{ controller: "human" }, AI_TABLE[1], AI_TABLE[2], AI_TABLE[3]],
      maxHands: 1,
      wall: null,
    },
    play: (d) => {
      tsumogiriUntil(d, () => false);
    },
    check: (d) => {
      expectThat(d.events[d.events.length - 1].type === "gameEnded", "the game ends");
      expectThat(all(d.events, "intentRequested").every((e) => e.seat === 0), "only seat 0 is ever asked");
      expectThat(all(d.events, "intentRequested").some((e) => e.context === "handEnd"), "seat 0 is asked to continue");
    },
  },
];

// ---------------------------------------------------------------- output

/** One event or intent per line, so a change shows up as a readable diff. */
function lines(items: unknown[], indent: string): string {
  if (items.length === 0) return "[]";
  return "[\n" + items.map((item) => indent + "  " + JSON.stringify(item)).join(",\n") + "\n" + indent + "]";
}

function wallLines(wall: string[] | null, indent: string): string {
  if (wall === null) return "null";
  const rows: string[] = [];
  for (let i = 0; i < wall.length; i += 16) {
    rows.push(indent + "  " + wall.slice(i, i + 16).map((code) => JSON.stringify(code)).join(", "));
  }
  return "[\n" + rows.join(",\n") + "\n" + indent + "]";
}

function render(scenario: Scenario): string {
  return (
    "{\n" +
    '  "schema": ' + scenario.schema + ",\n" +
    '  "name": ' + JSON.stringify(scenario.name) + ",\n" +
    '  "description": ' + JSON.stringify(scenario.description) + ",\n" +
    '  "config": ' + JSON.stringify(scenario.config) + ",\n" +
    '  "wall": ' + wallLines(scenario.wall, "  ") + ",\n" +
    '  "intents": ' + lines(scenario.intents, "  ") + ",\n" +
    '  "expect": {\n' +
    '    "events": ' + lines(scenario.expect.events, "    ") + ",\n" +
    '    "scores": ' + JSON.stringify(scenario.expect.scores) + "\n" +
    "  }\n" +
    "}\n"
  );
}

function record(definition: Definition): Scenario {
  const d = start(definition.options);
  definition.play(d);
  definition.check(d);
  const events: GameEvent[] = d.events;
  return {
    schema: 1,
    name: definition.name,
    description: definition.description,
    config: {
      rules: d.config.rules,
      seed: d.config.seed,
      seats: d.config.seats.map((seat) => (seat.profile === undefined || seat.profile === null ? { controller: seat.controller } : { controller: seat.controller, profile: seat.profile })),
      firstDealer: d.config.firstDealer ?? 0,
      maxHands: d.config.maxHands ?? null,
    },
    wall: d.config.wall ?? null,
    intents: d.intents,
    expect: { events: events, scores: scoresFrom(events) },
  };
}

function main(): void {
  const check = process.argv.includes("--check");
  mkdirSync(OUT_DIR, { recursive: true });
  const names = new Set<string>();
  let stale = 0;
  for (const definition of DEFINITIONS) {
    if (names.has(definition.name)) throw new Error("duplicate scenario name " + definition.name);
    names.add(definition.name);
    const text = render(record(definition));
    const path = join(OUT_DIR, definition.name + ".json");
    if (check) {
      let onDisk = "";
      try {
        onDisk = readFileSync(path, "utf8");
      } catch {
        onDisk = "";
      }
      if (onDisk !== text) {
        stale++;
        console.log("out of date: " + definition.name);
      }
    } else {
      writeFileSync(path, text);
      console.log("recorded " + definition.name + " (" + (text.length / 1024).toFixed(1) + " KB)");
    }
  }
  const extra = readdirSync(OUT_DIR).filter((file) => file.endsWith(".json") && !names.has(file.slice(0, -5)));
  for (const file of extra) console.log("not produced by this script: " + file);
  if (check && (stale > 0 || extra.length > 0)) process.exit(1);
  if (check) console.log(DEFINITIONS.length + " scenarios are up to date");
}

main();
