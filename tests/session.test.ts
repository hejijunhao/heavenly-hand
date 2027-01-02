import { describe, expect, it } from "vitest";
import scenesJson from "../config/scenes.json";
import type { GameEvent, Intent } from "../src/core/index";
import { createSession } from "../src/app/session";
import type { SceneData } from "../src/app/session";
import { defaultCatalog } from "../src/data/catalog";
import { wallProblems } from "../src/core/wall";
import { applyEvent, createTableModel } from "../src/table/model";
import { newSession, playSession } from "./helpers/client-streams";

// The session is the only part of the client that calls core. These tests
// cover what the app relies on: a seed reproduces a game, the player is only
// ever shown seat 0's view, a whole round plays through, and each named scene
// sets up what it says.

const scenes = scenesJson.scenes as SceneData[];
const scene = (id: string): SceneData => scenes.find((item) => item.id === id) as SceneData;
const last = (events: GameEvent[]): GameEvent => events[events.length - 1];
const types = (options: Intent[]): string[] => [...new Set(options.map((option) => option.type))];

describe("session", () => {
  it("gives the same view stream for the same seed, and a different one for another", () => {
    const a = playSession(newSession(20270102), 2);
    const b = playSession(newSession(20270102), 2);
    const c = playSession(newSession(20270103), 2);
    expect(JSON.stringify(a.view)).toBe(JSON.stringify(b.view));
    expect(JSON.stringify(a.sent)).toBe(JSON.stringify(b.sent));
    expect(JSON.stringify(a.view)).not.toBe(JSON.stringify(c.view));
  });

  it("seats the player against the three opponents, played by core", () => {
    const session = newSession(5);
    const first = session.start()[0];
    expect(first.type).toBe("gameStarted");
    if (first.type !== "gameStarted") return;
    expect(first.seed).toBe(5);
    expect(first.seats.map((seat) => seat.controller)).toEqual(["human", "ai", "ai", "ai"]);
    expect(first.seats.map((seat) => seat.profile)).toEqual([null, "kai", "ah-ma", "pak-rahim"]);
    expect(session.scene).toBeNull();
  });

  it("shows the player only seat 0's view", () => {
    const game = playSession(newSession(99), 2);
    let hidden = 0;
    for (const event of game.view) {
      if (event.type === "intentRequested" || event.type === "intentRejected") expect(event.seat).toBe(0);
      if (event.type === "dealt") {
        for (let seat = 1; seat < 4; seat++) for (const tile of event.hands[seat]) expect(tile.kind).toBeNull();
        for (const tile of event.hands[0]) expect(tile.kind).not.toBeNull();
      }
      if (event.type === "drew" && event.seat !== 0) {
        expect(event.tile.kind).toBeNull();
        hidden++;
      }
    }
    expect(hidden).toBeGreaterThan(20);
  });

  it("plays a whole round to the end of the game", () => {
    const game = playSession(newSession(7), 100);
    expect(game.finished).toBe(true);
    const end = last(game.view);
    expect(end.type).toBe("gameEnded");
    if (end.type !== "gameEnded") return;
    expect(end.handsPlayed).toBeGreaterThanOrEqual(4);
    expect(end.scores.reduce((a, b) => a + b, 0)).toBe(0);
    expect(game.view.some((event) => event.type === "intentRejected")).toBe(false);
    const model = createTableModel();
    for (const event of game.view) applyEvent(model, event);
    expect(model.phase).toBe("gameEnd");
    expect(model.scores).toEqual(end.scores);
  });

  it("suggests one of the options core is offering", () => {
    const session = newSession(3);
    session.start();
    const options = session.options() as Intent[];
    expect(options).not.toBeNull();
    expect(options).toContainEqual(session.suggest());
  });

  it("returns a rejection and keeps the request when sent something not offered", () => {
    const session = newSession(3);
    session.start();
    const before = session.options();
    const out = session.send({ type: "pong", seat: 0 });
    expect(out).toHaveLength(1);
    expect(out[0].type).toBe("intentRejected");
    expect(session.options()).toEqual(before);
  });

  it("does nothing before it is started", () => {
    const session = newSession(3);
    expect(session.send({ type: "pass", seat: 0 })).toEqual([]);
    expect(session.suggest()).toBeNull();
    expect(session.options()).toBeNull();
    expect(session.over()).toBe(false);
    expect(session.state()).toBeNull();
  });

  it("refuses an opponent with no AI profile", () => {
    expect(() => createSession({ seed: 1, catalog: defaultCatalog(), opponents: ["kai", "nobody", "pak-rahim"], hintProfile: "balanced", scene: null })).toThrow(/no AI profile/);
  });
});

