// The client's picture of the table, built from seat 0's view of the event
// stream and from nothing else.
//
// It holds no rules. It only records where each tile was last seen to go:
// into a hand, onto the table as a meld or a bonus tile, into a discard
// block. What is legal, what scores and who may claim all stay in core.

import { kindFromCode } from "../core/index";
import type {
  GameEndedEvent,
  GameEvent,
  HandEndedEvent,
  IntentRejectedEvent,
  IntentRequestedEvent,
  Meld,
  ScoredEvent,
  Tile,
  WonEvent,
} from "../core/index";

export const SEATS = 4;
export const TILE_COUNT = 148;
/** The seat this client plays. */
export const PLAYER = 0;

export interface SeatModel {
  /** Tiles in the hand, in the order they are shown. */
  concealed: Tile[];
  /** The tile just drawn, shown a little apart until the next discard. -1 when none. */
  drawnId: number;
  melds: Meld[];
  bonus: Tile[];
  discards: Tile[];
  /** The hand has been turned face up. */
  revealed: boolean;
}

export type Phase = "idle" | "dealing" | "playing" | "handEnd" | "gameEnd";

export interface TableModel {
  phase: Phase;
  rules: string;
  seed: number;
  /** AI profile id per seat, null for a seat core does not play. */
  profiles: (string | null)[];
  seats: SeatModel[];
  hand: number;
  roundWind: string;
  dealer: number;
  dealerStreak: number;
  wallLeft: number;
  scores: number[];
  /** Seat that last drew or claimed. -1 before the first draw. */
  turn: number;
  /** Every discard still lying in the middle, in the order it was thrown. A claimed tile leaves it. */
  river: { seat: number; tile: Tile }[];
  lastDiscard: { seat: number; id: number } | null;
  /** The open request for this client's seat. */
  request: IntentRequestedEvent | null;
  rejected: IntentRejectedEvent | null;
  won: WonEvent | null;
  scored: ScoredEvent | null;
  /** The hand ended with no winner. */
  drawn: boolean;
  ended: HandEndedEvent | null;
  gameEnded: GameEndedEvent | null;
  /** Face of every tile by id, as far as this client has been shown it. */
  kinds: (string | null)[];
  /** seq of the last event applied, -1 before any. */
  seq: number;
}

function emptySeat(): SeatModel {
  return { concealed: [], drawnId: -1, melds: [], bonus: [], discards: [], revealed: false };
}

export function createTableModel(): TableModel {
  const kinds: (string | null)[] = [];
  for (let i = 0; i < TILE_COUNT; i++) kinds.push(null);
  return {
    phase: "idle",
    rules: "",
    seed: 0,
    profiles: [null, null, null, null],
    seats: [emptySeat(), emptySeat(), emptySeat(), emptySeat()],
    hand: 0,
    roundWind: "E",
    dealer: 0,
    dealerStreak: 0,
    wallLeft: 0,
    scores: [0, 0, 0, 0],
    turn: -1,
    river: [],
    lastDiscard: null,
    request: null,
    rejected: null,
    won: null,
    scored: null,
    drawn: false,
    ended: null,
    gameEnded: null,
    kinds: kinds,
    seq: -1,
  };
}

function copyTile(tile: Tile): Tile {
  return { id: tile.id, kind: tile.kind };
}

function copyTiles(tiles: Tile[]): Tile[] {
  const out: Tile[] = [];
  for (const tile of tiles) out.push(copyTile(tile));
  return out;
}

function copyMeld(meld: Meld): Meld {
  return { type: meld.type, tiles: copyTiles(meld.tiles), concealed: meld.concealed, from: meld.from };
}

function copyMelds(melds: Meld[]): Meld[] {
  const out: Meld[] = [];
  for (const meld of melds) out.push(copyMeld(meld));
  return out;
}

function removeById(tiles: Tile[], id: number): boolean {
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].id === id) {
      tiles.splice(i, 1);
      return true;
    }
  }
  return false;
}

