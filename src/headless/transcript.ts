// Turns an event stream into a transcript a person can read. One line per
// event. Hidden tiles (kind null in a seat's view) print as "??".

import type { GameEvent, Intent, Meld, Tile } from "../core/types";

function tile(t: Tile): string {
  return t.kind === null ? "??" : t.kind;
}

function tiles(list: Tile[]): string {
  return list.map(tile).join(" ");
}

function meld(m: Meld): string {
  const body = tiles(m.tiles);
  const how = m.concealed ? "concealed" : m.from === null ? "" : "from S" + m.from;
  return m.type + "[" + body + "]" + (how === "" ? "" : " " + how);
}

export function formatIntent(intent: Intent): string {
  switch (intent.type) {
    case "discard":
      return "discard #" + intent.tileId;
    case "chow":
      return "chow with #" + intent.tileIds[0] + " #" + intent.tileIds[1];
    case "kong":
      return "kong " + intent.kind + " (" + intent.kongType + ")";
    default:
      return intent.type;
  }
}

export function formatEvent(event: GameEvent): string {
  const head = String(event.seq).padStart(4, " ") + "  " + event.type.padEnd(15, " ") + " ";
  switch (event.type) {
    case "gameStarted":
      return (
        head +
        "rules " + event.rules + ", seed " + event.seed + ", seats " +
        event.seats.map((s) => "S" + s.seat + "=" + s.controller + (s.profile === null ? "" : "(" + s.profile + ")")).join(" ")
      );
    case "handStarted":
      return (
        head +
        "hand " + event.hand + ", " + event.roundWind + " round, dealer S" + event.dealer +
        ", streak " + event.dealerStreak + ", wall " + event.wallSize + ", dead " + event.deadWall
      );
    case "dealt":
      return head + event.hands.map((hand, seat) => "\n        S" + seat + ": " + tiles(hand)).join("");
    case "flower":
      return head + "S" + event.seat + " sets aside " + tile(event.tile);
    case "drew":
      return head + "S" + event.seat + " draws " + tile(event.tile) + " (" + event.from + ", " + event.reason + "), wall " + event.wallLeft;
    case "intentRequested":
      return (
        head +
        "S" + event.seat + " to answer (" + event.context + ")" +
        (event.tile === null ? "" : " on " + tile(event.tile)) + ": " +
        event.options.map(formatIntent).join(" | ")
      );
    case "discarded":
      return head + "S" + event.seat + " discards " + tile(event.tile) + ", wall " + event.wallLeft;
    case "claimed":
      return head + "S" + event.seat + " calls " + event.claim.toUpperCase() + " on " + tile(event.tile) + " from S" + event.from + ": " + meld(event.meld);
    case "kongDeclared":
      return head + "S" + event.seat + " declares KONG (" + event.kongType + "): " + meld(event.meld);
    case "won":
      return (
        head +
        "S" + event.seat + " WINS (" + event.winType + (event.from === null ? "" : ", shooter S" + event.from) + ") on " + tile(event.tile) +
        "\n        sets: " + event.sets.map(meld).join("  ") +
        "\n        pair: " + tiles(event.pair) +
        "\n        bonus: " + (event.bonus.length === 0 ? "none" : tiles(event.bonus))
      );
    case "scored":
      return (
        head +
        "S" + event.seat + " scores " + event.tai + " tai" +
        (event.taiUncapped !== event.tai ? " (" + event.taiUncapped + " before the cap)" : "") + ": " +
        event.items.map((item) => item.rule + (item.count > 1 ? " x" + item.count : "") + " " + item.tai).join(", ") +
        "\n        payments: " + event.payments.map((p) => "S" + p.from + " pays S" + p.to + " " + p.amount).join(", ") +
        "\n        scores: " + event.scores.join(" ")
      );
    case "handDrawn":
      return head + "no winner (" + event.reason + ")";
    case "handEnded":
      return (
        head +
        event.result + ", dealer " + (event.dealerStays ? "stays" : "passes") + ", next dealer S" + event.nextDealer +
        event.hands.map((hand, seat) => "\n        S" + seat + ": " + tiles(hand) + event.melds[seat].map((m) => "  " + meld(m)).join("")).join("")
      );
    case "gameEnded":
      return head + event.handsPlayed + " hands played, final scores " + event.scores.join(" ");
    case "intentRejected":
      return head + "S" + event.seat + " rejected (" + event.reason + "): " + formatIntent(event.intent);
  }
}

export function formatTranscript(events: GameEvent[]): string {
  return events.map(formatEvent).join("\n");
}
