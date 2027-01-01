// Every type that crosses the core boundary, plus core's own state.
//
// Events, intents and config are plain JSON data: strings, integers, booleans,
// arrays and nulls. The schema is docs/events.md; src/core/schema.ts lists the
// fields and a test keeps the three in step.

// ---------------------------------------------------------------- shared

/** A tile as it appears in events. `kind` is null when the viewer may not see the face. */
export interface Tile {
  id: number;
  kind: string | null;
}

export type MeldType = "chow" | "pong" | "kong";

/** A meld as it appears in events. */
export interface Meld {
  type: MeldType;
  tiles: Tile[];
  concealed: boolean;
  from: number | null;
}

export type Controller = "human" | "ai" | "scripted";
export type DrawFrom = "front" | "back";
export type DrawReason = "turn" | "flower" | "kong";
export type RequestContext = "turn" | "claim" | "handEnd";
export type WinType = "selfDraw" | "discard" | "replacement";
export type KongType = "exposed" | "concealed" | "added";
export type HandResult = "win" | "draw";

// ---------------------------------------------------------------- intents

export interface DiscardIntent {
  type: "discard";
  seat: number;
  tileId: number;
}

export interface ChowIntent {
  type: "chow";
  seat: number;
  /** The two tiles from the hand, low to high. */
  tileIds: number[];
}

export interface PongIntent {
  type: "pong";
  seat: number;
}

export interface KongIntent {
  type: "kong";
  seat: number;
  kongType: KongType;
  /** Kind code of the four tiles. */
  kind: string;
}

export interface WinIntent {
  type: "win";
  seat: number;
}

export interface PassIntent {
  type: "pass";
  seat: number;
}

export interface NextHandIntent {
  type: "nextHand";
  seat: number;
}

export type Intent =
  | DiscardIntent
  | ChowIntent
  | PongIntent
  | KongIntent
  | WinIntent
  | PassIntent
  | NextHandIntent;

// ---------------------------------------------------------------- events

export interface SeatInfo {
  seat: number;
  controller: Controller;
  profile: string | null;
}

export interface GameStartedEvent {
  seq: number;
  type: "gameStarted";
  rules: string;
  seed: number;
  seats: SeatInfo[];
}

export interface HandStartedEvent {
  seq: number;
  type: "handStarted";
  hand: number;
  roundWind: string;
  dealer: number;
  dealerStreak: number;
  wallSize: number;
  deadWall: number;
}

export interface DealtEvent {
  seq: number;
  type: "dealt";
  hands: Tile[][];
}

export interface FlowerEvent {
  seq: number;
  type: "flower";
  seat: number;
  tile: Tile;
}

export interface DrewEvent {
  seq: number;
  type: "drew";
  seat: number;
  tile: Tile;
  from: DrawFrom;
  reason: DrawReason;
  wallLeft: number;
}

export interface IntentRequestedEvent {
  seq: number;
  type: "intentRequested";
  seat: number;
  context: RequestContext;
  tile: Tile | null;
  options: Intent[];
}

export interface DiscardedEvent {
  seq: number;
  type: "discarded";
  seat: number;
  tile: Tile;
  wallLeft: number;
}

export interface ClaimedEvent {
  seq: number;
  type: "claimed";
  seat: number;
  from: number;
  claim: MeldType;
  tile: Tile;
  meld: Meld;
}

export interface KongDeclaredEvent {
  seq: number;
  type: "kongDeclared";
  seat: number;
  kongType: "concealed" | "added";
  meld: Meld;
}

export interface WonEvent {
  seq: number;
  type: "won";
  seat: number;
  winType: WinType;
  from: number | null;
  tile: Tile;
  concealed: Tile[];
  melds: Meld[];
  bonus: Tile[];
  sets: Meld[];
  pair: Tile[];
  special: string | null;
}

export interface TaiItem {
  rule: string;
  count: number;
  tai: number;
}

export interface Payment {
  from: number;
  to: number;
  amount: number;
}

export interface ScoredEvent {
  seq: number;
  type: "scored";
  seat: number;
  tai: number;
  taiUncapped: number;
  items: TaiItem[];
  payments: Payment[];
  scores: number[];
}

export interface HandDrawnEvent {
  seq: number;
  type: "handDrawn";
  reason: "wallExhausted";
  wallLeft: number;
}

export interface HandEndedEvent {
  seq: number;
  type: "handEnded";
  result: HandResult;
  hands: Tile[][];
  melds: Meld[][];
  dealerStays: boolean;
  nextDealer: number;
}

export interface GameEndedEvent {
  seq: number;
  type: "gameEnded";
  handsPlayed: number;
  scores: number[];
}

export interface IntentRejectedEvent {
  seq: number;
  type: "intentRejected";
  seat: number;
  intent: Intent;
  reason: string;
}

export type GameEvent =
  | GameStartedEvent
  | HandStartedEvent
  | DealtEvent
  | FlowerEvent
  | DrewEvent
  | IntentRequestedEvent
  | DiscardedEvent
  | ClaimedEvent
  | KongDeclaredEvent
  | WonEvent
  | ScoredEvent
  | HandDrawnEvent
  | HandEndedEvent
  | GameEndedEvent
  | IntentRejectedEvent;

// ---------------------------------------------------------------- config

export interface TaiRuleEntry {
  /** One of the rule ids in tai.ts (TAI_RULE_IDS). */
  rule: string;
  tai: number;
}

