// The rules engine. One intent in, a list of events out, synchronously.
//
// The engine is a step loop: each step does one thing and names the next.
// The loop runs until it needs an answer from a seat that core does not play,
// or the game is over. There is no recursion, so a game between four AI seats
// is a single call.

import { buildAiView } from "./ai/aiview";
import { chooseClaimIntent, chooseTurnIntent } from "./ai/decide";
import { catalogProblems, copyWeights, findProfile, findRules } from "./config";
import {
  claimOptions,
  findOption,
  ownDrawWinType,
  roundWindOf,
  turnOptions,
  wallLeft,
  winFor,
} from "./options";
import { paymentsFor } from "./tai";
import {
  HAND_SIZE,
  WALL_SIZE,
  WIND_CODES,
  isBonus,
  kindCode,
  kindFromCode,
} from "./tiles";
import type {
  AiProfile,
  Catalog,
  GameConfig,
  GameEvent,
  GameState,
  HandResult,
  HandState,
  Intent,
  Meld,
  MeldState,
  MeldType,
  SeatInfo,
  Tile,
  WinType,
} from "./types";
import { dealSeat, shuffledWall, wallFromCodes, wallProblems } from "./wall";

export interface NewGame {
  state: GameState;
  events: GameEvent[];
}

const MAX_SEED = 4294967295;

// ---------------------------------------------------------------- public

/**
 * Starts a game and plays it forward to the first decision a non-AI seat has
 * to make (or to the end, when all four seats are AI).
 *
 * Throws on a config or catalog that cannot be used. That is a mistake by the
 * host, not something that happens in play.
 */
export function createGame(config: GameConfig, catalog: Catalog): NewGame {
  const problems = catalogProblems(catalog);
  if (problems.length > 0) throw new Error("Invalid catalog: " + problems.join("; "));

  const rules = findRules(catalog, config.rules);
  if (rules === null) throw new Error("Unknown rules id: " + String(config.rules));
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > MAX_SEED) {
    throw new Error("seed must be an integer from 0 to 4294967295");
  }
  if (!Array.isArray(config.seats) || config.seats.length !== 4) {
    throw new Error("seats must list exactly four seats");
  }

  const seats: SeatInfo[] = [];
  const profiles: (AiProfile | null)[] = [];
  for (let seat = 0; seat < 4; seat++) {
    if (config.seats[seat] === null || typeof config.seats[seat] !== "object") {
      throw new Error("seat " + seat + ": a seat must be an object with a controller");
    }
    const controller = config.seats[seat].controller;
    if (controller !== "human" && controller !== "ai" && controller !== "scripted") {
      throw new Error("seat " + seat + ": unknown controller " + String(controller));
    }
    const given = config.seats[seat].profile;
    const profileId = given === undefined || given === null ? null : given;
    let profile: AiProfile | null = null;
    if (controller === "ai") {
      profile = profileId === null ? null : findProfile(catalog, profileId);
      if (profile === null) throw new Error("seat " + seat + ": unknown AI profile " + String(profileId));
      profile = { ...profile };
    }
    seats.push({ seat: seat, controller: controller, profile: controller === "ai" ? profileId : null });
    profiles.push(profile);
  }

  const firstDealer = config.firstDealer === undefined || config.firstDealer === null ? 0 : config.firstDealer;
  if (!Number.isInteger(firstDealer) || firstDealer < 0 || firstDealer > 3) {
    throw new Error("firstDealer must be a seat from 0 to 3");
  }
  const maxHands = config.maxHands === undefined || config.maxHands === null ? null : config.maxHands;
  if (maxHands !== null && (!Number.isInteger(maxHands) || maxHands < 1)) {
    throw new Error("maxHands must be a positive integer or null");
  }
  let presetWall: number[] | null = null;
  if (config.wall !== undefined && config.wall !== null) {
    const wallIssues = wallProblems(config.wall);
    if (wallIssues.length > 0) throw new Error("Invalid wall: " + wallIssues.join("; "));
    presetWall = wallFromCodes(config.wall);
  }

  const state: GameState = {
    rules: {
      id: rules.id,
      deadWall: rules.deadWall,
      rounds: rules.rounds,
      minTai: rules.minTai,
      taiCap: rules.taiCap,
      tai: rules.tai.map((entry) => ({ rule: entry.rule, tai: entry.tai })),
      payments: {
        pointsByTai: rules.payments.pointsByTai.slice(),
        discardShooterMultiplier: rules.payments.discardShooterMultiplier,
        selfDrawMultiplier: rules.payments.selfDrawMultiplier,
      },
    },
    weights: copyWeights(catalog.ai.weights),
    profiles: profiles,
    seats: seats,
    seed: config.seed,
    maxHands: maxHands,
    presetWall: presetWall,
    seq: 0,
    hand: 0,
    handsPlayed: 0,
    dealer: firstDealer,
    dealerStreak: 0,
    dealPasses: 0,
    scores: [0, 0, 0, 0],
    step: "startHand",
    pending: [null, null, null, null],
    h: emptyHand(),
  };

  const events: GameEvent[] = [];
  events.push({
    seq: nextSeq(state),
    type: "gameStarted",
    rules: state.rules.id,
    seed: state.seed,
    seats: seats.map((info) => ({ seat: info.seat, controller: info.controller, profile: info.profile })),
  });
  run(state, events);
  return { state: state, events: events };
}