function removeFromRiver(model: TableModel, id: number): void {
  for (let i = model.river.length - 1; i >= 0; i--) {
    if (model.river[i].tile.id === id) {
      model.river.splice(i, 1);
      return;
    }
  }
}

function hasId(tiles: Tile[], id: number): boolean {
  for (const tile of tiles) if (tile.id === id) return true;
  return false;
}

/** Display order for a hand whose faces are known: table order, then id. Unknown faces keep their place at the end. */
function sortHand(tiles: Tile[]): void {
  tiles.sort(function (a: Tile, b: Tile): number {
    const ka = a.kind === null ? 999 : kindFromCode(a.kind);
    const kb = b.kind === null ? 999 : kindFromCode(b.kind);
    if (ka !== kb) return ka - kb;
    return a.id - b.id;
  });
}

/** Keeps the just-drawn tile last, apart from the sorted hand. */
function arrange(seat: SeatModel, sorted: boolean): void {
  if (!sorted) return;
  sortHand(seat.concealed);
  if (seat.drawnId < 0) return;
  for (let i = 0; i < seat.concealed.length; i++) {
    if (seat.concealed[i].id === seat.drawnId) {
      const drawn = seat.concealed.splice(i, 1)[0];
      seat.concealed.push(drawn);
      return;
    }
  }
  seat.drawnId = -1;
}

function note(model: TableModel, tile: Tile): void {
  if (tile.kind !== null) model.kinds[tile.id] = tile.kind;
}

function noteMeld(model: TableModel, meld: Meld): void {
  for (const tile of meld.tiles) note(model, tile);
}

