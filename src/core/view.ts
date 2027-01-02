// Hidden information. Core's own stream is complete; a client for one seat
// is given viewFor(events, seat), in which every tile that seat may not see
// has `kind: null`.

import type { GameEvent, Meld, Tile } from "./types";

function hidden(tile: Tile): Tile {
  return { id: tile.id, kind: null };
}

function hiddenTiles(tiles: Tile[]): Tile[] {
  const out: Tile[] = [];
  for (let i = 0; i < tiles.length; i++) out.push(hidden(tiles[i]));
  return out;
}

function hiddenMeld(meld: Meld): Meld {
  return { type: meld.type, tiles: hiddenTiles(meld.tiles), concealed: meld.concealed, from: meld.from };
}

/**
 * The events as one seat may see them.
 *
 * - `dealt`: other seats' tiles are hidden.
 * - `drew`: another seat's tile is hidden. (If it was a bonus tile, the
 *   `flower` event that follows shows it.)
 * - `kongDeclared`: another seat's concealed kong is hidden until `won` or
 *   `handEnded` shows it.
 * - `intentRequested` and `intentRejected` for other seats are left out: the
 *   options would give the hand away. `seq` therefore has gaps in a view.
 *   A rejection with `seat: -1` (the intent named no real seat) is kept for
 *   every seat, so the sender always gets an answer.
 * - Everything else is public and is returned as it is.
 *
 * Unchanged events are returned by reference, not copied.
 */
export function viewFor(events: GameEvent[], seat: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    switch (event.type) {
      case "dealt": {
        const hands: Tile[][] = [];
        for (let s = 0; s < event.hands.length; s++) {
          hands.push(s === seat ? event.hands[s] : hiddenTiles(event.hands[s]));
        }
        out.push({ seq: event.seq, type: "dealt", hands: hands });
        break;
      }
      case "drew":
        if (event.seat === seat) {
          out.push(event);
        } else {
          out.push({
            seq: event.seq,
            type: "drew",
            seat: event.seat,
            tile: hidden(event.tile),
            from: event.from,
            reason: event.reason,
            wallLeft: event.wallLeft,
          });
        }
        break;
      case "kongDeclared":
        if (event.seat === seat || !event.meld.concealed) {
          out.push(event);
        } else {
          out.push({
            seq: event.seq,
            type: "kongDeclared",
            seat: event.seat,
            kongType: event.kongType,
            meld: hiddenMeld(event.meld),
          });
        }
        break;
      case "intentRequested":
        if (event.seat === seat) out.push(event);
        break;
      case "intentRejected":
        // A rejection that names no real seat (-1) is kept in every view:
        // whoever sent it must hear about it, and it shows nothing hidden.
        if (event.seat === seat || event.seat < 0) out.push(event);
        break;
      default:
        out.push(event);
        break;
    }
  }
  return out;
}
