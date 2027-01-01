// What the AI is allowed to know. Every AI decision is made from an AiView
// and nothing else, so an AI seat can never see more than a player sitting
// there could: its own tiles, and whatever is face up on the table.

import { wallLeft, roundWindOf } from "../options";
import { HAND_SIZE, WALL_SIZE, windOfSeat } from "../tiles";
import type { GameState, MeldType } from "../types";

export interface AiMeld {
  type: MeldType;
  /** Kind of the meld's lowest tile, or -1 for another seat's concealed kong. */
  kind: number;
  concealed: boolean;
}

export interface AiDiscard {
  seat: number;
  kind: number;
  claimed: boolean;
}

export interface AiView {
  seat: number;
  dealer: number;
  /** 0 East to 3 North. */
  seatWind: number;
  roundWind: number;
  wallLeft: number;
  /** Drawable tiles straight after the deal, before any replacement. */
  wallAtStart: number;
  /** Own concealed tiles, parallel arrays, sorted by kind then id. */
  handIds: number[];
  handKinds: number[];
  /** Melds per seat. */
  melds: AiMeld[][];
  /** Bonus tile kinds per seat. */
  bonus: number[][];
  /** Every discard of the hand in order, claimed or not. */
  history: AiDiscard[];
}

export function buildAiView(state: GameState, seat: number): AiView {
  const h = state.h;
  const handIds = h.hands[seat].slice();
  const handKinds: number[] = [];
  for (let i = 0; i < handIds.length; i++) handKinds.push(h.kinds[handIds[i]]);

  const melds: AiMeld[][] = [];
  const bonus: number[][] = [];
  for (let s = 0; s < 4; s++) {
    const seatMelds: AiMeld[] = [];
    for (let i = 0; i < h.melds[s].length; i++) {
      const meld = h.melds[s][i];
      const hidden = meld.concealed && s !== seat;
      seatMelds.push({
        type: meld.type,
        kind: hidden ? -1 : h.kinds[meld.tiles[0]],
        concealed: meld.concealed,
      });
    }
    melds.push(seatMelds);
    const seatBonus: number[] = [];
    for (let i = 0; i < h.bonus[s].length; i++) seatBonus.push(h.kinds[h.bonus[s][i]]);
    bonus.push(seatBonus);
  }

  const history: AiDiscard[] = [];
  for (let i = 0; i < h.history.length; i++) {
    history.push({
      seat: h.history[i].seat,
      kind: h.kinds[h.history[i].tileId],
      claimed: h.history[i].claimedBy !== null,
    });
  }

  return {
    seat: seat,
    dealer: state.dealer,
    seatWind: windOfSeat(seat, state.dealer),
    roundWind: roundWindOf(state),
    wallLeft: wallLeft(state),
    wallAtStart: WALL_SIZE - 4 * HAND_SIZE - state.rules.deadWall,
    handIds: handIds,
    handKinds: handKinds,
    melds: melds,
    bonus: bonus,
    history: history,
  };
}