/** Applies one event from seat 0's view. Events must arrive in order. */
export function applyEvent(model: TableModel, event: GameEvent): void {
  model.seq = event.seq;
  if (event.type !== "intentRequested" && event.type !== "intentRejected") {
    model.request = null;
    model.rejected = null;
  }

  switch (event.type) {
    case "gameStarted": {
      const fresh = createTableModel();
      Object.assign(model, fresh);
      model.seq = event.seq;
      model.rules = event.rules;
      model.seed = event.seed;
      for (const info of event.seats) model.profiles[info.seat] = info.profile;
      break;
    }
    case "handStarted": {
      model.phase = "dealing";
      model.seats = [emptySeat(), emptySeat(), emptySeat(), emptySeat()];
      for (let i = 0; i < TILE_COUNT; i++) model.kinds[i] = null;
      model.hand = event.hand;
      model.roundWind = event.roundWind;
      model.dealer = event.dealer;
      model.dealerStreak = event.dealerStreak;
      model.wallLeft = event.wallSize - event.deadWall;
      model.turn = -1;
      model.river = [];
      model.lastDiscard = null;
      model.won = null;
      model.scored = null;
      model.drawn = false;
      model.ended = null;
      break;
    }
    case "dealt": {
      for (let s = 0; s < SEATS; s++) {
        const seat = model.seats[s];
        seat.concealed = copyTiles(event.hands[s]);
        model.wallLeft -= seat.concealed.length;
        for (const tile of seat.concealed) note(model, tile);
        arrange(seat, s === PLAYER);
      }
      break;
    }
    case "flower": {
      const seat = model.seats[event.seat];
      removeById(seat.concealed, event.tile.id);
      if (seat.drawnId === event.tile.id) seat.drawnId = -1;
      seat.bonus.push(copyTile(event.tile));
      note(model, event.tile);
      break;
    }
    case "drew": {
      const seat = model.seats[event.seat];
      seat.concealed.push(copyTile(event.tile));
      // A replacement for a dealt bonus tile joins the hand; a tile drawn on a turn stands apart.
      seat.drawnId = model.phase === "dealing" && event.reason === "flower" ? -1 : event.tile.id;
      if (event.reason === "turn") model.phase = "playing";
      model.wallLeft = event.wallLeft;
      model.turn = event.seat;
      note(model, event.tile);
      arrange(seat, event.seat === PLAYER);
      break;
    }
    case "intentRequested": {
      model.request = event;
      model.rejected = null;
      break;
    }
    case "intentRejected": {
      model.rejected = event;
      break;
    }
    case "discarded": {
      const seat = model.seats[event.seat];
      removeById(seat.concealed, event.tile.id);
      seat.drawnId = -1;
      seat.discards.push(copyTile(event.tile));
      model.river.push({ seat: event.seat, tile: copyTile(event.tile) });
      model.lastDiscard = { seat: event.seat, id: event.tile.id };
      model.wallLeft = event.wallLeft;
      note(model, event.tile);
      arrange(seat, event.seat === PLAYER);
      break;
    }
    case "claimed": {
      const seat = model.seats[event.seat];
      removeById(model.seats[event.from].discards, event.tile.id);
      removeFromRiver(model, event.tile.id);
      for (const tile of event.meld.tiles) removeById(seat.concealed, tile.id);
      seat.drawnId = -1;
      seat.melds.push(copyMeld(event.meld));
      noteMeld(model, event.meld);
      model.lastDiscard = null;
      model.turn = event.seat;
      arrange(seat, event.seat === PLAYER);
      break;
    }
    case "kongDeclared": {
      const seat = model.seats[event.seat];
      for (const tile of event.meld.tiles) removeById(seat.concealed, tile.id);
      seat.drawnId = -1;
      let replaced = false;
      if (event.kongType === "added") {
        // The pong this kong grew out of shares three of its tiles.
        for (let m = 0; m < seat.melds.length && !replaced; m++) {
          if (seat.melds[m].type === "pong" && hasId(event.meld.tiles, seat.melds[m].tiles[0].id)) {
            seat.melds[m] = copyMeld(event.meld);
            replaced = true;
          }
        }
      }
      if (!replaced) seat.melds.push(copyMeld(event.meld));
      noteMeld(model, event.meld);
      arrange(seat, event.seat === PLAYER);
      break;
    }
    case "won": {
      const seat = model.seats[event.seat];
      if (event.from !== null) {
        removeById(model.seats[event.from].discards, event.tile.id);
        removeFromRiver(model, event.tile.id);
      }
      seat.concealed = copyTiles(event.concealed);
      seat.drawnId = -1;
      seat.melds = copyMelds(event.melds);
      seat.bonus = copyTiles(event.bonus);
      seat.revealed = true;
      for (const tile of seat.concealed) note(model, tile);
      for (const meld of seat.melds) noteMeld(model, meld);
      model.lastDiscard = null;
      model.won = event;
      break;
    }
    case "scored": {
      model.scored = event;
      model.scores = event.scores.slice();
      break;
    }
    case "handDrawn": {
      model.drawn = true;
      model.wallLeft = event.wallLeft;
      break;
    }
    case "handEnded": {
      for (let s = 0; s < SEATS; s++) {
        const seat = model.seats[s];
        seat.concealed = copyTiles(event.hands[s]);
        seat.drawnId = -1;
        seat.melds = copyMelds(event.melds[s]);
        seat.revealed = true;
        for (const tile of seat.concealed) note(model, tile);
        for (const meld of seat.melds) noteMeld(model, meld);
        sortHand(seat.concealed);
      }
      model.ended = event;
      model.phase = "handEnd";
      break;
    }
    case "gameEnded": {
      model.gameEnded = event;
      model.scores = event.scores.slice();
      model.phase = "gameEnd";
      break;
    }
  }
}

/** Where a tile is, for checks and for the debug API. */
export function locate(model: TableModel, id: number): string {
  for (let s = 0; s < SEATS; s++) {
    const seat = model.seats[s];
    if (hasId(seat.concealed, id)) return "hand" + s;
    if (hasId(seat.bonus, id)) return "bonus" + s;
    if (hasId(seat.discards, id)) return "discard" + s;
    for (const meld of seat.melds) if (hasId(meld.tiles, id)) return "meld" + s;
  }
  return "wall";
}
