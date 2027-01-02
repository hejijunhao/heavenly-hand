import { describe, expect, it } from "vitest";
import feel from "../config/feel.json";
import type { GameEvent } from "../src/core/index";
import { createPacer, holdFor } from "../src/table/pacer";
import type { PacingConfig } from "../src/table/pacer";
import { seededStream } from "./helpers/client-streams";

const PACING: PacingConfig = { default: 0, beforeRequest: 50, drewSelf: 100, drewOther: 300, drewReplacement: 200, discardedSelf: 150, discardedOther: 400, flower: 250 };

const drew = (seat: number, reason: "turn" | "flower"): GameEvent => ({ seq: 1, type: "drew", seat: seat, tile: { id: 60, kind: null }, from: "front", reason: reason, wallLeft: 70 });
const discarded = (seat: number): GameEvent => ({ seq: 2, type: "discarded", seat: seat, tile: { id: 60, kind: "C1" }, wallLeft: 70 });
const request: GameEvent = { seq: 3, type: "intentRequested", seat: 0, context: "claim", tile: { id: 60, kind: "C1" }, options: [{ type: "pass", seat: 0 }] };
const flower: GameEvent = { seq: 4, type: "flower", seat: 1, tile: { id: 3, kind: "F1" } };

describe("pacing", () => {
  it("takes the hold for each event from config, by whose event it is", () => {
    expect(holdFor(drew(0, "turn"), null, PACING)).toBe(100);
    expect(holdFor(drew(2, "turn"), null, PACING)).toBe(300);
    expect(holdFor(drew(2, "flower"), null, PACING)).toBe(200);
    expect(holdFor(discarded(0), null, PACING)).toBe(150);
    expect(holdFor(discarded(3), null, PACING)).toBe(400);
    expect(holdFor(flower, null, PACING)).toBe(250);
    expect(holdFor(request, null, PACING)).toBe(0);
  });

  it("shortens the hold before a decision for the player", () => {
    expect(holdFor(discarded(3), request, PACING)).toBe(50);
    expect(holdFor(discarded(3), flower, PACING)).toBe(400);
    expect(holdFor(request, request, PACING)).toBe(0);
  });

  it("has a hold in config/feel.json for every event type that needs one", () => {
    for (const key of ["dealt", "flower", "drewSelf", "drewOther", "drewReplacement", "discardedSelf", "discardedOther", "claimed", "kongDeclared", "won", "beforeRequest"]) {
      expect((feel.pacing as PacingConfig)[key], key).toBeGreaterThan(0);
    }
  });

  it("releases events in order, one hold apart", () => {
    const seen: string[] = [];
    const pacer = createPacer(PACING, (event) => seen.push(event.type + event.seq));
    pacer.push([drew(2, "turn"), discarded(2), flower]);
    expect(pacer.idle()).toBe(false);
    pacer.tick(16);
    expect(seen).toEqual(["drew1"]);
    pacer.tick(290);
    expect(seen).toEqual(["drew1"]);
    pacer.tick(10);
    expect(seen).toEqual(["drew1", "discarded2"]);
    pacer.tick(399);
    expect(seen).toHaveLength(2);
    pacer.tick(2);
    expect(seen).toEqual(["drew1", "discarded2", "flower4"]);
    expect(pacer.idle()).toBe(false);
    pacer.tick(250);
    expect(pacer.idle()).toBe(true);
    expect(pacer.queued()).toBe(0);
  });

  it("plays the first event of a batch at once after a quiet spell", () => {
    const seen: number[] = [];
    const pacer = createPacer(PACING, (event) => seen.push(event.seq));
    pacer.tick(5000);
    pacer.push([discarded(0)]);
    pacer.tick(1);
    expect(seen).toEqual([2]);
  });

  it("pauses, speeds up, drains and clears", () => {
    const seen: number[] = [];
    const pacer = createPacer(PACING, (event) => seen.push(event.seq));
    pacer.push([drew(2, "turn"), discarded(2), flower]);
    pacer.paused = true;
    pacer.tick(10000);
    expect(seen).toEqual([]);
    pacer.paused = false;
    pacer.speed = 10;
    pacer.tick(1);
    pacer.tick(31);
    expect(seen).toEqual([1, 2]);
    pacer.drain();
    expect(seen).toEqual([1, 2, 4]);
    expect(pacer.idle()).toBe(true);
    pacer.push([flower, flower]);
    pacer.clear();
    expect(pacer.queued()).toBe(0);
    pacer.tick(1000);
    expect(seen).toHaveLength(3);
  });

  it("releases a whole seeded hand in stream order", () => {
    const stream = seededStream(7, 1).view;
    const seen: number[] = [];
    const pacer = createPacer(feel.pacing, (event) => seen.push(event.seq));
    pacer.push(stream);
    for (let i = 0; i < 100000 && !pacer.idle(); i++) pacer.tick(50);
    expect(seen).toEqual(stream.map((event) => event.seq));
  });
});