/**
 * Applies one intent and plays forward to the next decision. The intent must
 * be one of the options core offered that seat; anything else produces a
 * single `intentRejected` event and leaves the state as it was.
 */
export function submit(state: GameState, intent: Intent): GameEvent[] {
  if (intent === null || typeof intent !== "object") throw new Error("submit: intent must be an object");
  const out: GameEvent[] = [];
  const seat = Number.isInteger(intent.seat) && intent.seat >= 0 && intent.seat <= 3 ? intent.seat : -1;

  if (state.step === "gameOver") {
    reject(state, out, seat, intent, "gameOver");
    return out;
  }
  const options = seat >= 0 ? state.pending[seat] : null;
  if (options === null) {
    reject(state, out, seat, intent, "notYourTurn");
    return out;
  }
  const index = findOption(options, intent);
  if (index < 0) {
    reject(state, out, seat, intent, "notOffered");
    return out;
  }

  const chosen = options[index];
  state.pending[seat] = null;
  if (state.step === "awaitTurn") {
    applyTurnIntent(state, out, chosen);
  } else if (state.step === "awaitClaims") {
    state.h.claimAnswers[seat] = chosen;
    if (!anyPending(state)) state.step = "resolveClaims";
  } else if (state.step === "awaitNextHand") {
    state.step = "nextHand";
  } else {
    throw new Error("submit: options were open in step " + state.step);
  }
  run(state, out);
  return out;
}

/** The options open for a seat right now (a copy), or null when it is not being asked. */
export function pendingOptions(state: GameState, seat: number): Intent[] | null {
  const options = state.pending[seat];
  if (options === null || options === undefined) return null;
  return options.map(copyIntent);
}

/** Seats core is waiting on, in seat order. */
export function pendingSeats(state: GameState): number[] {
  const seats: number[] = [];
  for (let seat = 0; seat < 4; seat++) {
    if (state.pending[seat] !== null) seats.push(seat);
  }
  return seats;
}

export function isGameOver(state: GameState): boolean {
  return state.step === "gameOver";
}

/**
 * What an AI with the given profile would answer to the request open for a
 * seat, or null when nothing is open. It sees only that seat's view. Used for
 * hints, autoplay and the debug step function; the answer still has to be
 * sent back through submit().
 */
export function suggestIntent(state: GameState, seat: number, profile: AiProfile): Intent | null {
  const options = state.pending[seat];
  if (options === null || options === undefined) return null;
  if (state.step === "awaitNextHand") return copyIntent(options[0]);
  const view = buildAiView(state, seat);
  const choice =
    state.step === "awaitTurn"
      ? chooseTurnIntent(view, options, state.h.afterDraw, profile, state.weights, state.rules)
      : chooseClaimIntent(view, state.h.kinds[state.h.claimTileId], options, profile, state.weights, state.rules);
  const index = findOption(options, choice);
  if (index < 0) throw new Error("suggestIntent: the AI chose an intent that was not offered");
  return copyIntent(options[index]);
}