export interface PaymentsConfig {
  /** Points for a hand of N tai, indexed by N. Length is taiCap + 1. */
  pointsByTai: number[];
  /** A discard win: the shooter alone pays points times this. */
  discardShooterMultiplier: number;
  /** A self-drawn or replacement win: each other seat pays points times this. */
  selfDrawMultiplier: number;
}

export interface RulesConfig {
  id: string;
  /** Tiles at the back of the wall that are never drawn. */
  deadWall: number;
  /** Rounds in a game. One round is four passes of the deal. */
  rounds: number;
  minTai: number;
  taiCap: number;
  tai: TaiRuleEntry[];
  payments: PaymentsConfig;
}

/** The three knobs, each 0 to 100. */
export interface AiProfile {
  id: string;
  name: string;
  defence: number;
  speedOverValue: number;
  claimAppetite: number;
}

/** Shared tuning numbers for the AI. Described in config/ai.json. */
export interface AiWeights {
  shantenCost: number;
  hopePenalty: number;
  hopelessPenalty: number;
  valuePerTai: number;
  flushMinTiles: number;
  ukeirePerTile: number;
  ukeireCap: number;
  dangerScale: number;
  dangerByShanten: number[];
  threatStrong: number;
  strongThreatPercent: number;
  threatByMelds: number[];
  threatPerDiscard: number;
  threatDiscardCap: number;
  threatNoTaiPercent: number;
  riskSuitByRank: number[];
  riskHonourByUnseen: number[];
  riskValueHonourBonus: number;
  riskPerVisibleCopy: number;
  riskFlushSuitPercent: number;
  riskOffFlushPercent: number;
  riskByPassAge: number[];
  riskOwnDiscardPercent: number;
  claimMinGain: number;
  claimThreshold: number;
  kongThreshold: number;
  urgencyLate: number;
  urgencyTenpai: number;
  urgencySecuresTai: number;
}

export interface AiConfig {
  weights: AiWeights;
  profiles: AiProfile[];
}

/** Everything core needs that lives in config/. Passed in, never loaded by core. */
export interface Catalog {
  rules: RulesConfig[];
  ai: AiConfig;
}

export interface SeatConfig {
  controller: Controller;
  /** AI profile id. Required for "ai" seats, ignored otherwise. */
  profile?: string | null;
}

export interface GameConfig {
  /** Rules id, looked up in the catalog. */
  rules: string;
  /** Unsigned 32-bit integer. */
  seed: number;
  seats: SeatConfig[];
  /** Seat that deals the first hand. Default 0. */
  firstDealer?: number | null;
  /** Stop the game after this many hands. Default null: play the full game. */
  maxHands?: number | null;
  /**
   * Explicit wall for hand 0: 148 kind codes in wall order. Replaces the
   * shuffle for that hand only. Default null.
   */
  wall?: string[] | null;
}

// ---------------------------------------------------------------- state
//
// Core's own state. Plain data, mutated only by engine.ts. Clients hold a
// reference only so they can hand it back to submit(); they never read rules
// out of it and never write to it.

export interface MeldState {
  type: MeldType;
  /** Tile ids. A chow is low to high. */
  tiles: number[];
  concealed: boolean;
  from: number | null;
}

export interface DiscardRecord {
  seat: number;
  tileId: number;
  /** Seat that took it for a meld or a win, or null. */
  claimedBy: number | null;
}

export type Step =
  | "startHand"
  | "draw"
  | "turn"
  | "awaitTurn"
  | "openClaims"
  | "awaitClaims"
  | "resolveClaims"
  | "awaitNextHand"
  | "nextHand"
  | "gameOver";

export interface HandState {
  /** Kind index of every tile, by tile id (wall position at the start of the hand). */
  kinds: number[];
  /** Next index to draw from the front. */
  front: number;
  /** Next index to draw from the back. */
  back: number;
  /** Concealed tiles per seat, sorted by kind then id. */
  hands: number[][];
  melds: MeldState[][];
  /** Bonus tiles set aside per seat, in the order revealed. */
  bonus: number[][];
  /** Discard pool per seat. A claimed discard is removed. */
  discards: number[][];
  /** Every discard of the hand in order, claimed or not. */
  history: DiscardRecord[];
  /** Whose turn it is, or who is about to draw. */
  turn: number;
  /** Pending draw, consumed by the "draw" step. */
  drawFrom: DrawFrom;
  drawReason: DrawReason;
  /** True when the seat on turn has just drawn: win and kong may be offered. */
  afterDraw: boolean;
  /** The tile just drawn by the seat on turn, and where from. -1 when none. */
  lastDrawId: number;
  lastDrawFrom: DrawFrom;
  /** The discard being claimed. -1 when none. */
  claimTileId: number;
  claimFrom: number;
  /** Claim answers per seat while a claim window is open. null is "not answered yet". */
  claimAnswers: (Intent | null)[];
}

export interface GameState {
  rules: RulesConfig;
  weights: AiWeights;
  /** AI profile per seat, null for non-AI seats. */
  profiles: (AiProfile | null)[];
  seats: SeatInfo[];
  seed: number;
  maxHands: number | null;
  /** Explicit wall for hand 0 as kind indices, or null. */
  presetWall: number[] | null;

  /** Next event sequence number. */
  seq: number;
  /** Current hand number, from 0. */
  hand: number;
  handsPlayed: number;
  dealer: number;
  dealerStreak: number;
  /** Times the deal has passed to the next seat. */
  dealPasses: number;
  scores: number[];

  step: Step;
  /** Options open per seat, null when nothing is being asked of that seat. */
  pending: (Intent[] | null)[];
  h: HandState;
}
