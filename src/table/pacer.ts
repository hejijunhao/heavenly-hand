// Releases events one at a time and holds after each, so that a batch core
// produced in one call plays out at a pace a person can follow. Core has no
// clock; this is the client's. The holds come from config/feel.json.

import type { GameEvent } from "../core/index";
import { PLAYER } from "./model";

export interface PacingConfig {
  [key: string]: number;
}

export interface Pacer {
  /** Adds events to the end of the queue. */
  push(events: GameEvent[]): void;
  /** Advances the clock by dt milliseconds and releases what is due. */
  tick(dtMs: number): void;
  /** Releases everything at once. */
  drain(): void;
  clear(): void;
  /** Nothing queued and no hold running. */
  idle(): boolean;
  queued(): number;
  paused: boolean;
  /** 1 is the configured pace; 2 is twice as fast. */
  speed: number;
}

/** The hold after an event, in milliseconds at speed 1. */
export function holdFor(event: GameEvent, next: GameEvent | null, pacing: PacingConfig): number {
  let key: string = event.type;
  if (event.type === "drew") {
    if (event.reason !== "turn") key = "drewReplacement";
    else key = event.seat === PLAYER ? "drewSelf" : "drewOther";
  } else if (event.type === "discarded") {
    key = event.seat === PLAYER ? "discardedSelf" : "discardedOther";
  }
  let hold = pacing[key];
  if (hold === undefined) hold = pacing.default === undefined ? 0 : pacing.default;
  // A decision for the player is shown promptly, not after a full hold.
  if (next !== null && next.type === "intentRequested" && pacing.beforeRequest !== undefined && hold > pacing.beforeRequest) {
    hold = pacing.beforeRequest;
  }
  return hold;
}

export function createPacer(pacing: PacingConfig, release: (event: GameEvent) => void): Pacer {
  const queue: GameEvent[] = [];
  let wait = 0;
  const pacer: Pacer = {
    paused: false,
    speed: 1,
    push: function (events: GameEvent[]): void {
      for (const event of events) queue.push(event);
    },
    tick: function (dtMs: number): void {
      if (pacer.paused) return;
      wait -= dtMs * pacer.speed;
      while (queue.length > 0 && wait <= 0) {
        const event = queue.shift() as GameEvent;
        release(event);
        if (wait < 0) wait = 0;
        wait += holdFor(event, queue.length > 0 ? queue[0] : null, pacing);
      }
      if (queue.length === 0 && wait < 0) wait = 0;
    },
    drain: function (): void {
      while (queue.length > 0) release(queue.shift() as GameEvent);
      wait = 0;
    },
    clear: function (): void {
      queue.length = 0;
      wait = 0;
    },
    idle: function (): boolean {
      return queue.length === 0 && wait <= 0;
    },
    queued: function (): number {
      return queue.length;
    },
  };
  return pacer;
}
