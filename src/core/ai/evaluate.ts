// How the AI values a hand and fears a discard. Integers only.
//
// A hand is costed along several "routes" to a win, because a Singapore hand
// needs at least one tai: a hand that is complete but scores nothing cannot
// be declared. The cheapest route is the hand's cost. Lower is better.
//
//   standard     four sets and a pair. Free of penalty only when tai is
//                already certain (bonus tiles, a value-honour set).
//   honour pong  a pair of dragons or of the seat or prevailing wind, turned
//                into a pong.
//   all pongs    four triplets and a pair.
//   half flush   one suit plus honours.
//   full flush   one suit only.

import { honourTai, taiOf } from "../tai";
import {
  FIRST_ANIMAL,
  FIRST_FLOWER,
  FIRST_SEASON,
  FIRST_WIND,
  PLAYING_KINDS,
  SUITED_KINDS,
  bonusWind,
  emptyCounts,
  idiv,
  isAnimal,
  isDragon,
  isHonour,
  isSuited,
  rankOf,
  suitOf,
  windOfSeat,
} from "../tiles";
import type { AiProfile, AiWeights, MeldType, RulesConfig } from "../types";
import type { AiView } from "./aiview";
import { GROUP_HONOURS, shantenAllPongs, shantenMasked, shantenStandard } from "./shanten";

export const ROUTE_STANDARD = 0;
export const ROUTE_HONOUR_PONG = 1;
export const ROUTE_ALL_PONGS = 2;
export const ROUTE_HALF_FLUSH = 3;
export const ROUTE_FULL_FLUSH = 4;

/** A cost no real hand reaches: the route is closed. */
export const COST_CLOSED = 1000000;

/** No suit among the melds yet. */
const MELD_SUIT_NONE = -1;
/** Melds in two suits: no flush is possible. */
const MELD_SUIT_MIXED = 3;

export interface EvalContext {
  /** Own melds on the table. */
  melds: number;
  hasChow: boolean;
  /** MELD_SUIT_NONE, a suit 0 to 2, or MELD_SUIT_MIXED. */
  meldSuit: number;
  meldHonours: boolean;
  /** Tai already certain: bonus tiles plus value-honour melds on the table. */
  securedTai: number;
  seatWind: number;
  roundWind: number;
  /** Copies of each playing kind this seat cannot see. */
  unseen: number[];
  /** A bonus tile that would give this seat tai has not been seen yet. */
  bonusLive: boolean;
  speedOverValue: number;
  weights: AiWeights;
  rules: RulesConfig;
}

export interface HandEval {
  cost: number;
  route: number;
  /** The honour kind for ROUTE_HONOUR_PONG, the suit for the flush routes, else 0. */
  param: number;
  shanten: number;
}

/** Copies of each playing kind that are face up on the table or in this seat's hand are not "unseen". */
export function unseenCounts(view: AiView): number[] {
  const unseen = emptyCounts();
  for (let k = 0; k < PLAYING_KINDS; k++) unseen[k] = 4;
  for (let i = 0; i < view.handKinds.length; i++) unseen[view.handKinds[i]]--;
  for (let i = 0; i < view.history.length; i++) {
    // A claimed discard is counted with its meld below.
    if (!view.history[i].claimed) unseen[view.history[i].kind]--;
  }
  for (let seat = 0; seat < 4; seat++) {
    for (let i = 0; i < view.melds[seat].length; i++) {
      const meld = view.melds[seat][i];
      if (meld.kind < 0) continue;
      if (meld.type === "chow") {
        unseen[meld.kind]--;
        unseen[meld.kind + 1]--;
        unseen[meld.kind + 2]--;
      } else {
        unseen[meld.kind] -= meld.type === "kong" ? 4 : 3;
      }
    }
  }
  for (let k = 0; k < PLAYING_KINDS; k++) {
    if (unseen[k] < 0) unseen[k] = 0;
  }
  return unseen;
}

/** Tai a seat's visible bonus tiles are worth to it. */
export function bonusTai(bonus: number[], seatWind: number, rules: RulesConfig): number {
  let tai = 0;
  const flowerTai = taiOf("seatFlower", rules);
  const animalTai = taiOf("animal", rules);
  for (let i = 0; i < bonus.length; i++) {
    const kind = bonus[i];
    if (isAnimal(kind)) tai += animalTai;
    else if (bonusWind(kind) === seatWind) tai += flowerTai;
  }
  return tai;
}

