import { describe, expect, it } from "vitest";
import { windOfSeat } from "../src/core/index";
import type { GameEvent, Tile } from "../src/core/index";
import { PLAYER, TILE_COUNT, applyEvent, createTableModel, locate } from "../src/table/model";
import type { TableModel } from "../src/table/model";
import { scenarioStreams, seededStream } from "./helpers/client-streams";
import type { NamedStream } from "./helpers/client-streams";

// The table model is the client's picture of the game, built from seat 0's
// view alone. These tests replay real streams through it and check, after
// every event, that the picture is consistent and that it holds nothing the
// view did not show.

/** Every tile object anywhere inside an event. */
function tilesIn(value: unknown, out: Tile[]): void {
  if (Array.isArray(value)) {
    for (const item of value) tilesIn(item, out);
  } else if (value !== null && typeof value === "object") {
    const record = value as { [key: string]: unknown };
    if (typeof record.id === "number" && "kind" in record && Object.keys(record).length === 2) out.push(record as unknown as Tile);
    else for (const key of Object.keys(record)) tilesIn(record[key], out);
  }
}

function placesOf(model: TableModel): Map<number, number> {
  const count = new Map<number, number>();
  const add = (tile: Tile): void => {
    count.set(tile.id, (count.get(tile.id) ?? 0) + 1);
  };
  for (const seat of model.seats) {
    seat.concealed.forEach(add);
    seat.bonus.forEach(add);
    seat.discards.forEach(add);
    for (const meld of seat.melds) meld.tiles.forEach(add);
  }
  return count;
}

function replay(stream: NamedStream, check: (model: TableModel, event: GameEvent) => void): TableModel {
  const model = createTableModel();
  for (const event of stream.view) {
    applyEvent(model, event);
    check(model, event);
  }
  return model;
}

const scenarios = scenarioStreams();
const seeded = [1, 7, 42, 2027, 31337, 99, 123456, 8, 64, 500].map((seed) => seededStream(seed, 3));
const streams = scenarios.concat(seeded);