// ---------------------------------------------------------------- the loop

function run(state: GameState, out: GameEvent[]): void {
  for (;;) {
    switch (state.step) {
      case "startHand":
        stepStartHand(state, out);
        break;
      case "draw":
        stepDraw(state, out);
        break;
      case "turn":
        stepTurn(state, out);
        break;
      case "openClaims":
        stepOpenClaims(state, out);
        break;
      case "resolveClaims":
        stepResolveClaims(state, out);
        break;
      case "nextHand":
        stepNextHand(state, out);
        break;
      case "awaitTurn":
      case "awaitClaims":
      case "awaitNextHand":
      case "gameOver":
        return;
    }
  }
}

function stepStartHand(state: GameState, out: GameEvent[]): void {
  const h = emptyHand();
  h.kinds = state.hand === 0 && state.presetWall !== null ? state.presetWall.slice() : shuffledWall(state.seed, state.hand);
  state.h = h;

  out.push({
    seq: nextSeq(state),
    type: "handStarted",
    hand: state.hand,
    roundWind: WIND_CODES[roundWindOf(state)],
    dealer: state.dealer,
    dealerStreak: state.dealerStreak,
    wallSize: WALL_SIZE,
    deadWall: state.rules.deadWall,
  });

  // The deal. Tile ids are wall positions, so each seat's tiles are already in
  // ascending id order here, which is the order `dealt` lists them in.
  const dealtCount = 4 * HAND_SIZE;
  for (let i = 0; i < dealtCount; i++) h.hands[dealSeat(i, state.dealer)].push(i);
  h.front = dealtCount;
  h.back = WALL_SIZE - 1;
  out.push({
    seq: nextSeq(state),
    type: "dealt",
    hands: h.hands.map((ids) => tilesOf(state, ids)),
  });
  for (let seat = 0; seat < 4; seat++) sortTiles(h.kinds, h.hands[seat]);

  // Bonus tiles in the dealt hands are replaced, dealer first, each seat's
  // in id order. A replacement that is itself a bonus tile is set aside at
  // once and replaced again, exactly as on a turn draw.
  for (let n = 0; n < 4; n++) {
    const seat = (state.dealer + n) % 4;
    const dealtBonus: number[] = [];
    for (let i = 0; i < h.hands[seat].length; i++) {
      if (isBonus(h.kinds[h.hands[seat][i]])) dealtBonus.push(h.hands[seat][i]);
    }
    dealtBonus.sort((a, b) => a - b);
    for (let i = 0; i < dealtBonus.length; i++) {
      removeTile(h.hands[seat], dealtBonus[i]);
      h.bonus[seat].push(dealtBonus[i]);
      out.push({ seq: nextSeq(state), type: "flower", seat: seat, tile: tileOf(state, dealtBonus[i]) });
      for (;;) {
        if (wallLeft(state) <= 0) {
          drawnHand(state, out);
          return;
        }
        const id = h.back;
        h.back--;
        out.push({
          seq: nextSeq(state),
          type: "drew",
          seat: seat,
          tile: tileOf(state, id),
          from: "back",
          reason: "flower",
          wallLeft: wallLeft(state),
        });
        if (!isBonus(h.kinds[id])) {
          insertTile(h.kinds, h.hands[seat], id);
          break;
        }
        h.bonus[seat].push(id);
        out.push({ seq: nextSeq(state), type: "flower", seat: seat, tile: tileOf(state, id) });
      }
    }
  }

  h.turn = state.dealer;
  h.drawFrom = "front";
  h.drawReason = "turn";
  state.step = "draw";
}

/**
 * The seat on turn draws. A bonus tile is set aside and replaced from the
 * back, as many times as it takes. If there is nothing left to draw, the hand
 * is drawn.
 */
