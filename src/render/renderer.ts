// The 3D table as the rest of the client sees it. It draws what the table
// model says and nothing else: it holds no rules and never touches core.
//
// Draw calls: backdrop, table, tiles, tile shadows, rain. Five.

import { Color, NeutralToneMapping, PerspectiveCamera, SRGBColorSpace, Scene, TextureLoader, WebGLRenderer, LinearMipmapLinearFilter, LinearFilter } from "three";
import type { Texture } from "three";
import { PLAYER } from "../table/model";
import type { TableModel } from "../table/model";
import type { TileAtlas } from "../theme/atlas";
import type { Theme, Tileset } from "../theme/types";
import { createBackdrop } from "./backdrop";
import { fitCamera } from "./camera";
import type { CameraFit, Viewport } from "./camera";
import { createEnvironment } from "./environment";
import { layoutTable } from "./layout";
import type { TableLayoutConfig } from "./layout";
import { createRain } from "./rain";
import { createTable } from "./table";
import { createTiles } from "./tiles";
import type { MotionConfig } from "./tiles";

export interface ResolutionConfig {
  maxDpr: number;
  minScale: number;
  stepDown: number;
  stepUp: number;
  lowFps: number;
  highFps: number;
  windowMs: number;
  settleMs: number;
}

export interface HitConfig {
  hitPadPx: number;
  hitBelowPx: number;
}

export interface RendererCounters {
  fps: number;
  drawCalls: number;
  triangles: number;
  /** Device pixel ratio in use after the cap and the adaptive scale. */
  pixelRatio: number;
  resolutionScale: number;
  frames: number;
}

export interface RendererOptions {
  canvas: HTMLCanvasElement;
  tileset: Tileset;
  atlas: TileAtlas;
  layout: TableLayoutConfig;
  motion: MotionConfig;
  resolution: ResolutionConfig;
  hit: HitConfig;
  /** Turns an asset path into a URL. */
  assetUrl(path: string): string | null;
  /** Fixed resolution scale, for tests. Adaptive scaling is off when set. */
  fixedScale: number | null;
}

export interface TableRenderer {
  counters: RendererCounters;
  /** Loads what the theme needs and switches to it. Resolves when it is on screen. */
  setTheme(theme: Theme, backName: string | null): Promise<void>;
  /** Re-reads the size of the canvas and the safe area. */
  resize(): void;
  /** Lays the tiles out for the model. */
  sync(model: TableModel, selectedId: number, deal: boolean): void;
  /** Advances motion and draws one frame. */
  frame(nowMs: number, dtMs: number): void;
  /** True while tiles are still moving. */
  busy(): boolean;
  /** A tile's box on screen in CSS pixels: left, top, right, bottom. Null when it is not shown. */
  tileRect(id: number): number[] | null;
  /** The tile of the player's hand under a point, or -1. */
  handTileAt(x: number, y: number, model: TableModel): number;
  viewport(): Viewport;
  /** The rectangle the table is fitted into, in CSS pixels. */
  tableRect(): number[];
  dispose(): void;
}

function readInsets(probe: HTMLElement): number[] {
  const style = getComputedStyle(probe);
  const px = function (value: string): number {
    const n = parseFloat(value);
    return isNaN(n) ? 0 : n;
  };
  return [px(style.paddingTop), px(style.paddingRight), px(style.paddingBottom), px(style.paddingLeft)];
}