export function makeContext(view: AiView, profile: AiProfile, weights: AiWeights, rules: RulesConfig): EvalContext {
  const ctx: EvalContext = {
    melds: 0,
    hasChow: false,
    meldSuit: MELD_SUIT_NONE,
    meldHonours: false,
    securedTai: bonusTai(view.bonus[view.seat], view.seatWind, rules),
    seatWind: view.seatWind,
    roundWind: view.roundWind,
    unseen: unseenCounts(view),
    bonusLive: false,
    speedOverValue: profile.speedOverValue,
    weights: weights,
    rules: rules,
  };
  const own = view.melds[view.seat];
  for (let i = 0; i < own.length; i++) addMeld(ctx, own[i].type, own[i].kind);

  // Is a bonus tile that scores for this seat still out there?
  const seen: boolean[] = [];
  for (let k = 0; k < 12; k++) seen.push(false);
  for (let seat = 0; seat < 4; seat++) {
    for (let i = 0; i < view.bonus[seat].length; i++) seen[view.bonus[seat][i] - FIRST_FLOWER] = true;
  }
  if (taiOf("seatFlower", rules) > 0) {
    if (!seen[view.seatWind]) ctx.bonusLive = true;
    if (!seen[FIRST_SEASON - FIRST_FLOWER + view.seatWind]) ctx.bonusLive = true;
  }
  if (taiOf("animal", rules) > 0) {
    for (let a = FIRST_ANIMAL - FIRST_FLOWER; a < 12; a++) {
      if (!seen[a]) ctx.bonusLive = true;
    }
  }
  return ctx;
}

/** Adds a meld to a context in place. `kind` is the meld's lowest tile. */
function addMeld(ctx: EvalContext, type: MeldType, kind: number): void {
  ctx.melds++;
  if (type === "chow") ctx.hasChow = true;
  if (isHonour(kind)) {
    ctx.meldHonours = true;
    ctx.securedTai += honourTai(kind, ctx.seatWind, ctx.roundWind, ctx.rules);
  } else {
    const suit = suitOf(kind);
    if (ctx.meldSuit === MELD_SUIT_NONE) ctx.meldSuit = suit;
    else if (ctx.meldSuit !== suit) ctx.meldSuit = MELD_SUIT_MIXED;
  }
}

/** A copy of a context with one more meld on the table. */
export function withMeld(ctx: EvalContext, type: MeldType, kind: number): EvalContext {
  const next: EvalContext = { ...ctx };
  addMeld(next, type, kind);
  return next;
}

/** Tai certain from the table plus concealed triplets of value honours. */
export function securedTaiWith(counts: number[], ctx: EvalContext): number {
  let tai = ctx.securedTai;
  for (let k = FIRST_WIND; k < PLAYING_KINDS; k++) {
    if (counts[k] >= 3) tai += honourTai(k, ctx.seatWind, ctx.roundWind, ctx.rules);
  }
  return tai;
}

/** What chasing extra tai is worth to this profile, in cost points. Zero for a pure speed player. */
function valueBonus(tai: number, ctx: EvalContext): number {
  return idiv(ctx.weights.valuePerTai * tai * (100 - ctx.speedOverValue), 100);
}

/**
 * The cost of one route for a hand, or COST_CLOSED when the route is not
 * open to it. `shantenOut` receives the route's shanten in slot 0.
 */
export function routeCost(counts: number[], ctx: EvalContext, route: number, param: number, shantenOut: number[]): number {
  const w = ctx.weights;
  const minTai = ctx.rules.minTai;
  shantenOut[0] = 8;

  if (route === ROUTE_STANDARD) {
    const shanten = shantenStandard(counts, ctx.melds);
    shantenOut[0] = shanten;
    let cost = shanten * w.shantenCost;
    if (securedTaiWith(counts, ctx) < minTai) cost += ctx.bonusLive ? w.hopePenalty : w.hopelessPenalty;
    return cost;
  }

  if (route === ROUTE_HONOUR_PONG) {
    if (ctx.melds >= 4 || counts[param] < 2) return COST_CLOSED;
    if (ctx.securedTai + honourTai(param, ctx.seatWind, ctx.roundWind, ctx.rules) < minTai) return COST_CLOSED;
    // The pair needs a third copy that can still turn up.
    if (counts[param] === 2 && ctx.unseen[param] < 1) return COST_CLOSED;
    const held = counts[param] > 3 ? 3 : counts[param];
    counts[param] -= held;
    const shanten = shantenStandard(counts, ctx.melds + 1) + (3 - held);
    counts[param] += held;
    shantenOut[0] = shanten;
    return shanten * w.shantenCost;
  }

  if (route === ROUTE_ALL_PONGS) {
    const tai = taiOf("allPongs", ctx.rules);
    if (ctx.hasChow || ctx.securedTai + tai < minTai) return COST_CLOSED;
    const shanten = shantenAllPongs(counts, ctx.melds);
    shantenOut[0] = shanten;
    return shanten * w.shantenCost - valueBonus(tai, ctx);
  }

  if (route === ROUTE_HALF_FLUSH || route === ROUTE_FULL_FLUSH) {
    const full = route === ROUTE_FULL_FLUSH;
    const tai = taiOf(full ? "fullFlush" : "halfFlush", ctx.rules);
    if (ctx.securedTai + tai < minTai) return COST_CLOSED;
    if (ctx.meldSuit !== MELD_SUIT_NONE && ctx.meldSuit !== param) return COST_CLOSED;
    if (full && ctx.meldHonours) return COST_CLOSED;
    let tiles = ctx.melds * 3;
    for (let k = param * 9; k < param * 9 + 9; k++) tiles += counts[k];
    if (!full) {
      for (let k = FIRST_WIND; k < PLAYING_KINDS; k++) tiles += counts[k];
    }
    if (tiles < w.flushMinTiles) return COST_CLOSED;
    const mask = (1 << param) | (full ? 0 : GROUP_HONOURS);
    const shanten = shantenMasked(counts, ctx.melds, mask);
    shantenOut[0] = shanten;
    return shanten * w.shantenCost - valueBonus(tai, ctx);
  }

  return COST_CLOSED;
}