function stepDraw(state: GameState, out: GameEvent[]): void {
  const h = state.h;
  const seat = h.turn;
  let from = h.drawFrom;
  let reason = h.drawReason;
  for (;;) {
    if (wallLeft(state) <= 0) {
      drawnHand(state, out);
      return;
    }
    let id: number;
    if (from === "front") {
      id = h.front;
      h.front++;
    } else {
      id = h.back;
      h.back--;
    }
    out.push({
      seq: nextSeq(state),
      type: "drew",
      seat: seat,
      tile: tileOf(state, id),
      from: from,
      reason: reason,
      wallLeft: wallLeft(state),
    });
    if (isBonus(h.kinds[id])) {
      h.bonus[seat].push(id);
      out.push({ seq: nextSeq(state), type: "flower", seat: seat, tile: tileOf(state, id) });
      from = "back";
      reason = "flower";
      continue;
    }
    insertTile(h.kinds, h.hands[seat], id);
    h.lastDrawId = id;
    h.lastDrawFrom = from;
    h.afterDraw = true;
    state.step = "turn";
    return;
  }
}

function stepTurn(state: GameState, out: GameEvent[]): void {
  const seat = state.h.turn;
  const options = turnOptions(state, seat);
  const profile = state.profiles[seat];
  if (profile !== null) {
    const choice = chooseTurnIntent(buildAiView(state, seat), options, state.h.afterDraw, profile, state.weights, state.rules);
    const index = findOption(options, choice);
    if (index < 0) throw new Error("AI seat " + seat + " chose a turn intent that was not offered");
    applyTurnIntent(state, out, options[index]);
    return;
  }
  state.pending[seat] = options;
  out.push({
    seq: nextSeq(state),
    type: "intentRequested",
    seat: seat,
    context: "turn",
    tile: null,
    options: options.map(copyIntent),
  });
  state.step = "awaitTurn";
}

function applyTurnIntent(state: GameState, out: GameEvent[], intent: Intent): void {
  const h = state.h;
  const seat = h.turn;
  if (intent.type === "discard") {
    removeTile(h.hands[seat], intent.tileId);
    h.discards[seat].push(intent.tileId);
    h.history.push({ seat: seat, tileId: intent.tileId, claimedBy: null });
    h.afterDraw = false;
    h.lastDrawId = -1;
    h.claimTileId = intent.tileId;
    h.claimFrom = seat;
    out.push({
      seq: nextSeq(state),
      type: "discarded",
      seat: seat,
      tile: tileOf(state, intent.tileId),
      wallLeft: wallLeft(state),
    });
    state.step = "openClaims";
    return;
  }
  if (intent.type === "kong") {
    const kind = kindFromCode(intent.kind);
    let meld: MeldState;
    if (intent.kongType === "concealed") {
      const ids = takeOfKind(h, seat, kind, 4);
      meld = { type: "kong", tiles: ids, concealed: true, from: null };
      h.melds[seat].push(meld);
    } else {
      meld = h.melds[seat][pongIndex(h, seat, kind)];
      const ids = takeOfKind(h, seat, kind, 1);
      meld.type = "kong";
      meld.tiles.push(ids[0]);
      sortTiles(h.kinds, meld.tiles);
    }
    out.push({
      seq: nextSeq(state),
      type: "kongDeclared",
      seat: seat,
      kongType: intent.kongType === "concealed" ? "concealed" : "added",
      meld: meldOf(state, meld),
    });
    h.drawFrom = "back";
    h.drawReason = "kong";
    state.step = "draw";
    return;
  }
  if (intent.type === "win") {
    finishWin(state, out, seat, ownDrawWinType(state), null, h.lastDrawId);
    return;
  }
  throw new Error("applyTurnIntent: unexpected intent type " + intent.type);
}

/**
 * Opens the claim window on the discard. AI seats answer at once. Every
 * other seat that has a real option is asked, and core waits for all of them
 * before resolving, so the order of answers never matters.
 */
