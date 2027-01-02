// What a seat may legally do: the options core offers for a turn and for a
// claim. Nothing outside core computes a legal move; clients pick from these.

import { bestWin } from "./tai";
import type { ScoredSet, WinCheck } from "./tai";
import {
  PLAYING_KINDS,
  SUITED_KINDS,
  emptyCounts,
  idiv,
  kindCode,
  rankOf,
  windOfSeat,
} from "./tiles";
import type { GameState, Intent, MeldState, WinType } from "./types";

/** Drawable tiles left: everything between the two ends, less the dead wall. */
export function wallLeft(state: GameState): number {
  return state.h.back - state.h.front + 1 - state.rules.deadWall;
}

/** Prevailing wind index for the current hand. */
export function roundWindOf(state: GameState): number {
  const round = idiv(state.dealPasses, 4);
  return round > 3 ? 3 : round;
}

/** Counts per playing kind for a list of tile ids. */
export function countsOf(state: GameState, tileIds: number[]): number[] {
  const counts = emptyCounts();
  for (let i = 0; i < tileIds.length; i++) counts[state.h.kinds[tileIds[i]]]++;
  return counts;
}

/** A seat's melds as the scorer sees them. */
export function scoredMelds(state: GameState, seat: number): ScoredSet[] {
  const melds = state.h.melds[seat];
  const sets: ScoredSet[] = [];
  for (let i = 0; i < melds.length; i++) {
    sets.push({ type: melds[i].type, kind: state.h.kinds[melds[i].tiles[0]] });
  }
  return sets;
}

/** Kinds of a seat's bonus tiles. */
export function bonusKinds(state: GameState, seat: number): number[] {
  const kinds: number[] = [];
  const bonus = state.h.bonus[seat];
  for (let i = 0; i < bonus.length; i++) kinds.push(state.h.kinds[bonus[i]]);
  return kinds;
}

/**
 * The best win for a seat, or null. `extraTileId` is a discard being claimed,
 * or -1 for a win on the seat's own draw.
 */
export function winFor(state: GameState, seat: number, extraTileId: number, winType: WinType): WinCheck | null {
  const counts = countsOf(state, state.h.hands[seat]);
  if (extraTileId >= 0) counts[state.h.kinds[extraTileId]]++;
  return bestWin(
    counts,
    {
      melds: scoredMelds(state, seat),
      bonus: bonusKinds(state, seat),
      seatWind: windOfSeat(seat, state.dealer),
      roundWind: roundWindOf(state),
      winType: winType,
    },
    state.rules,
  );
}

/** The win type of a win declared on the seat's own draw. */
export function ownDrawWinType(state: GameState): WinType {
  return state.h.lastDrawFrom === "back" ? "replacement" : "selfDraw";
}

function findPongOf(melds: MeldState[], kinds: number[], kind: number): number {
  for (let i = 0; i < melds.length; i++) {
    if (melds[i].type === "pong" && kinds[melds[i].tiles[0]] === kind) return i;
  }
  return -1;
}

/**
 * Options for the seat on turn, in a fixed order: win, kongs by kind, then
 * one discard per tile in hand order (kind, then id).
 *
 * Win and kong are offered only straight after a draw. A kong needs a
 * replacement tile, so it is not offered when the wall is spent.
 */
export function turnOptions(state: GameState, seat: number): Intent[] {
  const options: Intent[] = [];
  const hand = state.h.hands[seat];
  if (state.h.afterDraw) {
    if (winFor(state, seat, -1, ownDrawWinType(state)) !== null) {
      options.push({ type: "win", seat: seat });
    }
    if (wallLeft(state) > 0) {
      const counts = countsOf(state, hand);
      for (let k = 0; k < PLAYING_KINDS; k++) {
        if (counts[k] === 4) {
          options.push({ type: "kong", seat: seat, kongType: "concealed", kind: kindCode(k) });
        } else if (counts[k] === 1 && findPongOf(state.h.melds[seat], state.h.kinds, k) >= 0) {
          options.push({ type: "kong", seat: seat, kongType: "added", kind: kindCode(k) });
        }
      }
    }
  }
  for (let i = 0; i < hand.length; i++) {
    options.push({ type: "discard", seat: seat, tileId: hand[i] });
  }
  return options;
}

/** The lowest-id tile of a kind in a seat's hand, or -1. Hands are sorted by kind then id. */
export function firstOfKind(state: GameState, seat: number, kind: number): number {
  const hand = state.h.hands[seat];
  for (let i = 0; i < hand.length; i++) {
    if (state.h.kinds[hand[i]] === kind) return hand[i];
  }
  return -1;
}

/**
 * Options for a seat reacting to the open discard, in a fixed order: win,
 * kong, pong, chows (lowest run first), then pass. Empty when the seat can do
 * nothing, in which case it is not asked.
 */
export function claimOptions(state: GameState, seat: number): Intent[] {
  const options: Intent[] = [];
  const tileId = state.h.claimTileId;
  const from = state.h.claimFrom;
  if (tileId < 0 || seat === from) return options;
  const kind = state.h.kinds[tileId];
  const counts = countsOf(state, state.h.hands[seat]);

  if (winFor(state, seat, tileId, "discard") !== null) {
    options.push({ type: "win", seat: seat });
  }
  if (counts[kind] === 3 && wallLeft(state) > 0) {
    options.push({ type: "kong", seat: seat, kongType: "exposed", kind: kindCode(kind) });
  }
  if (counts[kind] >= 2) {
    options.push({ type: "pong", seat: seat });
  }
  // Chow only from the seat to the left, which is the seat before in turn order.
  if (seat === (from + 1) % 4 && kind < SUITED_KINDS) {
    const rank = rankOf(kind);
    // The run starts `offset` below the discard.
    for (let offset = 2; offset >= 0; offset--) {
      const low = rank - offset;
      if (low < 0 || low + 2 > 8) continue;
      const base = kind - offset;
      const needed: number[] = [];
      for (let i = 0; i < 3; i++) {
        if (base + i !== kind) needed.push(base + i);
      }
      if (counts[needed[0]] > 0 && counts[needed[1]] > 0) {
        options.push({
          type: "chow",
          seat: seat,
          tileIds: [firstOfKind(state, seat, needed[0]), firstOfKind(state, seat, needed[1])],
        });
      }
    }
  }
  if (options.length > 0) options.push({ type: "pass", seat: seat });
  return options;
}

/** True when two intents are the same answer. */
export function sameIntent(a: Intent, b: Intent): boolean {
  if (a.type !== b.type || a.seat !== b.seat) return false;
  if (a.type === "discard" && b.type === "discard") return a.tileId === b.tileId;
  if (a.type === "chow" && b.type === "chow") {
    return (
      Array.isArray(a.tileIds) &&
      Array.isArray(b.tileIds) &&
      a.tileIds.length === 2 &&
      b.tileIds.length === 2 &&
      a.tileIds[0] === b.tileIds[0] &&
      a.tileIds[1] === b.tileIds[1]
    );
  }
  if (a.type === "kong" && b.type === "kong") return a.kongType === b.kongType && a.kind === b.kind;
  return true;
}

/** Index of an intent in a list of options, or -1. */
export function findOption(options: Intent[], intent: Intent): number {
  for (let i = 0; i < options.length; i++) {
    if (sameIntent(options[i], intent)) return i;
  }
  return -1;
}