/**
 * The cheapest route for a hand. Routes are tried in a fixed order and a
 * later route must be strictly cheaper to replace an earlier one.
 */
export function evaluateHand(counts: number[], ctx: EvalContext): HandEval {
  const shantenOut: number[] = [0];
  const best: HandEval = {
    cost: routeCost(counts, ctx, ROUTE_STANDARD, 0, shantenOut),
    route: ROUTE_STANDARD,
    param: 0,
    shanten: shantenOut[0],
  };
  for (let k = FIRST_WIND; k < PLAYING_KINDS; k++) {
    if (counts[k] === 2) consider(best, counts, ctx, ROUTE_HONOUR_PONG, k, shantenOut);
  }
  consider(best, counts, ctx, ROUTE_ALL_PONGS, 0, shantenOut);
  for (let suit = 0; suit < 3; suit++) consider(best, counts, ctx, ROUTE_HALF_FLUSH, suit, shantenOut);
  for (let suit = 0; suit < 3; suit++) consider(best, counts, ctx, ROUTE_FULL_FLUSH, suit, shantenOut);
  return best;
}

function consider(best: HandEval, counts: number[], ctx: EvalContext, route: number, param: number, shantenOut: number[]): void {
  const cost = routeCost(counts, ctx, route, param, shantenOut);
  if (cost < best.cost) {
    best.cost = cost;
    best.route = route;
    best.param = param;
    best.shanten = shantenOut[0];
  }
}

/**
 * Ukeire: how many unseen tiles would bring the hand closer along the route
 * it is on. Only tiles next to something already held are tried; a tile that
 * touches nothing cannot shorten a hand.
 */
export function ukeire(counts: number[], ctx: EvalContext, evaluation: HandEval): number {
  const shantenOut: number[] = [0];
  let total = 0;
  for (let k = 0; k < PLAYING_KINDS; k++) {
    if (ctx.unseen[k] <= 0 || !touches(counts, k)) continue;
    counts[k]++;
    const cost = routeCost(counts, ctx, evaluation.route, evaluation.param, shantenOut);
    counts[k]--;
    if (cost < evaluation.cost) total += ctx.unseen[k];
  }
  return total;
}

function touches(counts: number[], kind: number): boolean {
  if (counts[kind] > 0) return true;
  if (!isSuited(kind)) return false;
  const rank = rankOf(kind);
  const base = kind - rank;
  for (let r = rank - 2; r <= rank + 2; r++) {
    if (r >= 0 && r <= 8 && counts[base + r] > 0) return true;
  }
  return false;
}

// ---------------------------------------------------------------- danger

export interface TableRead {
  /** 0 to 100 per seat: how likely that seat is to be ready with a hand that can win. */
  threat: number[];
  /**
   * Per seat, per playing kind: the share of the tile's base risk that is
   * left, 0 to 100. 0 means that seat cannot win on this kind right now.
   */
  riskPercent: number[][];
  /** Per seat: the suit its melds point to, or -1. */
  flushSuit: number[];
}

/**
 * Reads the table for danger.
 *
 * A kind discarded at or after a seat's own latest discard is certainly safe
 * against that seat: its hand has not changed since, and it did not win on
 * that tile then. A kind it let go by one, two or three of its own discards
 * ago is probably still safe, by `riskByPassAge`. A kind the seat threw away
 * itself is seldom what it waits on, by `riskOwnDiscardPercent`.
 */
