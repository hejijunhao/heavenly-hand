// Tai counting and payments. The numbers come from the rules config; this
// file only knows how to recognise each rule.

import { decompose } from "./decompose";
import type { Decomposition } from "./decompose";
import {
  FIRST_WIND,
  bonusWind,
  isAnimal,
  isDragon,
  isFlowerOrSeason,
  isHonour,
  isSuited,
  suitOf,
} from "./tiles";
import type { MeldType, Payment, RulesConfig, TaiItem, WinType } from "./types";

/** Every rule id the scorer understands. A tai table may use any subset. */
export const TAI_RULE_IDS: string[] = [
  "seatFlower",
  "animal",
  "dragonPong",
  "seatWind",
  "prevailingWind",
  "replacementWin",
  "allPongs",
  "halfFlush",
  "fullFlush",
];

/** A set as the scorer sees it. For a chow, `kind` is its lowest tile. */
export interface ScoredSet {
  type: MeldType;
  kind: number;
}

export interface ScoreInput {
  /** The four sets: exposed melds and kongs first, then the concealed sets. */
  sets: ScoredSet[];
  /** Kind of the pair. */
  pair: number;
  /** Kinds of the winner's bonus tiles. */
  bonus: number[];
  /** 0 East to 3 North. */
  seatWind: number;
  roundWind: number;
  winType: WinType;
}

export interface ScoreResult {
  items: TaiItem[];
  taiUncapped: number;
  tai: number;
}

/** How many times a rule applies to a hand. 0 when it does not. */
export function countRule(rule: string, input: ScoreInput): number {
  let count = 0;
  switch (rule) {
    case "seatFlower":
      for (let i = 0; i < input.bonus.length; i++) {
        const kind = input.bonus[i];
        if (isFlowerOrSeason(kind) && bonusWind(kind) === input.seatWind) count++;
      }
      return count;
    case "animal":
      for (let i = 0; i < input.bonus.length; i++) {
        if (isAnimal(input.bonus[i])) count++;
      }
      return count;
    case "dragonPong":
      for (let i = 0; i < input.sets.length; i++) {
        if (input.sets[i].type !== "chow" && isDragon(input.sets[i].kind)) count++;
      }
      return count;
    case "seatWind":
      return hasSetOf(input, FIRST_WIND + input.seatWind) ? 1 : 0;
    case "prevailingWind":
      return hasSetOf(input, FIRST_WIND + input.roundWind) ? 1 : 0;
    case "replacementWin":
      return input.winType === "replacement" ? 1 : 0;
    case "allPongs":
      for (let i = 0; i < input.sets.length; i++) {
        if (input.sets[i].type === "chow") return 0;
      }
      return 1;
    case "halfFlush":
      return suitCount(input) === 1 && hasHonours(input) ? 1 : 0;
    case "fullFlush":
      return suitCount(input) === 1 && !hasHonours(input) ? 1 : 0;
    default:
      return 0;
  }
}

function hasSetOf(input: ScoreInput, kind: number): boolean {
  for (let i = 0; i < input.sets.length; i++) {
    if (input.sets[i].type !== "chow" && input.sets[i].kind === kind) return true;
  }
  return false;
}

/** Number of distinct suits among the sets and the pair. */
function suitCount(input: ScoreInput): number {
  const seen: boolean[] = [false, false, false];
  for (let i = 0; i < input.sets.length; i++) {
    if (isSuited(input.sets[i].kind)) seen[suitOf(input.sets[i].kind)] = true;
  }
  if (isSuited(input.pair)) seen[suitOf(input.pair)] = true;
  let count = 0;
  for (let s = 0; s < 3; s++) if (seen[s]) count++;
  return count;
}

function hasHonours(input: ScoreInput): boolean {
  for (let i = 0; i < input.sets.length; i++) {
    if (isHonour(input.sets[i].kind)) return true;
  }
  return isHonour(input.pair);
}

/** Scores one decomposition against the tai table, in table order. */
export function scoreHand(input: ScoreInput, rules: RulesConfig): ScoreResult {
  const items: TaiItem[] = [];
  let total = 0;
  for (let i = 0; i < rules.tai.length; i++) {
    const entry = rules.tai[i];
    const count = countRule(entry.rule, input);
    if (count > 0 && entry.tai > 0) {
      items.push({ rule: entry.rule, count: count, tai: count * entry.tai });
      total += count * entry.tai;
    }
  }
  return { items: items, taiUncapped: total, tai: total > rules.taiCap ? rules.taiCap : total };
}

export interface WinCheck {
  decomposition: Decomposition;
  score: ScoreResult;
}

export interface WinContext {
  /** Sets already on the table for this seat (chows, pongs, kongs). */
  melds: ScoredSet[];
  bonus: number[];
  seatWind: number;
  roundWind: number;
  winType: WinType;
}

/**
 * The best-scoring way to read a hand as a win, or null when the concealed
 * tiles do not form the missing sets and a pair, or when the best reading is
 * below the minimum tai. `concealedCounts` includes the winning tile.
 *
 * Ties go to the first decomposition in decompose() order.
 */
export function bestWin(concealedCounts: number[], ctx: WinContext, rules: RulesConfig): WinCheck | null {
  const options = decompose(concealedCounts, 4 - ctx.melds.length);
  let best: WinCheck | null = null;
  for (let i = 0; i < options.length; i++) {
    const sets: ScoredSet[] = ctx.melds.slice();
    for (let j = 0; j < options[i].sets.length; j++) sets.push(options[i].sets[j]);
    const score = scoreHand(
      {
        sets: sets,
        pair: options[i].pair,
        bonus: ctx.bonus,
        seatWind: ctx.seatWind,
        roundWind: ctx.roundWind,
        winType: ctx.winType,
      },
      rules,
    );
    if (best === null || score.taiUncapped > best.score.taiUncapped) {
      best = { decomposition: options[i], score: score };
    }
  }
  if (best === null || best.score.taiUncapped < rules.minTai) return null;
  return best;
}

/**
 * Who pays whom. A discard win is paid by the shooter alone. A self-drawn or
 * replacement win is paid by each of the other three, listed in turn order
 * after the winner.
 */
export function paymentsFor(
  winner: number,
  winType: WinType,
  shooter: number | null,
  tai: number,
  rules: RulesConfig,
): Payment[] {
  const points = rules.payments.pointsByTai[tai];
  const payments: Payment[] = [];
  if (winType === "discard" && shooter !== null) {
    payments.push({ from: shooter, to: winner, amount: points * rules.payments.discardShooterMultiplier });
    return payments;
  }
  for (let i = 1; i <= 3; i++) {
    payments.push({ from: (winner + i) % 4, to: winner, amount: points * rules.payments.selfDrawMultiplier });
  }
  return payments;
}

/** Tai that a value honour is worth to a seat: dragons, the seat wind, the prevailing wind. */
export function honourTai(kind: number, seatWind: number, roundWind: number, rules: RulesConfig): number {
  let tai = 0;
  if (isDragon(kind)) tai += taiOf("dragonPong", rules);
  if (kind === FIRST_WIND + seatWind) tai += taiOf("seatWind", rules);
  if (kind === FIRST_WIND + roundWind) tai += taiOf("prevailingWind", rules);
  return tai;
}

/** The tai a rule is worth in this table, 0 when the table does not list it. */
export function taiOf(rule: string, rules: RulesConfig): number {
  for (let i = 0; i < rules.tai.length; i++) {
    if (rules.tai[i].rule === rule) return rules.tai[i].tai;
  }
  return 0;
}