export function createTableRenderer(options: RendererOptions): TableRenderer {
  const canvas = options.canvas;
  const renderer = new WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(options.layout.camera.fov, 1, options.layout.camera.near, options.layout.camera.far);
  const loader = new TextureLoader();

  // An invisible element whose padding is the safe-area insets, so they can be read.
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
    "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.appendChild(probe);

  const backdrop = createBackdrop(options.layout.table.thickness + 9);
  const table = createTable(options.layout);
  const rain = createRain(400);
  scene.add(backdrop.mesh);
  scene.add(table.mesh);
  scene.add(rain.points);

  let tiles: ReturnType<typeof createTiles> | null = null;
  let atlasTexture: Texture | null = null;
  let environment: Texture | null = null;
  let tableTexture: Texture | null = null;
  let theme: Theme | null = null;
  let fit: CameraFit | null = null;
  let view: Viewport = { width: 1, height: 1, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 };
  let lastModel: TableModel | null = null;
  let lastSelected = -1;
  let clock = 0;

  const counters: RendererCounters = { fps: 0, drawCalls: 0, triangles: 0, pixelRatio: 1, resolutionScale: 1, frames: 0 };
  let scale = options.fixedScale === null ? 1 : options.fixedScale;
  let windowTime = 0;
  let windowFrames = 0;
  let goodTime = 0;

  const applyResolution = function (): void {
    const base = Math.min(window.devicePixelRatio || 1, options.resolution.maxDpr);
    counters.pixelRatio = base * scale;
    counters.resolutionScale = scale;
    renderer.setPixelRatio(counters.pixelRatio);
    renderer.setSize(view.width, view.height, false);
  };

  const loadTexture = function (path: string): Promise<Texture> {
    const url = options.assetUrl(path);
    if (url === null) return Promise.reject(new Error("no asset " + path));
    return loader.loadAsync(url).then(function (texture: Texture): Texture {
      texture.colorSpace = SRGBColorSpace;
      texture.flipY = false;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      return texture;
    });
  };

  const relayout = function (snap: boolean, deal: boolean): void {
    if (tiles === null || fit === null || lastModel === null) return;
    const poses = layoutTable(lastModel, options.layout, options.tileset.geometry, lastSelected);
    tiles.sync(poses, fit.rail, clock, { snap: snap, deal: deal });
  };

  const api: TableRenderer = {
    counters: counters,

    setTheme: function (next: Theme, backName: string | null): Promise<void> {
      const wantAtlas = atlasTexture === null ? loadTexture(options.tileset.atlas) : Promise.resolve(atlasTexture);
      return Promise.all([wantAtlas, loadTexture(next.table.texture)]).then(function (loaded: Texture[]): void {
        atlasTexture = loaded[0];
        if (tiles === null) {
          tiles = createTiles(options.tileset, options.atlas, atlasTexture, options.layout, options.motion);
          scene.add(tiles.mesh);
          scene.add(tiles.shadows);
        }
        const oldEnvironment = environment;
        const oldTable = tableTexture;
        environment = createEnvironment(next.scene);
        tableTexture = loaded[1];
        theme = next;
        renderer.setClearColor(new Color(next.scene.clear));
        renderer.toneMappingExposure = next.scene.exposure;
        backdrop.setTheme(next);
        table.setTheme(next, environment, tableTexture);
        tiles.setTheme(next, environment, backName === null ? next.tileBack : backName);
        rain.setConfig(next.scene.rain);
        if (oldEnvironment !== null) oldEnvironment.dispose();
        if (oldTable !== null && oldTable !== tableTexture) oldTable.dispose();
      });
    },

    resize: function (): void {
      const insets = readInsets(probe);
      view = {
        width: Math.max(1, canvas.clientWidth),
        height: Math.max(1, canvas.clientHeight),
        insetTop: insets[0],
        insetRight: insets[1],
        insetBottom: insets[2],
        insetLeft: insets[3],
      };
      applyResolution();
      fit = fitCamera(camera, options.layout, options.tileset.geometry, view);
      relayout(true, false);
    },

    sync: function (model: TableModel, selectedId: number, deal: boolean): void {
      lastModel = model;
      lastSelected = selectedId;
      relayout(false, deal);
    },

    frame: function (nowMs: number, dtMs: number): void {
      clock = nowMs;
      if (theme === null || tiles === null) return;
      tiles.update(nowMs, dtMs);
      backdrop.update(nowMs / 1000);
      const pixelsPerUnit = (view.height * counters.pixelRatio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      rain.update(nowMs / 1000, pixelsPerUnit, 1 / Math.sin((options.layout.camera.pitch * Math.PI) / 180));
      renderer.render(scene, camera);
      counters.drawCalls = renderer.info.render.calls;
      counters.triangles = renderer.info.render.triangles;
      counters.frames++;

      // Frame rate over a short window; the resolution scale follows it.
      if (dtMs > 0 && dtMs < 250) {
        windowTime += dtMs;
        windowFrames++;
        if (windowTime >= options.resolution.windowMs) {
          counters.fps = Math.round((windowFrames * 1000) / windowTime);
          if (options.fixedScale === null) {
            if (counters.fps < options.resolution.lowFps && scale > options.resolution.minScale) {
              scale = Math.max(options.resolution.minScale, scale * options.resolution.stepDown);
              goodTime = 0;
              applyResolution();
            } else if (counters.fps >= options.resolution.highFps && scale < 1) {
              goodTime += windowTime;
              if (goodTime >= options.resolution.settleMs) {
                scale = Math.min(1, scale * options.resolution.stepUp);
                goodTime = 0;
                applyResolution();
              }
            } else {
              goodTime = 0;
            }
          }
          windowTime = 0;
          windowFrames = 0;
        }
      }
    },

    busy: function (): boolean {
      return tiles !== null && tiles.busy();
    },

    tileRect: function (id: number): number[] | null {
      if (tiles === null) return null;
      return tiles.screenRect(id, camera, view.width, view.height);
    },

    handTileAt: function (x: number, y: number, model: TableModel): number {
      if (tiles === null) return -1;
      let best = -1;
      let bestDistance = Infinity;
      for (const tile of model.seats[PLAYER].concealed) {
        const rect = tiles.screenRect(tile.id, camera, view.width, view.height);
        if (rect === null) continue;
        if (x < rect[0] - options.hit.hitPadPx || x > rect[2] + options.hit.hitPadPx) continue;
        if (y < rect[1] - options.hit.hitPadPx || y > rect[3] + options.hit.hitBelowPx) continue;
        const distance = Math.abs(x - (rect[0] + rect[2]) / 2);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = tile.id;
        }
      }
      return best;
    },

    viewport: function (): Viewport {
      return view;
    },

    tableRect: function (): number[] {
      return fit === null ? [0, 0, view.width, view.height] : fit.tableRect;
    },

    dispose: function (): void {
      if (tiles !== null) tiles.dispose();
      table.dispose();
      backdrop.dispose();
      rain.dispose();
      if (environment !== null) environment.dispose();
      if (tableTexture !== null) tableTexture.dispose();
      if (atlasTexture !== null) atlasTexture.dispose();
      renderer.dispose();
      probe.remove();
    },
  };
  return api;
}