export function readTable(view: AiView, weights: AiWeights, rules: RulesConfig): TableRead {
  const read: TableRead = { threat: [0, 0, 0, 0], riskPercent: [], flushSuit: [-1, -1, -1, -1] };
  for (let seat = 0; seat < 4; seat++) {
    const percent: number[] = [];
    for (let k = 0; k < PLAYING_KINDS; k++) percent.push(100);
    read.riskPercent.push(percent);
    if (seat === view.seat) continue;

    // Walk the discards from the newest back, counting this seat's own
    // discards passed on the way: that count is the age of the pass.
    let discards = 0;
    for (let i = view.history.length - 1; i >= 0; i--) {
      const entry = view.history[i];
      let left = discards < weights.riskByPassAge.length ? weights.riskByPassAge[discards] : 100;
      if (entry.seat === seat) {
        if (weights.riskOwnDiscardPercent < left) left = weights.riskOwnDiscardPercent;
        if (discards === 0) left = 0;
        discards++;
      }
      if (left < percent[entry.kind]) percent[entry.kind] = left;
    }

    const melds = view.melds[seat];
    const seatWind = windOfSeat(seat, view.dealer);
    let visibleTai = bonusTai(view.bonus[seat], seatWind, rules);
    let suit = -1;
    let mixed = false;
    for (let i = 0; i < melds.length; i++) {
      const kind = melds[i].kind;
      if (kind < 0) continue;
      if (isHonour(kind)) {
        visibleTai += honourTai(kind, seatWind, view.roundWind, rules);
      } else if (suit < 0) {
        suit = suitOf(kind);
      } else if (suit !== suitOf(kind)) {
        mixed = true;
      }
    }
    if (melds.length >= 2 && suit >= 0 && !mixed) read.flushSuit[seat] = suit;

    const fromDiscards = discards * weights.threatPerDiscard;
    let threat =
      weights.threatByMelds[melds.length > 4 ? 4 : melds.length] +
      (fromDiscards > weights.threatDiscardCap ? weights.threatDiscardCap : fromDiscards);
    if (threat > 100) threat = 100;
    // A seat showing no tai and no flush may well be unable to win at all.
    if (visibleTai < rules.minTai && read.flushSuit[seat] < 0) threat = idiv(threat * weights.threatNoTaiPercent, 100);
    read.threat[seat] = threat;
  }
  return read;
}

/**
 * How risky it is to discard a kind, summed over the other seats. 0 is safe.
 *
 * `pushPercent` is how much of the danger counts for a hand this close to
 * ready (`dangerByShanten`): a ready hand may push through ordinary danger.
 * It does not get that discount against a seat whose threat has reached
 * `threatStrong`, where at least `strongThreatPercent` of the danger counts
 * however good the hand is. That is what lets a defensive player break a
 * ready hand rather than feed a seat with melds down.
 */
export function discardDanger(
  kind: number,
  view: AiView,
  read: TableRead,
  unseen: number[],
  weights: AiWeights,
  pushPercent: number,
): number {
  let danger = 0;
  for (let seat = 0; seat < 4; seat++) {
    if (seat === view.seat || read.riskPercent[seat][kind] === 0) continue;
    let risk: number;
    if (isSuited(kind)) {
      // Copies known to be elsewhere make a pair or pong wait less likely.
      risk = weights.riskSuitByRank[rankOf(kind)] - weights.riskPerVisibleCopy * (3 - unseen[kind]);
      if (risk < 0) risk = 0;
      if (read.flushSuit[seat] >= 0) {
        const percent = read.flushSuit[seat] === suitOf(kind) ? weights.riskFlushSuitPercent : weights.riskOffFlushPercent;
        risk = idiv(risk * percent, 100);
      }
    } else {
      const left = unseen[kind] > 3 ? 3 : unseen[kind];
      risk = weights.riskHonourByUnseen[left];
      const seatWind = windOfSeat(seat, view.dealer);
      const isValue = isDragon(kind) || kind === FIRST_WIND + seatWind || kind === FIRST_WIND + view.roundWind;
      if (isValue && left >= 2) risk += weights.riskValueHonourBonus;
    }
    risk = idiv(risk * read.riskPercent[seat][kind], 100);
    let counted = pushPercent;
    if (read.threat[seat] >= weights.threatStrong && counted < weights.strongThreatPercent) counted = weights.strongThreatPercent;
    danger += idiv(idiv(read.threat[seat] * risk, 100) * counted, 100);
  }
  return danger;
}

/** A small preference for what to keep when everything else is equal. Higher is worth more. */
export function keepValue(kind: number, ctx: EvalContext): number {
  if (kind < SUITED_KINDS) {
    const rank = rankOf(kind);
    const edge = rank < 8 - rank ? rank : 8 - rank;
    return 2 + (edge > 2 ? 2 : edge);
  }
  if (ctx.unseen[kind] === 0) return 0;
  return honourTai(kind, ctx.seatWind, ctx.roundWind, ctx.rules) > 0 ? 2 : 1;
}