function stepOpenClaims(state: GameState, out: GameEvent[]): void {
  const h = state.h;
  h.claimAnswers = [null, null, null, null];
  let waiting = false;
  for (let n = 1; n <= 3; n++) {
    const seat = (h.claimFrom + n) % 4;
    const options = claimOptions(state, seat);
    if (options.length === 0) {
      h.claimAnswers[seat] = { type: "pass", seat: seat };
      continue;
    }
    const profile = state.profiles[seat];
    if (profile !== null) {
      const choice = chooseClaimIntent(buildAiView(state, seat), h.kinds[h.claimTileId], options, profile, state.weights, state.rules);
      const index = findOption(options, choice);
      if (index < 0) throw new Error("AI seat " + seat + " chose a claim intent that was not offered");
      h.claimAnswers[seat] = options[index];
      continue;
    }
    state.pending[seat] = options;
    out.push({
      seq: nextSeq(state),
      type: "intentRequested",
      seat: seat,
      context: "claim",
      tile: tileOf(state, h.claimTileId),
      options: options.map(copyIntent),
    });
    waiting = true;
  }
  state.step = waiting ? "awaitClaims" : "resolveClaims";
}

/**
 * Claim priority: a win beats a pong or kong, which beats a chow. Between two
 * wins, the seat nearest the discarder in turn order takes it.
 */
function stepResolveClaims(state: GameState, out: GameEvent[]): void {
  const h = state.h;
  const from = h.claimFrom;
  const tileId = h.claimTileId;

  const winner = firstAnswer(h, from, "win", "win");
  if (winner >= 0) {
    takeDiscard(h, winner);
    finishWin(state, out, winner, "discard", from, tileId);
    return;
  }

  const ponger = firstAnswer(h, from, "pong", "kong");
  const claimer = ponger >= 0 ? ponger : firstAnswer(h, from, "chow", "chow");
  if (claimer < 0) {
    h.claimTileId = -1;
    h.turn = (from + 1) % 4;
    h.drawFrom = "front";
    h.drawReason = "turn";
    state.step = "draw";
    return;
  }

  const answer = h.claimAnswers[claimer] as Intent;
  const kind = h.kinds[tileId];
  let tiles: number[];
  let claim: MeldType;
  if (answer.type === "chow") {
    claim = "chow";
    tiles = [answer.tileIds[0], answer.tileIds[1]];
    removeTile(h.hands[claimer], tiles[0]);
    removeTile(h.hands[claimer], tiles[1]);
  } else if (answer.type === "kong") {
    claim = "kong";
    tiles = takeOfKind(h, claimer, kind, 3);
  } else {
    claim = "pong";
    tiles = takeOfKind(h, claimer, kind, 2);
  }
  takeDiscard(h, claimer);
  tiles.push(tileId);
  sortTiles(h.kinds, tiles);
  const meld: MeldState = { type: claim, tiles: tiles, concealed: false, from: from };
  h.melds[claimer].push(meld);
  out.push({
    seq: nextSeq(state),
    type: "claimed",
    seat: claimer,
    from: from,
    claim: claim,
    tile: tileOf(state, tileId),
    meld: meldOf(state, meld),
  });

  h.claimTileId = -1;
  h.turn = claimer;
  h.lastDrawId = -1;
  h.afterDraw = false;
  if (claim === "kong") {
    h.drawFrom = "back";
    h.drawReason = "kong";
    state.step = "draw";
  } else {
    state.step = "turn";
  }
}

function stepNextHand(state: GameState, out: GameEvent[]): void {
  const roundOver = state.dealPasses >= 4 * state.rules.rounds;
  const capped = state.maxHands !== null && state.handsPlayed >= state.maxHands;
  if (roundOver || capped) {
    out.push({
      seq: nextSeq(state),
      type: "gameEnded",
      handsPlayed: state.handsPlayed,
      scores: state.scores.slice(),
    });
    state.step = "gameOver";
    return;
  }
  state.hand++;
  state.step = "startHand";
}

// ---------------------------------------------------------------- hand end

