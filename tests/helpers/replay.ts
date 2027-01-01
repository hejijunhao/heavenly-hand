// Rebuilds the table from a full event stream, the way a renderer will, and
// checks at every step that the stream is consistent with itself: tiles come
// from where they should, nothing is duplicated or lost, scores add up and
// the deal moves as the rules say.
//
// It uses no rules code from core beyond the tile table, so it is an
// independent check on the engine.

import { KIND_CODES } from "../../src/core/tiles";
import type { GameEvent, Meld, RulesConfig, Tile } from "../../src/core/types";

export interface ReplaySummary {
  hands: number;
  wins: number;
  draws: number;
  rejected: number;
  finished: boolean;
}

function fail(event: GameEvent, message: string): never {
  throw new Error("event " + event.seq + " (" + event.type + "): " + message);
}

const BONUS = new Set(KIND_CODES.slice(34));
const HONOURS = new Set(KIND_CODES.slice(27, 34));

function isRun(kinds: string[]): boolean {
  const suit = kinds[0][0];
  if (BONUS.has(kinds[0]) || HONOURS.has(kinds[0])) return false;
  const n = Number(kinds[0][1]);
  return kinds[1] === suit + (n + 1) && kinds[2] === suit + (n + 2);
}

/** Checks a full, unredacted stream. Throws on the first inconsistency. */
export function checkStream(events: GameEvent[], rules: RulesConfig): ReplaySummary {
  const summary: ReplaySummary = { hands: 0, wins: 0, draws: 0, rejected: 0, finished: false };

  let scores = [0, 0, 0, 0];
  let expectedHand = 0;
  let expectedDealer = -1;
  let expectedStreak = 0;
  let dealPasses = 0;

  // Per hand.
  let inHand = false;
  let dealer = 0;
  let kinds = new Map<number, string>();
  let hands: Set<number>[] = [];
  let melds: number[][][] = [];
  let bonus: number[][] = [];
  let discards: number[][] = [];
  let front = 0;
  let back = 147;
  let onTurn = -1;
  let mustDiscard = false;
  let lastDiscard: { seat: number; id: number } | null = null;
  let lastDraw: { seat: number; id: number; from: string } | null = null;
  let pendingFlower = -1;
  let winner = -1;
  let result: "win" | "draw" | null = null;
  let awaitingScore = false;

  const wallLeft = (): number => back - front + 1 - rules.deadWall;

  const see = (event: GameEvent, tile: Tile): string => {
    if (tile.kind === null) fail(event, "tile " + tile.id + " has no kind in a full stream");
    if (!KIND_CODES.includes(tile.kind)) fail(event, "unknown kind " + tile.kind);
    const known = kinds.get(tile.id);
    if (known !== undefined && known !== tile.kind) fail(event, "tile " + tile.id + " changed kind from " + known + " to " + tile.kind);
    kinds.set(tile.id, tile.kind);
    return tile.kind;
  };

  const checkMeldShape = (event: GameEvent, meld: Meld): void => {
    const k = meld.tiles.map((tile) => see(event, tile));
    if (meld.type === "chow") {
      if (k.length !== 3 || !isRun(k)) fail(event, "chow is not a run: " + k.join(" "));
    } else {
      const size = meld.type === "pong" ? 3 : 4;
      if (k.length !== size || k.some((code) => code !== k[0])) fail(event, meld.type + " is not " + size + " of a kind: " + k.join(" "));
      if (BONUS.has(k[0])) fail(event, "a meld of bonus tiles");
    }
  };

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (event.seq !== i) fail(event, "seq is not contiguous, expected " + i);
    if (i === 0 && event.type !== "gameStarted") fail(event, "the stream must start with gameStarted");
    if (summary.finished) fail(event, "event after gameEnded");

    switch (event.type) {
      case "gameStarted":
        if (i !== 0) fail(event, "gameStarted twice");
        break;

      case "handStarted":
        if (inHand) fail(event, "handStarted inside a hand");
        if (event.hand !== expectedHand) fail(event, "hand number " + event.hand + ", expected " + expectedHand);
        if (expectedDealer >= 0 && event.dealer !== expectedDealer) fail(event, "dealer " + event.dealer + ", expected " + expectedDealer);
        if (event.dealerStreak !== expectedStreak) fail(event, "dealerStreak " + event.dealerStreak + ", expected " + expectedStreak);
        if (event.wallSize !== 148 || event.deadWall !== rules.deadWall) fail(event, "wrong wall numbers");
        if (event.roundWind !== ["E", "S", "W", "N"][Math.min(3, Math.floor(dealPasses / 4))]) fail(event, "wrong round wind");
        inHand = true;
        dealer = event.dealer;
        kinds = new Map();
        hands = [new Set(), new Set(), new Set(), new Set()];
        melds = [[], [], [], []];
        bonus = [[], [], [], []];
        discards = [[], [], [], []];
        front = 52;
        back = 147;
        onTurn = -1;
        mustDiscard = false;
        lastDiscard = null;
        lastDraw = null;
        pendingFlower = -1;
        winner = -1;
        result = null;
        awaitingScore = false;
        break;

      case "dealt": {
        const seen = new Set<number>();
        for (let seat = 0; seat < 4; seat++) {
          if (event.hands[seat].length !== 13) fail(event, "seat " + seat + " was dealt " + event.hands[seat].length);
          for (const tile of event.hands[seat]) {
            see(event, tile);
            if (tile.id < 0 || tile.id > 51 || seen.has(tile.id)) fail(event, "bad dealt tile id " + tile.id);
            seen.add(tile.id);
            hands[seat].add(tile.id);
          }
        }
        break;
      }

      case "flower": {
        const kind = see(event, event.tile);
        if (!BONUS.has(kind)) fail(event, kind + " is not a bonus tile");
        if (!hands[event.seat].delete(event.tile.id)) fail(event, "the bonus tile was not in the seat's hand");
        bonus[event.seat].push(event.tile.id);
        pendingFlower = event.seat;
        break;
      }

      case "drew": {
        const kind = see(event, event.tile);
        if (event.from === "front") {
          if (event.tile.id !== front) fail(event, "front draw took " + event.tile.id + ", expected " + front);
          front++;
          if (event.reason !== "turn") fail(event, "a front draw must be a turn draw");
          if (lastDiscard !== null && event.seat !== (lastDiscard.seat + 1) % 4) fail(event, "the wrong seat drew");
          if (lastDiscard === null && event.seat !== dealer) fail(event, "the first draw must be the dealer's");
        } else {
          if (event.tile.id !== back) fail(event, "back draw took " + event.tile.id + ", expected " + back);
          back--;
          if (event.reason === "flower" && pendingFlower !== event.seat) fail(event, "a flower replacement without a flower");
          if (event.reason === "turn") fail(event, "a back draw cannot be a turn draw");
        }
        pendingFlower = -1;
        if (event.wallLeft !== wallLeft()) fail(event, "wallLeft " + event.wallLeft + ", expected " + wallLeft());
        if (event.wallLeft < 0) fail(event, "drew from the dead wall");
        hands[event.seat].add(event.tile.id);
        lastDraw = { seat: event.seat, id: event.tile.id, from: event.from };
        // During the deal's replacements nobody is on turn yet.
        if (front > 52 || onTurn >= 0) {
          onTurn = event.seat;
          mustDiscard = !BONUS.has(kind);
        }
        break;
      }

      case "intentRequested":
        if (event.options.length === 0) fail(event, "a request with no options");
        for (const option of event.options) {
          if (option.seat !== event.seat) fail(event, "an option for another seat");
        }
        if (event.context === "claim" && (event.tile === null || lastDiscard === null || event.tile.id !== lastDiscard.id)) {
          fail(event, "a claim request that is not about the last discard");
        }
        break;

      case "discarded":
        see(event, event.tile);
        if (event.seat !== onTurn || !mustDiscard) fail(event, "a discard out of turn");
        if (!hands[event.seat].delete(event.tile.id)) fail(event, "discarded a tile that was not in hand");
        if (hands[event.seat].size % 3 !== 1) fail(event, "hand size " + hands[event.seat].size + " after a discard");
        if (event.wallLeft !== wallLeft()) fail(event, "wallLeft mismatch");
        discards[event.seat].push(event.tile.id);
        lastDiscard = { seat: event.seat, id: event.tile.id };
        lastDraw = null;
        mustDiscard = false;
        break;

      case "claimed": {
        if (lastDiscard === null || event.tile.id !== lastDiscard.id || event.from !== lastDiscard.seat) fail(event, "claimed something that is not the last discard");
        if (event.seat === event.from) fail(event, "claimed own discard");
        if (event.meld.type !== event.claim || event.meld.concealed || event.meld.from !== event.from) fail(event, "meld does not match the claim");
        checkMeldShape(event, event.meld);
        if (event.claim === "chow" && event.seat !== (event.from + 1) % 4) fail(event, "chow from a seat that is not to the left");
        let usedDiscard = false;
        for (const tile of event.meld.tiles) {
          if (tile.id === event.tile.id) usedDiscard = true;
          else if (!hands[event.seat].delete(tile.id)) fail(event, "meld tile " + tile.id + " was not in the claimer's hand");
        }
        if (!usedDiscard) fail(event, "the meld does not contain the discard");
        if (discards[event.from].pop() !== event.tile.id) fail(event, "the discard pool is out of step");
        melds[event.seat].push(event.meld.tiles.map((tile) => tile.id));
        onTurn = event.seat;
        mustDiscard = event.claim !== "kong";
        lastDraw = null;
        break;
      }

      case "kongDeclared": {
        if (event.seat !== onTurn || !mustDiscard || lastDraw === null) fail(event, "a kong that is not straight after a draw");
        checkMeldShape(event, event.meld);
        if (event.meld.type !== "kong") fail(event, "kongDeclared without a kong");
        const ids = event.meld.tiles.map((tile) => tile.id);
        if (event.kongType === "concealed") {
          if (!event.meld.concealed || event.meld.from !== null) fail(event, "a concealed kong must be concealed");
          for (const id of ids) if (!hands[event.seat].delete(id)) fail(event, "kong tile was not in hand");
          melds[event.seat].push(ids);
        } else {
          const index = melds[event.seat].findIndex((m) => m.length === 3 && m.every((id) => ids.includes(id)));
          if (index < 0) fail(event, "an added kong with no pong under it");
          const extra = ids.filter((id) => !melds[event.seat][index].includes(id));
          if (extra.length !== 1 || !hands[event.seat].delete(extra[0])) fail(event, "the added tile was not in hand");
          if (event.meld.concealed) fail(event, "an added kong is not concealed");
          melds[event.seat][index] = ids;
        }
        mustDiscard = false;
        break;
      }

      case "won": {
        if (result !== null) fail(event, "two results in one hand");
        see(event, event.tile);
        if (event.winType === "discard") {
          if (lastDiscard === null || event.tile.id !== lastDiscard.id || event.from !== lastDiscard.seat) fail(event, "a discard win that is not on the last discard");
          if (event.seat === event.from) fail(event, "won on own discard");
          if (discards[event.from].pop() !== event.tile.id) fail(event, "the discard pool is out of step");
          hands[event.seat].add(event.tile.id);
        } else {
          if (event.from !== null) fail(event, "a self-drawn win with a shooter");
          if (lastDraw === null || lastDraw.seat !== event.seat || lastDraw.id !== event.tile.id) fail(event, "a self-drawn win that is not on the tile just drawn");
          const expected = lastDraw.from === "back" ? "replacement" : "selfDraw";
          if (event.winType !== expected) fail(event, "winType " + event.winType + ", expected " + expected);
        }
        const concealedIds = event.concealed.map((tile) => tile.id).sort((a, b) => a - b);
        const handIds = Array.from(hands[event.seat]).sort((a, b) => a - b);
        if (concealedIds.join(",") !== handIds.join(",")) fail(event, "won.concealed is not the winner's hand");
        if (event.melds.length !== melds[event.seat].length) fail(event, "won.melds is not the winner's melds");
        if (event.sets.length !== 4 || event.pair.length !== 2) fail(event, "a win needs four sets and a pair");
        const used: number[] = [];
        for (const set of event.sets) {
          checkMeldShape(event, set);
          for (const tile of set.tiles) used.push(tile.id);
        }
        if (see(event, event.pair[0]) !== see(event, event.pair[1])) fail(event, "the pair is not a pair");
        used.push(event.pair[0].id, event.pair[1].id);
        const owned = handIds.concat(melds[event.seat].flat()).sort((a, b) => a - b);
        used.sort((a, b) => a - b);
        if (used.join(",") !== owned.join(",")) fail(event, "sets and pair do not use exactly the winner's tiles");
        if (event.bonus.map((tile) => tile.id).join(",") !== bonus[event.seat].join(",")) fail(event, "won.bonus is not the winner's bonus tiles");
        event.bonus.forEach((tile) => see(event, tile));
        event.concealed.forEach((tile) => see(event, tile));
        winner = event.seat;
        result = "win";
        awaitingScore = true;
        summary.wins++;
        break;
      }

      case "scored": {
        if (!awaitingScore || event.seat !== winner) fail(event, "scored without a win");
        awaitingScore = false;
        const itemTotal = event.items.reduce((sum, item) => sum + item.tai, 0);
        if (itemTotal !== event.taiUncapped) fail(event, "items do not add up to taiUncapped");
        if (event.tai !== Math.min(event.taiUncapped, rules.taiCap)) fail(event, "tai is not the capped total");
        if (event.taiUncapped < rules.minTai) fail(event, "a win below the minimum tai");
        const next = scores.slice();
        for (const payment of event.payments) {
          if (payment.to !== winner || payment.from === winner || payment.amount < 0) fail(event, "a bad payment");
          next[payment.from] -= payment.amount;
          next[payment.to] += payment.amount;
        }
        if (next.join(",") !== event.scores.join(",")) fail(event, "scores do not follow from the payments");
        if (event.scores.reduce((sum, value) => sum + value, 0) !== 0) fail(event, "scores are not zero-sum");
        scores = next;
        break;
      }

      case "handDrawn":
        if (result !== null) fail(event, "two results in one hand");
        if (wallLeft() !== 0 || event.wallLeft !== 0) fail(event, "a drawn hand with tiles left to draw");
        result = "draw";
        summary.draws++;
        break;

      case "handEnded": {
        if (!inHand || result === null || awaitingScore) fail(event, "handEnded without a result");
        if (event.result !== result) fail(event, "result mismatch");
        const all: number[] = [];
        for (let seat = 0; seat < 4; seat++) {
          const shown = event.hands[seat].map((tile) => tile.id).sort((a, b) => a - b);
          const held = Array.from(hands[seat]).sort((a, b) => a - b);
          if (shown.join(",") !== held.join(",")) fail(event, "seat " + seat + "'s shown hand is not its hand");
          event.hands[seat].forEach((tile) => see(event, tile));
          if (event.melds[seat].length !== melds[seat].length) fail(event, "seat " + seat + "'s melds are out of step");
          event.melds[seat].forEach((meld) => checkMeldShape(event, meld));
          const concealedSize = hands[seat].size + melds[seat].length * 3;
          const expectedSize = seat === winner ? 14 : 13;
          if (result === "win" || seat !== onTurn) {
            if (concealedSize !== expectedSize) fail(event, "seat " + seat + " holds the wrong number of tiles");
          }
          all.push(...held, ...melds[seat].flat(), ...bonus[seat], ...discards[seat]);
        }
        for (let id = front; id <= back; id++) all.push(id);
        all.sort((a, b) => a - b);
        for (let id = 0; id < 148; id++) {
          if (all[id] !== id) fail(event, "tiles are not conserved: position " + id + " holds " + all[id]);
        }
        if (all.length !== 148) fail(event, "tile count " + all.length);
        // Every face that was shown must fit the 148-tile set.
        const perKind = new Map<string, number>();
        for (const kind of kinds.values()) perKind.set(kind, (perKind.get(kind) ?? 0) + 1);
        for (const [kind, count] of perKind) {
          if (count > (BONUS.has(kind) ? 1 : 4)) fail(event, "too many " + kind);
        }

        const stays = result === "draw" || winner === dealer;
        if (event.dealerStays !== stays) fail(event, "dealerStays should be " + stays);
        if (event.nextDealer !== (stays ? dealer : (dealer + 1) % 4)) fail(event, "wrong nextDealer");
        expectedDealer = event.nextDealer;
        expectedStreak = stays ? expectedStreak + 1 : 0;
        if (!stays) dealPasses++;
        expectedHand++;
        summary.hands++;
        inHand = false;
        break;
      }

      case "gameEnded":
        if (inHand) fail(event, "gameEnded inside a hand");
        if (event.handsPlayed !== summary.hands) fail(event, "handsPlayed " + event.handsPlayed + ", counted " + summary.hands);
        if (event.scores.join(",") !== scores.join(",")) fail(event, "final scores do not match the running totals");
        summary.finished = true;
        break;

      case "intentRejected":
        summary.rejected++;
        break;
    }
  }
  return summary;
}

/** Deal passes seen in a stream: hands that ended with the dealer not staying. */
export function dealPassesIn(events: GameEvent[]): number {
  let passes = 0;
  for (const event of events) {
    if (event.type === "handEnded" && !event.dealerStays) passes++;
  }
  return passes;
}
