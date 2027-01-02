// window.__hh: the debug API. Read-mostly. It is how a person, a test or the
// Playwright journey sees what the game is doing on a canvas: the seed, the
// table model, where a tile is on screen, what the hint AI would play, and
// the frame counters. step() answers the open request the way the hint AI
// would, through the same path as a tap.

import type { GameState, Intent } from "../core/index";
import type { RendererCounters } from "../render/renderer";
import type { TableModel } from "../table/model";

export interface DebugSource {
  state(): GameState | null;
  seed(): number | null;
  scene(): string | null;
  step(): boolean;
  suggest(): Intent | null;
  model(): TableModel;
  ready(): boolean;
  waiting(): boolean;
  settled(): boolean;
  events(): number;
  theme(): string;
  tileRect(id: number): number[] | null;
  selected(): number;
  counters: RendererCounters;
  setSpeed(speed: number): void;
  start(seed: number, scene: string | null): void;
}

export interface DebugApi {
  /** Core's state. For inspection only: nothing in the client reads rules from it. */
  readonly state: GameState | null;
  readonly seed: number | null;
  readonly scene: string | null;
  /** The table model the renderer and UI are drawing. */
  readonly model: TableModel;
  /** The first theme is loaded and the first frame has been asked for. */
  readonly ready: boolean;
  /** The player is being asked for a decision and nothing is still playing out. */
  readonly waiting: boolean;
  readonly settled: boolean;
  readonly theme: string;
  /** Tile id currently selected in the hand, or -1. */
  readonly selected: number;
  /** fps, drawCalls, triangles, pixelRatio, resolutionScale, frames, events. */
  readonly counters: RendererCounters & { events: number };
  /** Plays the hint AI's answer to the open request. True when something was sent. */
  step(): boolean;
  /** What the hint AI would answer, without sending it. */
  suggest(): Intent | null;
  /** A tile's box on screen in CSS pixels: left, top, right, bottom. */
  tileRect(id: number): number[] | null;
  setSpeed(speed: number): void;
  /** Starts a new game with a seed, or a named scene. */
  start(seed: number, scene?: string | null): void;
}

declare global {
  interface Window {
    __hh: DebugApi;
  }
}

export function installDebug(source: DebugSource): void {
  const counters = {} as RendererCounters & { events: number };
  for (const key of ["fps", "drawCalls", "triangles", "pixelRatio", "resolutionScale", "frames"] as (keyof RendererCounters)[]) {
    Object.defineProperty(counters, key, {
      enumerable: true,
      get: function (): number {
        return source.counters[key];
      },
    });
  }
  Object.defineProperty(counters, "events", { enumerable: true, get: source.events });

  const api = {
    counters: counters,
    step: source.step,
    suggest: source.suggest,
    tileRect: source.tileRect,
    setSpeed: source.setSpeed,
    start: function (seed: number, scene?: string | null): void {
      source.start(seed, scene === undefined ? null : scene);
    },
  } as DebugApi;
  const getters: { [name: string]: () => unknown } = {
    state: source.state,
    seed: source.seed,
    scene: source.scene,
    model: source.model,
    ready: source.ready,
    waiting: source.waiting,
    settled: source.settled,
    theme: source.theme,
    selected: source.selected,
  };
  for (const name of Object.keys(getters)) Object.defineProperty(api, name, { enumerable: true, get: getters[name] });
  window.__hh = api;
}
