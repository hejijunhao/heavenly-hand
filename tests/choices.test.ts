import { describe, expect, it } from "vitest";
import type { IntentRequestedEvent } from "../src/core/index";
import { actionChoices, canDiscard, discardChoice } from "../src/table/choices";
import { applyEvent, createTableModel } from "../src/table/model";
import scenes from "../config/scenes.json";
import type { SceneData } from "../src/app/session";
import { newSession, scenarioStreams, seededStream } from "./helpers/client-streams";

// What the player can press is exactly what core offered: every option maps
// to one button or one tile, and pressing it hands back that same object.

const streams = scenarioStreams().concat([3, 11, 77, 2027, 5150].map((seed) => seededStream(seed, 4)));

describe("choices", () => {
  it("map every option of every request to exactly one thing to press", () => {
    let requests = 0;
    const kinds = new Set<string>();
    for (const stream of streams) {
      const model = createTableModel();
      for (const event of stream.view) {
        applyEvent(model, event);
        if (event.type !== "intentRequested") continue;
        requests++;
        const choices = actionChoices(event, model);
        const pressed = new Set(choices.map((choice) => choice.intent));
        const keys = new Set(choices.map((choice) => choice.key));
        expect(keys.size, stream.name + " event " + event.seq).toBe(choices.length);
        let discards = 0;
        for (const option of event.options) {
          if (option.type === "discard") {
            discards++;
            expect(discardChoice(event, option.tileId)).toBe(option);
            expect(pressed.has(option)).toBe(false);
          } else {
            expect(pressed.has(option), stream.name + " event " + event.seq + " " + option.type).toBe(true);
          }
        }
        expect(choices.length + discards).toBe(event.options.length);
        expect(canDiscard(event)).toBe(discards > 0);
        for (const choice of choices) {
          kinds.add(choice.kind);
          expect(choice.kind).toBe(choice.intent.type);
        }
      }
    }
    expect(requests).toBeGreaterThan(300);
    for (const kind of ["win", "kong", "pong", "chow", "pass", "nextHand"]) expect(kinds, kind).toContain(kind);
  });

  it("offer nothing when nothing is asked", () => {
    const model = createTableModel();
    expect(actionChoices(null, model)).toEqual([]);
    expect(discardChoice(null, 5)).toBeNull();
    expect(canDiscard(null)).toBe(false);
  });

  it("do not offer a discard core did not list", () => {
    const request: IntentRequestedEvent = {
      seq: 9, type: "intentRequested", seat: 0, context: "turn", tile: null,
      options: [{ type: "discard", seat: 0, tileId: 12 }, { type: "discard", seat: 0, tileId: 40 }],
    };
    expect(discardChoice(request, 13)).toBeNull();
    expect(discardChoice(request, 40)).toBe(request.options[1]);
  });

  it("show the tiles of each chow so two chows can be told apart", () => {
    const scene = (scenes.scenes as SceneData[]).find((item) => item.id === "claim") as SceneData;
    const model = createTableModel();
    for (const event of newSession(1, scene).start()) applyEvent(model, event);
    const choices = actionChoices(model.request, model);
    expect(choices.map((choice) => choice.kind)).toEqual(["pong", "chow", "chow", "pass"]);
    expect(choices[0].tiles).toEqual(["C6"]);
    expect(choices[1].tiles).toEqual(["C4", "C5", "C6"]);
    expect(choices[2].tiles).toEqual(["C5", "C6", "C7"]);
    expect(choices[3].tiles).toEqual([]);
  });
});
