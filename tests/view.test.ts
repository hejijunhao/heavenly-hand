import { describe, expect, it } from "vitest";
import { createGame } from "../src/core/engine";
import type { GameEvent, Meld, SeatConfig, Tile } from "../src/core/types";
import { viewFor } from "../src/core/view";
import { defaultCatalog } from "../src/data/catalog";
import { aiPolicy, playGame } from "../src/headless/play";
import { all, answer, discard, send, start } from "./helpers/driver";
import { JUNK, hands } from "./helpers/fixtures";

const catalog = defaultCatalog();
const AI_TABLE: SeatConfig[] = [
  { controller: "ai", profile: "balanced" },
  { controller: "ai", profile: "kai" },
  { controller: "ai", profile: "ah-ma" },
  { controller: "ai", profile: "pak-rahim" },
];

/** Every tile object in an event, wherever it sits. */
function tilesIn(event: GameEvent): Tile[] {
  const meldTiles = (melds: Meld[]): Tile[] => melds.flatMap((meld) => meld.tiles);
  switch (event.type) {
    case "dealt":
      return event.hands.flat();
    case "flower":
    case "drew":
    case "discarded":
      return [event.tile];
    case "intentRequested":
      return event.tile === null ? [] : [event.tile];
    case "claimed":
      return [event.tile, ...event.meld.tiles];
    case "kongDeclared":
      return event.meld.tiles;
    case "won":
      return [event.tile, ...event.concealed, ...meldTiles(event.melds), ...event.bonus, ...meldTiles(event.sets), ...event.pair];
    case "handEnded":
      return [...event.hands.flat(), ...event.melds.flatMap(meldTiles)];
    default:
      return [];
  }
}

/**
 * Follows the full stream and the seat's view side by side. A tile's face may
 * appear in the view only if the seat owns the tile or the face has already
 * been made public by the full stream.
 */
function assertNoLeak(full: GameEvent[], view: GameEvent[], seat: number): void {
  const viewBySeq = new Map<number, GameEvent>();
  for (const event of view) viewBySeq.set(event.seq, event);

  let allowed = new Set<number>();
  for (const event of full) {
    // What this event makes visible to the seat.
    if (event.type === "handStarted") allowed = new Set();
    if (event.type === "dealt") event.hands[seat].forEach((tile) => allowed.add(tile.id));
    if (event.type === "drew" && event.seat === seat) allowed.add(event.tile.id);
    if (event.type === "flower" || event.type === "discarded") allowed.add(event.tile.id);
    if (event.type === "claimed") event.meld.tiles.forEach((tile) => allowed.add(tile.id));
    if (event.type === "kongDeclared" && (event.seat === seat || !event.meld.concealed)) {
      event.meld.tiles.forEach((tile) => allowed.add(tile.id));
    }
    if (event.type === "won" || event.type === "handEnded") tilesIn(event).forEach((tile) => allowed.add(tile.id));

    const seen = viewBySeq.get(event.seq);
    if (seen === undefined) continue;
    for (const tile of tilesIn(seen)) {
      if (tile.kind !== null && !allowed.has(tile.id)) {
        throw new Error("seat " + seat + " sees tile " + tile.id + " (" + tile.kind + ") in event " + event.seq + " " + event.type);
      }
    }
  }
}