describe("table model", () => {
  it("has streams to replay", () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(20);
    const events = streams.reduce((sum, stream) => sum + stream.view.length, 0);
    expect(events).toBeGreaterThan(5000);
  });

  it("keeps every tile in at most one place, and hands the right size", () => {
    for (const stream of streams) {
      replay(stream, (model, event) => {
        for (const [id, count] of placesOf(model)) {
          expect(count, stream.name + " event " + event.seq + " tile " + id).toBe(1);
          expect(id).toBeGreaterThanOrEqual(0);
          expect(id).toBeLessThan(TILE_COUNT);
        }
        if (model.phase === "playing") {
          for (let seat = 0; seat < 4; seat++) {
            const size = model.seats[seat].concealed.length + 3 * model.seats[seat].melds.length;
            expect([13, 14], stream.name + " event " + event.seq + " seat " + seat + " holds " + size).toContain(size);
          }
        }
      });
    }
  });

  it("holds no face that seat 0 was not shown", () => {
    for (const stream of streams) {
      let shown = new Map<number, string>();
      replay(stream, (model, event) => {
        if (event.type === "handStarted") shown = new Map();
        const tiles: Tile[] = [];
        tilesIn(event, tiles);
        for (const tile of tiles) if (tile.kind !== null) shown.set(tile.id, tile.kind);
        for (let id = 0; id < TILE_COUNT; id++) {
          expect(model.kinds[id], stream.name + " event " + event.seq + " tile " + id).toBe(shown.get(id) ?? null);
        }
        // Every tile the model places carries the face the model knows, and no other.
        for (const seat of model.seats) {
          for (const tile of seat.concealed.concat(seat.bonus, seat.discards)) expect(tile.kind).toBe(model.kinds[tile.id]);
        }
      });
    }
  });

  it("never learns an opponent's concealed tile before the hand is over", () => {
    for (const stream of scenarios) {
      if (stream.full === null) continue;
      replay(stream, (model, event) => {
        if (model.ended !== null || model.phase === "idle") return;
        for (let seat = 1; seat < 4; seat++) {
          if (model.seats[seat].revealed) continue;
          for (const tile of model.seats[seat].concealed) {
            expect(tile.kind, stream.name + " event " + event.seq + " seat " + seat).toBeNull();
          }
        }
      });
    }
  });

  it("follows the wall count, the dealer, the scores and the open request", () => {
    for (const stream of streams) {
      let wallLeft = -1;
      const model = replay(stream, (model, event) => {
        if (event.type === "drew" || event.type === "discarded" || event.type === "handDrawn") wallLeft = event.wallLeft;
        if (event.type === "handStarted") {
          wallLeft = -1;
          expect(model.dealer).toBe(event.dealer);
          expect(model.hand).toBe(event.hand);
          expect(model.wallLeft).toBe(event.wallSize - event.deadWall);
        }
        if (event.type === "dealt") expect(model.wallLeft).toBe(148 - 15 - 52);
        if (wallLeft >= 0) expect(model.wallLeft, stream.name + " event " + event.seq).toBe(wallLeft);
        if (event.type === "scored") expect(model.scores).toEqual(event.scores);
        if (event.type === "intentRequested") expect(model.request).toBe(event);
        else if (event.type !== "intentRejected") expect(model.request).toBeNull();
        expect(model.scores.reduce((a, b) => a + b, 0)).toBe(0);
        expect(model.seq).toBe(event.seq);
      });
      if (stream.scores !== null) expect(model.scores, stream.name).toEqual(stream.scores);
    }
  });

  it("keeps the player's hand in table order with the drawn tile apart", () => {
    const order = (kind: string | null): number => (kind === null ? 999 : ["C", "D", "B", "H", "F", "S", "A"].indexOf(kind[0]));
    for (const stream of seeded) {
      replay(stream, (model, event) => {
        if (model.phase !== "playing") return;
        const seat = model.seats[PLAYER];
        const main = seat.drawnId >= 0 ? seat.concealed.slice(0, -1) : seat.concealed;
        if (seat.drawnId >= 0) expect(seat.concealed[seat.concealed.length - 1].id, stream.name + " event " + event.seq).toBe(seat.drawnId);
        for (let i = 1; i < main.length; i++) {
          expect(order(main[i - 1].kind), stream.name + " event " + event.seq).toBeLessThanOrEqual(order(main[i].kind));
        }
      });
    }
  });

  it("replaces a pong with the kong that grows out of it", () => {
    const stream = scenarios.find((item) => item.name === "kong-added");
    expect(stream).toBeDefined();
    let checked = false;
    replay(stream as NamedStream, (model, event) => {
      if (event.type !== "kongDeclared") return;
      const melds = model.seats[event.seat].melds;
      expect(melds.filter((meld) => meld.type === "kong")).toHaveLength(1);
      expect(melds.filter((meld) => meld.type === "pong")).toHaveLength(0);
      expect(melds[melds.length - 1].tiles).toHaveLength(4);
      checked = true;
    });
    expect(checked).toBe(true);
  });

  it("shows every hand once the hand has ended, and says where a tile is", () => {
    const stream = scenarios.find((item) => item.name === "discard-win-shooter-pays") as NamedStream;
    const model = replay(stream, () => {});
    expect(model.ended).not.toBeNull();
    expect(model.won).not.toBeNull();
    for (const seat of model.seats) {
      expect(seat.revealed).toBe(true);
      for (const tile of seat.concealed) expect(tile.kind).not.toBeNull();
    }
    const winner = model.won!.seat;
    expect(locate(model, model.won!.tile.id)).toBe("hand" + winner);
    const places = new Set<string>();
    for (let id = 0; id < TILE_COUNT; id++) places.add(locate(model, id));
    expect(places.has("wall")).toBe(true);
  });

  it("keeps the river: every discard in the order thrown, less the ones that were claimed", () => {
    for (const stream of streams) {
      let thrown: number[] = [];
      replay(stream, (model, event) => {
        if (event.type === "handStarted") thrown = [];
        if (event.type === "discarded") thrown.push(event.tile.id);
        if (event.type === "claimed") thrown = thrown.filter((id) => id !== event.tile.id);
        if (event.type === "won" && event.from !== null) thrown = thrown.filter((id) => id !== event.tile.id);
        expect(model.river.map((entry) => entry.tile.id), stream.name + " event " + event.seq).toEqual(thrown);
        // The river is the four seats' discards, merged.
        const perSeat = model.seats.reduce((sum, seat) => sum + seat.discards.length, 0);
        expect(model.river.length).toBe(perSeat);
        for (const entry of model.river) expect(model.seats[entry.seat].discards.some((tile) => tile.id === entry.tile.id)).toBe(true);
        if (model.lastDiscard !== null) expect(model.river[model.river.length - 1].tile.id).toBe(model.lastDiscard.id);
      });
    }
  });

  it("keeps every seat's wind fixed for the whole of a hand", () => {
    // A seat's wind is (seat - dealer + 4) mod 4, and the dealer is told once, by handStarted.
    // Nothing between two handStarted events may move it, whoever is on turn and however the hand ends.
    let hands = 0;
    for (const stream of streams) {
      let dealer = -1;
      let hand = -1;
      replay(stream, (model, event) => {
        if (event.type === "gameStarted") return;
        if (event.type === "handStarted") {
          dealer = event.dealer;
          hand = event.hand;
          hands++;
        }
        expect(model.dealer, stream.name + " event " + event.seq + " (" + event.type + ")").toBe(dealer);
        expect(model.hand, stream.name + " event " + event.seq).toBe(hand);
        const winds = [0, 1, 2, 3].map((seat) => windOfSeat(seat, model.dealer));
        expect(winds.slice().sort()).toEqual([0, 1, 2, 3]);
        expect(winds[dealer]).toBe(0);
        // The deal passing is announced by handEnded but takes effect only with the next hand.
        if (event.type === "handEnded") expect(model.dealer).toBe(dealer);
      });
    }
    expect(hands).toBeGreaterThan(40);
  });

  it("starts clean when a new game starts", () => {
    const model = createTableModel();
    for (const event of seeded[0].view) applyEvent(model, event);
    for (const event of seeded[1].view.slice(0, 3)) applyEvent(model, event);
    expect(model.hand).toBe(0);
    expect(model.scores).toEqual([0, 0, 0, 0]);
    expect(model.gameEnded).toBeNull();
    expect(placesOf(model).size).toBe(52);
  });
});