describe("scenes", () => {
  it("are the three the spec names, each with a legal wall or none", () => {
    expect(scenes.map((item) => item.id)).toEqual(["deal", "claim", "win"]);
    for (const item of scenes) {
      if (item.wall === null) continue;
      expect(item.wall).toHaveLength(148);
      expect(wallProblems(item.wall), item.id).toEqual([]);
    }
  });

  it("deal: a fresh hand that stops on the player's first turn", () => {
    const session = newSession(0, scene("deal"));
    const view = session.start();
    expect(session.seed).toBe(2027);
    expect(session.scene).toBe("deal");
    expect(view.filter((event) => event.type === "dealt")).toHaveLength(1);
    expect(view.some((event) => event.type === "discarded")).toBe(false);
    const request = last(view);
    expect(request.type).toBe("intentRequested");
    if (request.type !== "intentRequested") return;
    expect(request.context).toBe("turn");
    expect(request.options.filter((option) => option.type === "discard")).toHaveLength(14);
  });

  it("claim: stops on a claim with a pong, two chows and a pass", () => {
    const session = newSession(0, scene("claim"));
    const view = session.start();
    const request = last(view);
    expect(request.type).toBe("intentRequested");
    if (request.type !== "intentRequested") return;
    expect(request.context).toBe("claim");
    expect(request.tile).toEqual({ id: request.tile!.id, kind: "C6" });
    expect(request.options.map((option) => option.type)).toEqual(["pong", "chow", "chow", "pass"]);
    // Four discards in: the player's, then one from each seat in turn. The last, from the left, is the one on offer.
    const discards = view.filter((event) => event.type === "discarded") as { seat: number }[];
    expect(discards.map((event) => event.seat)).toEqual([0, 1, 2, 3]);
    // The player's bonus tiles are already on the table.
    const flowers = view.filter((event) => event.type === "flower" && event.seat === 0);
    expect(flowers.map((event) => (event as { tile: { kind: string } }).tile.kind)).toEqual(["F1", "AC"]);
  });

  it("the player is East in every scene, so the seat winds read the same from one to the next", () => {
    for (const item of scenes) {
      expect(item.firstDealer, item.id).toBe(0);
      const started = newSession(0, item).start().find((event) => event.type === "handStarted");
      expect(started).toBeDefined();
      if (started !== undefined && started.type === "handStarted") expect(started.dealer, item.id).toBe(0);
    }
  });

  it("claim: the hand carries on with the opponents answering for themselves", () => {
    const session = newSession(0, scene("claim"));
    session.start();
    const pong = (session.options() as Intent[]).find((option) => option.type === "pong") as Intent;
    const after = session.send(pong);
    expect(after[0].type).toBe("claimed");
    expect(types(session.options() as Intent[])).toEqual(["discard"]);
    const game = playSession(session, 0);
    expect(game.view.length).toBeGreaterThan(0);
  });

  it("win: the first draw completes the hand and Win is offered", () => {
    const session = newSession(0, scene("win"));
    const view = session.start();
    const request = last(view);
    expect(request.type).toBe("intentRequested");
    if (request.type !== "intentRequested") return;
    expect(request.context).toBe("turn");
    expect(request.options[0]).toEqual({ type: "win", seat: 0 });
    const out = session.send(request.options[0]);
    const kinds = out.map((event) => event.type);
    expect(kinds.slice(0, 3)).toEqual(["won", "scored", "handEnded"]);
    const scored = out[1];
    if (scored.type !== "scored") return;
    expect(scored.tai).toBeGreaterThanOrEqual(3);
    expect(scored.payments).toHaveLength(3);
    expect(last(out).type).toBe("intentRequested");
  });

  it("a scene is the same every time", () => {
    for (const item of scenes) {
      const a = playSession(newSession(0, item), 1);
      const b = playSession(newSession(0, item), 1);
      expect(JSON.stringify(a.view), item.id).toBe(JSON.stringify(b.view));
    }
  });
});
