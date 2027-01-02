// Turns the options of an open request into what the player can press.
//
// Nothing here decides what is legal: every choice carries one of the option
// objects core sent, and that object is what goes back.

import type { Intent, IntentRequestedEvent } from "../core/index";
import type { TableModel } from "./model";

export type ChoiceKind = "win" | "kong" | "pong" | "chow" | "pass" | "nextHand";

export interface Choice {
  /** Unique among the choices of one request. */
  key: string;
  kind: ChoiceKind;
  /** Kind codes to show on the button, so that two chows can be told apart. */
  tiles: string[];
  intent: Intent;
}

function kindsOf(model: TableModel, ids: number[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const kind = model.kinds[id];
    if (kind !== null && kind !== undefined) out.push(kind);
  }
  return out;
}

/** Every option that is pressed as a button: all of them except discards. */
export function actionChoices(request: IntentRequestedEvent | null, model: TableModel): Choice[] {
  const choices: Choice[] = [];
  if (request === null) return choices;
  for (let i = 0; i < request.options.length; i++) {
    const option = request.options[i];
    switch (option.type) {
      case "discard":
        break;
      case "chow": {
        const tiles = kindsOf(model, option.tileIds);
        if (request.tile !== null && request.tile.kind !== null) tiles.push(request.tile.kind);
        tiles.sort();
        choices.push({ key: "chow-" + option.tileIds.join("-"), kind: "chow", tiles: tiles, intent: option });
        break;
      }
      case "kong":
        choices.push({ key: "kong-" + option.kongType + "-" + option.kind, kind: "kong", tiles: [option.kind], intent: option });
        break;
      case "pong": {
        const tiles: string[] = request.tile !== null && request.tile.kind !== null ? [request.tile.kind] : [];
        choices.push({ key: "pong", kind: "pong", tiles: tiles, intent: option });
        break;
      }
      case "win":
        choices.push({ key: "win", kind: "win", tiles: [], intent: option });
        break;
      case "pass":
        choices.push({ key: "pass", kind: "pass", tiles: [], intent: option });
        break;
      case "nextHand":
        choices.push({ key: "nextHand", kind: "nextHand", tiles: [], intent: option });
        break;
    }
  }
  return choices;
}

/** The discard option for a tile, or null when core is not offering it. */
export function discardChoice(request: IntentRequestedEvent | null, tileId: number): Intent | null {
  if (request === null) return null;
  for (const option of request.options) {
    if (option.type === "discard" && option.tileId === tileId) return option;
  }
  return null;
}

/** True when the player may discard now. */
export function canDiscard(request: IntentRequestedEvent | null): boolean {
  if (request === null) return false;
  for (const option of request.options) if (option.type === "discard") return true;
  return false;
}