function finishWin(
  state: GameState,
  out: GameEvent[],
  seat: number,
  winType: WinType,
  shooter: number | null,
  tileId: number,
): void {
  const h = state.h;
  if (winType === "discard") insertTile(h.kinds, h.hands[seat], tileId);
  const check = winFor(state, seat, -1, winType);
  if (check === null) throw new Error("finishWin: seat " + seat + " does not hold a winning hand");

  // Give the decomposition real tiles. The hand is sorted by kind then id, so
  // each kind's tiles are handed out lowest id first: sets in order, then the pair.
  const pool = h.hands[seat].slice();
  const sets: Meld[] = [];
  for (let i = 0; i < h.melds[seat].length; i++) sets.push(meldOf(state, h.melds[seat][i]));
  for (let i = 0; i < check.decomposition.sets.length; i++) {
    const shape = check.decomposition.sets[i];
    const ids: number[] = [];
    for (let n = 0; n < 3; n++) {
      ids.push(takeFromPool(h.kinds, pool, shape.type === "pong" ? shape.kind : shape.kind + n));
    }
    sets.push({ type: shape.type, tiles: tilesOf(state, ids), concealed: true, from: null });
  }
  const pairIds = [
    takeFromPool(h.kinds, pool, check.decomposition.pair),
    takeFromPool(h.kinds, pool, check.decomposition.pair),
  ];

  out.push({
    seq: nextSeq(state),
    type: "won",
    seat: seat,
    winType: winType,
    from: shooter,
    tile: tileOf(state, tileId),
    concealed: tilesOf(state, h.hands[seat]),
    melds: h.melds[seat].map((meld) => meldOf(state, meld)),
    bonus: tilesOf(state, h.bonus[seat]),
    sets: sets,
    pair: tilesOf(state, pairIds),
    special: null,
  });

  const payments = paymentsFor(seat, winType, shooter, check.score.tai, state.rules);
  for (let i = 0; i < payments.length; i++) {
    state.scores[payments[i].from] -= payments[i].amount;
    state.scores[payments[i].to] += payments[i].amount;
  }
  out.push({
    seq: nextSeq(state),
    type: "scored",
    seat: seat,
    tai: check.score.tai,
    taiUncapped: check.score.taiUncapped,
    items: check.score.items,
    payments: payments,
    scores: state.scores.slice(),
  });
  endHand(state, out, "win", seat);
}

function drawnHand(state: GameState, out: GameEvent[]): void {
  out.push({ seq: nextSeq(state), type: "handDrawn", reason: "wallExhausted", wallLeft: 0 });
  endHand(state, out, "draw", -1);
}

/** East keeps the deal on an East win or a draw. Otherwise it passes on. */
function endHand(state: GameState, out: GameEvent[], result: HandResult, winner: number): void {
  const h = state.h;
  const dealerStays = result === "draw" || winner === state.dealer;
  const nextDealer = dealerStays ? state.dealer : (state.dealer + 1) % 4;
  out.push({
    seq: nextSeq(state),
    type: "handEnded",
    result: result,
    hands: h.hands.map((ids) => tilesOf(state, ids)),
    melds: h.melds.map((melds) => melds.map((meld) => meldOf(state, meld))),
    dealerStays: dealerStays,
    nextDealer: nextDealer,
  });

  state.handsPlayed++;
  if (dealerStays) {
    state.dealerStreak++;
  } else {
    state.dealer = nextDealer;
    state.dealerStreak = 0;
    state.dealPasses++;
  }
  h.claimTileId = -1;
  h.afterDraw = false;

  // The lowest-numbered seat that core does not play is asked to continue.
  for (let seat = 0; seat < 4; seat++) {
    if (state.profiles[seat] === null) {
      const options: Intent[] = [{ type: "nextHand", seat: seat }];
      state.pending[seat] = options;
      out.push({
        seq: nextSeq(state),
        type: "intentRequested",
        seat: seat,
        context: "handEnd",
        tile: null,
        options: options.map(copyIntent),
      });
      state.step = "awaitNextHand";
      return;
    }
  }
  state.step = "nextHand";
}

// ---------------------------------------------------------------- helpers

function emptyHand(): HandState {
  return {
    kinds: [],
    front: 0,
    back: -1,
    hands: [[], [], [], []],
    melds: [[], [], [], []],
    bonus: [[], [], [], []],
    discards: [[], [], [], []],
    history: [],
    turn: 0,
    drawFrom: "front",
    drawReason: "turn",
    afterDraw: false,
    lastDrawId: -1,
    lastDrawFrom: "front",
    claimTileId: -1,
    claimFrom: -1,
    claimAnswers: [null, null, null, null],
  };
}

