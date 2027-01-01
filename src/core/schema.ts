// The field list of every event and intent, as data. docs/events.md is the
// human-readable schema; a test reads its tables and compares them with these
// lists, and checks that every event the engine emits has exactly these
// fields. Change one, change the other.

export interface SchemaEntry {
  type: string;
  /** Field names, not counting `seq` and `type` (events) or `type` (intents). */
  fields: string[];
}

export const EVENT_FIELDS: SchemaEntry[] = [
  { type: "gameStarted", fields: ["rules", "seed", "seats"] },
  { type: "handStarted", fields: ["hand", "roundWind", "dealer", "dealerStreak", "wallSize", "deadWall"] },
  { type: "dealt", fields: ["hands"] },
  { type: "flower", fields: ["seat", "tile"] },
  { type: "drew", fields: ["seat", "tile", "from", "reason", "wallLeft"] },
  { type: "intentRequested", fields: ["seat", "context", "tile", "options"] },
  { type: "discarded", fields: ["seat", "tile", "wallLeft"] },
  { type: "claimed", fields: ["seat", "from", "claim", "tile", "meld"] },
  { type: "kongDeclared", fields: ["seat", "kongType", "meld"] },
  {
    type: "won",
    fields: ["seat", "winType", "from", "tile", "concealed", "melds", "bonus", "sets", "pair", "special"],
  },
  { type: "scored", fields: ["seat", "tai", "taiUncapped", "items", "payments", "scores"] },
  { type: "handDrawn", fields: ["reason", "wallLeft"] },
  { type: "handEnded", fields: ["result", "hands", "melds", "dealerStays", "nextDealer"] },
  { type: "gameEnded", fields: ["handsPlayed", "scores"] },
  { type: "intentRejected", fields: ["seat", "intent", "reason"] },
];

export const INTENT_FIELDS: SchemaEntry[] = [
  { type: "discard", fields: ["seat", "tileId"] },
  { type: "chow", fields: ["seat", "tileIds"] },
  { type: "pong", fields: ["seat"] },
  { type: "kong", fields: ["seat", "kongType", "kind"] },
  { type: "win", fields: ["seat"] },
  { type: "pass", fields: ["seat"] },
  { type: "nextHand", fields: ["seat"] },
];

/** Every `reason` an `intentRejected` event can carry. */
export const REJECT_REASONS: string[] = ["gameOver", "notYourTurn", "notOffered"];
