// Counting what happened over many seeded hands: who won, who dealt in, how
// much was claimed. Used by the knob tests and by `pnpm ai:stats`.

import { createGame } from "../core/engine";
import type { Catalog, GameEvent, SeatConfig } from "../core/types";

export interface SeatStats {
  wins: number;
  /** Wins by own draw or on a replacement tile. */
  selfDrawWins: number;
  /** Times this seat's discard was won on. */
  dealIns: number;
  /** Sum of tai (after the cap) over this seat's wins. */
  taiTotal: number;
  /** Wins that scored all pongs, a half flush or a full flush. */
  valueWins: number;
  /** Chows, pongs and kongs called on discards. */
  claims: number;
  score: number;
}

export interface TableStats {
  hands: number;
  draws: number;
  events: number;
  seats: SeatStats[];
}

export function emptyStats(): TableStats {
  const seats: SeatStats[] = [];
  for (let s = 0; s < 4; s++) seats.push({ wins: 0, selfDrawWins: 0, dealIns: 0, taiTotal: 0, valueWins: 0, claims: 0, score: 0 });
  return { hands: 0, draws: 0, events: 0, seats: seats };
}

/** Adds one game's events to the totals. */
export function addEvents(stats: TableStats, events: GameEvent[]): void {
  stats.events += events.length;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (event.type === "handEnded") {
      stats.hands++;
      if (event.result === "draw") stats.draws++;
    } else if (event.type === "won") {
      stats.seats[event.seat].wins++;
      if (event.winType !== "discard") stats.seats[event.seat].selfDrawWins++;
      if (event.from !== null) stats.seats[event.from].dealIns++;
    } else if (event.type === "scored") {
      stats.seats[event.seat].taiTotal += event.tai;
      if (event.items.some((item) => item.rule === "allPongs" || item.rule === "halfFlush" || item.rule === "fullFlush")) {
        stats.seats[event.seat].valueWins++;
      }
      for (let p = 0; p < event.payments.length; p++) {
        stats.seats[event.payments[p].from].score -= event.payments[p].amount;
        stats.seats[event.payments[p].to].score += event.payments[p].amount;
      }
    } else if (event.type === "claimed") {
      stats.seats[event.seat].claims++;
    }
  }
}

/**
 * Plays `hands` single hands between four AI seats. Hand `i` uses seed
 * `firstSeed + i`, and the deal rotates with `i` so every seat is East
 * equally often.
 */
export function runHands(catalog: Catalog, profiles: string[], hands: number, firstSeed: number): TableStats {
  const stats = emptyStats();
  const seats: SeatConfig[] = profiles.map((profile) => ({ controller: "ai", profile: profile }));
  for (let i = 0; i < hands; i++) {
    const game = createGame(
      { rules: catalog.rules[0].id, seed: firstSeed + i, seats: seats, firstDealer: i % 4, maxHands: 1 },
      catalog,
    );
    addEvents(stats, game.events);
  }
  return stats;
}