function nextSeq(state: GameState): number {
  const seq = state.seq;
  state.seq++;
  return seq;
}

function reject(state: GameState, out: GameEvent[], seat: number, intent: Intent, reason: string): void {
  out.push({ seq: nextSeq(state), type: "intentRejected", seat: seat, intent: intent, reason: reason });
}

function anyPending(state: GameState): boolean {
  for (let seat = 0; seat < 4; seat++) {
    if (state.pending[seat] !== null) return true;
  }
  return false;
}

/** The first seat after the discarder, in turn order, whose answer is one of two types. */
function firstAnswer(h: HandState, from: number, typeA: string, typeB: string): number {
  for (let n = 1; n <= 3; n++) {
    const seat = (from + n) % 4;
    const answer = h.claimAnswers[seat];
    if (answer !== null && (answer.type === typeA || answer.type === typeB)) return seat;
  }
  return -1;
}

/** The open discard leaves the discarder's pool and is marked as taken. */
function takeDiscard(h: HandState, takenBy: number): void {
  h.discards[h.claimFrom].pop();
  h.history[h.history.length - 1].claimedBy = takenBy;
}

function tileOf(state: GameState, id: number): Tile {
  return { id: id, kind: kindCode(state.h.kinds[id]) };
}

function tilesOf(state: GameState, ids: number[]): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 0; i < ids.length; i++) tiles.push(tileOf(state, ids[i]));
  return tiles;
}

function meldOf(state: GameState, meld: MeldState): Meld {
  return { type: meld.type, tiles: tilesOf(state, meld.tiles), concealed: meld.concealed, from: meld.from };
}

function copyIntent(intent: Intent): Intent {
  if (intent.type === "chow") return { type: "chow", seat: intent.seat, tileIds: intent.tileIds.slice() };
  return { ...intent };
}

/** Orders tile ids by kind, then id. A total order, so any sort gives the same result. */
function sortTiles(kinds: number[], ids: number[]): void {
  ids.sort((a, b) => (kinds[a] !== kinds[b] ? kinds[a] - kinds[b] : a - b));
}

function insertTile(kinds: number[], ids: number[], id: number): void {
  let at = ids.length;
  for (let i = 0; i < ids.length; i++) {
    const other = ids[i];
    if (kinds[other] > kinds[id] || (kinds[other] === kinds[id] && other > id)) {
      at = i;
      break;
    }
  }
  ids.splice(at, 0, id);
}

function removeTile(ids: number[], id: number): void {
  const at = ids.indexOf(id);
  if (at < 0) throw new Error("removeTile: tile " + id + " is not in the hand");
  ids.splice(at, 1);
}

/** Removes and returns the `count` lowest-id tiles of a kind from a seat's hand. */
function takeOfKind(h: HandState, seat: number, kind: number, count: number): number[] {
  const taken: number[] = [];
  const hand = h.hands[seat];
  for (let i = 0; i < hand.length && taken.length < count; i++) {
    if (h.kinds[hand[i]] === kind) taken.push(hand[i]);
  }
  if (taken.length !== count) throw new Error("takeOfKind: seat " + seat + " does not hold " + count + " of " + kindCode(kind));
  for (let i = 0; i < taken.length; i++) removeTile(hand, taken[i]);
  return taken;
}

function takeFromPool(kinds: number[], pool: number[], kind: number): number {
  for (let i = 0; i < pool.length; i++) {
    if (kinds[pool[i]] === kind) {
      const id = pool[i];
      pool.splice(i, 1);
      return id;
    }
  }
  throw new Error("takeFromPool: no " + kindCode(kind) + " left");
}

function pongIndex(h: HandState, seat: number, kind: number): number {
  for (let i = 0; i < h.melds[seat].length; i++) {
    if (h.melds[seat][i].type === "pong" && h.kinds[h.melds[seat][i].tiles[0]] === kind) return i;
  }
  throw new Error("pongIndex: seat " + seat + " has no pong of " + kindCode(kind));
}