describe("viewFor", () => {
  const game = () => start({ wall: { hands: hands({ 2: "C3 C6 C9 D3 D6 D9 B3 B6 B9 HE HS AC HN" }), front: "C9 D9", back: "HW" } });

  it("hides other seats' dealt tiles and shows the seat its own", () => {
    const d = game();
    const dealt = all(viewFor(d.events, 1), "dealt")[0];
    expect(dealt.hands[1].map((t) => t.kind).join(" ")).toBe(JUNK[1]);
    for (const seat of [0, 2, 3]) {
      expect(dealt.hands[seat].every((t) => t.kind === null)).toBe(true);
      expect(dealt.hands[seat].length).toBe(13);
    }
    expect(dealt.hands[0].map((t) => t.id)).toEqual(all(d.events, "dealt")[0].hands[0].map((t) => t.id));
  });

  it("hides other seats' draws and keeps everything else about them", () => {
    const d = game();
    const full = all(d.events, "drew");
    const seen = all(viewFor(d.events, 1), "drew");
    expect(seen.length).toBe(full.length);
    for (let i = 0; i < full.length; i++) {
      expect(seen[i].tile.kind).toBe(full[i].seat === 1 ? full[i].tile.kind : null);
      expect({ ...seen[i], tile: null }).toEqual({ ...full[i], tile: null });
      expect(seen[i].tile.id).toBe(full[i].tile.id);
    }
  });

  it("shows flowers, discards and claimed melds to everyone", () => {
    const d = start({
      wall: { hands: hands({ 2: "C3 C3 C9 D3 D6 D9 B3 B6 B9 HE HS AC HN" }), front: "C3 D9", back: "HW" },
    });
    discard(d, 0, "C3");
    answer(d, 2, "pong");
    for (let seat = 0; seat < 4; seat++) {
      const view = viewFor(d.events, seat);
      expect(all(view, "flower")).toEqual(all(d.events, "flower"));
      expect(all(view, "discarded")).toEqual(all(d.events, "discarded"));
      expect(all(view, "claimed")).toEqual(all(d.events, "claimed"));
    }
  });

  it("leaves out requests and rejections meant for other seats", () => {
    const d = game();
    send(d, { type: "pass", seat: 0 });
    expect(all(d.events, "intentRejected").length).toBe(1);
    expect(all(viewFor(d.events, 0), "intentRequested").length).toBe(1);
    expect(all(viewFor(d.events, 0), "intentRejected").length).toBe(1);
    for (const seat of [1, 2, 3]) {
      expect(all(viewFor(d.events, seat), "intentRequested")).toEqual([]);
      expect(all(viewFor(d.events, seat), "intentRejected")).toEqual([]);
    }
  });

  it("keeps a rejection that names no real seat in every view, so the sender always hears of it", () => {
    const d = game();
    send(d, { type: "discard", seat: 9, tileId: 0 });
    const rejected = all(d.events, "intentRejected");
    expect(rejected.length).toBe(1);
    expect(rejected[0]).toMatchObject({ seat: -1, reason: "notYourTurn" });
    for (let seat = 0; seat < 4; seat++) {
      expect(all(viewFor(d.events, seat), "intentRejected")).toEqual(rejected);
    }
  });

  it("does not change the full stream or its events", () => {
    const d = game();
    const before = JSON.stringify(d.events);
    viewFor(d.events, 1);
    viewFor(d.events, 3);
    expect(JSON.stringify(d.events)).toBe(before);
  });

  it("keeps seq values, so a view lines up with the full stream", () => {
    const d = game();
    const view = viewFor(d.events, 2);
    const seqs = view.map((e) => e.seq);
    expect(seqs).toEqual(seqs.slice().sort((a, b) => a - b));
    for (const event of view) expect(d.events[event.seq].type).toBe(event.type);
  });

  it("reveals everything at the end of the hand", () => {
    const events = createGame({ rules: "sg-v1", seed: 8, seats: AI_TABLE, maxHands: 1 }, catalog).events;
    for (let seat = 0; seat < 4; seat++) {
      const ended = all(viewFor(events, seat), "handEnded")[0];
      expect(ended).toEqual(all(events, "handEnded")[0]);
      expect(ended.hands.flat().every((tile) => tile.kind !== null)).toBe(true);
    }
  });

  it("never shows a seat a face it is not entitled to, over many AI hands", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const events = createGame({ rules: "sg-v1", seed: seed, seats: AI_TABLE, firstDealer: seed % 4, maxHands: 2 }, catalog).events;
      for (let seat = 0; seat < 4; seat++) assertNoLeak(events, viewFor(events, seat), seat);
    }
  });

  it("never leaks when a human seat is being asked, either", () => {
    const profile = catalog.ai.profiles[0];
    for (let seed = 1; seed <= 20; seed++) {
      const seats: SeatConfig[] = [{ controller: "human" }, AI_TABLE[1], AI_TABLE[2], AI_TABLE[3]];
      const played = playGame({ rules: "sg-v1", seed: seed, seats: seats, maxHands: 1 }, catalog, [aiPolicy(profile), null, null, null]);
      for (let seat = 0; seat < 4; seat++) assertNoLeak(played.events, viewFor(played.events, seat), seat);
      // Seat 0 sees its own requests; nobody else does.
      expect(all(viewFor(played.events, 0), "intentRequested").length).toBeGreaterThan(0);
      expect(all(viewFor(played.events, 1), "intentRequested")).toEqual([]);
    }
  });

  it("catches a leak if there were one (the checker itself works)", () => {
    const events = createGame({ rules: "sg-v1", seed: 8, seats: AI_TABLE, maxHands: 1 }, catalog).events;
    // The full stream passed off as seat 1's view must be caught.
    expect(() => assertNoLeak(events, events, 1)).toThrow(/seat 1 sees tile/);
    // So must a view that is right except for one other seat's draw.
    const view = viewFor(events, 1);
    const at = view.findIndex((e) => e.type === "drew" && e.seat !== 1 && e.tile.kind === null);
    const original = events[view[at].seq];
    const tampered = view.slice();
    tampered[at] = original;
    expect(() => assertNoLeak(events, tampered, 1)).toThrow(/seat 1 sees tile/);
  });
});
