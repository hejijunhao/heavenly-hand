// The 3D scene as the rest of the client sees it. It draws what the table
// model says and nothing else: it holds no rules and never touches core.
//
// There is no table: a ground with a glowing centre, the tiles, their
// shadows and the rain. Four draw calls. The layout (portrait or landscape)
// is picked from the viewport's aspect ratio each time the size changes.

import { Color, LinearFilter, LinearMipmapLinearFilter, NeutralToneMapping, PerspectiveCamera, SRGBColorSpace, Scene, TextureLoader, Vector3, WebGLRenderer } from "three";
import type { Texture } from "three";
import { PLAYER } from "../table/model";
import type { TableModel } from "../table/model";
import type { TileAtlas } from "../theme/atlas";
import type { Theme, Tileset } from "../theme/types";
import { createBackdrop } from "./backdrop";
import { fitCamera } from "./camera";
import type { CameraFit, Viewport } from "./camera";
import { createEnvironment } from "./environment";
import { layoutBounds, layoutTable, pickOrientation, railUnits } from "./layout";
import type { LayoutConfig, LayoutsConfig, Orientation } from "./layout";
import { createRain } from "./rain";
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
  layouts: LayoutsConfig;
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
  /** Which layout is in use. */
  orientation(): Orientation;
  /** The rectangle the play space is fitted into, in CSS pixels: left, top, right, bottom. */
  tableRect(): number[];
  /** Screen position of each seat's portrait card, by seat. Null for the player. */
  cards(): (number[] | null)[];
  /** Top of the hand row, in CSS pixels from the top of the viewport. */
  handTop(): number;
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
  const camera = new PerspectiveCamera();
  const loader = new TextureLoader();

  // An invisible element whose padding is the safe-area insets, so they can be read.
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
    "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.appendChild(probe);

  const backdrop = createBackdrop();
  const rain = createRain(400);
  scene.add(backdrop.mesh);
  scene.add(rain.points);

  let tiles: ReturnType<typeof createTiles> | null = null;
  let atlasTexture: Texture | null = null;
  let environment: Texture | null = null;
  let theme: Theme | null = null;
  let fit: CameraFit | null = null;
  let orientation: Orientation = "portrait";
  let layout: LayoutConfig = options.layouts.portrait;
  /** Where a tile of each seat appears from. */
  const origins: Vector3[] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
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
    const poses = layoutTable(lastModel, layout, options.tileset.geometry, lastSelected);
    tiles.sync(poses, fit.rail, origins, clock, { snap: snap, deal: deal });
  };

  const api: TableRenderer = {
    counters: counters,

    setTheme: function (next: Theme, backName: string | null): Promise<void> {
      const wantAtlas = atlasTexture === null ? loadTexture(options.tileset.atlas) : Promise.resolve(atlasTexture);
      return wantAtlas.then(function (loaded: Texture): void {
        atlasTexture = loaded;
        if (tiles === null) {
          tiles = createTiles(options.tileset, options.atlas, atlasTexture, options.motion);
          scene.add(tiles.mesh);
          scene.add(tiles.shadows);
        }
        const oldEnvironment = environment;
        environment = createEnvironment(next.scene);
        theme = next;
        renderer.setClearColor(new Color(next.scene.clear));
        renderer.toneMappingExposure = next.scene.exposure;
        backdrop.setTheme(next);
        tiles.setTheme(next, environment, backName === null ? next.tileBack : backName);
        rain.setConfig(next.scene.rain);
        if (oldEnvironment !== null) oldEnvironment.dispose();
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
      orientation = pickOrientation(options.layouts, view.width - view.insetLeft - view.insetRight, view.height - view.insetTop - view.insetBottom);
      layout = options.layouts[orientation];
      fit = fitCamera(camera, layout, options.tileset.geometry, view);
      // The ground's glow and the rain follow the play space of this layout.
      const extent = layoutBounds(layout, options.tileset.geometry).extent;
      backdrop.setCentre(layout.centre.x, layout.centre.z, layout.centre.radiusX, layout.centre.radiusZ);
      rain.setArea((extent[0] + extent[1]) / 2, (extent[2] + extent[3]) / 2, (extent[1] - extent[0]) * 1.3, (extent[3] - extent[2]) * 1.15);
      // An opponent's tiles appear from its card; the player's from the right end of the rail.
      for (let seat = 0; seat < origins.length; seat++) {
        const card = layout.seats[seat].card;
        if (card !== null) origins[seat].set(card[0], 1.2, card[1]);
        else origins[seat].copy(fit.rail.origin).addScaledVector(fit.rail.right, (railUnits(layout) / 2 + 2) * fit.rail.scale);
      }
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
      rain.update(nowMs / 1000, pixelsPerUnit, 1 / Math.sin((layout.camera.pitch * Math.PI) / 180));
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
      // A selected tile is shown enlarged above the row: that picture of it counts too.
      if (lastSelected >= 0) {
        const shown = tiles.screenRect(lastSelected, camera, view.width, view.height);
        if (shown !== null && x >= shown[0] && x <= shown[2] && y >= shown[1] && y <= shown[3]) return lastSelected;
      }
      // The tile whose place in the hand the point is on. With two rows a point
      // is on one tile at most; the extra reach below a tile is only for a point
      // that is on none, which is a thumb landing under the bottom row.
      let best = -1;
      let bestDistance = Infinity;
      for (const reach of [0, options.hit.hitBelowPx]) {
        for (const tile of model.seats[PLAYER].concealed) {
          const rect = tiles.slotRect(tile.id, camera, view.width, view.height);
          if (rect === null) continue;
          if (x < rect[0] - options.hit.hitPadPx || x > rect[2] + options.hit.hitPadPx) continue;
          if (y < rect[1] - options.hit.hitPadPx || y > rect[3] + options.hit.hitPadPx + reach) continue;
          const dx = x - (rect[0] + rect[2]) / 2;
          const dy = y - (rect[1] + rect[3]) / 2;
          const distance = dx * dx + dy * dy;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = tile.id;
          }
        }
        if (best >= 0) break;
      }
      return best;
    },

    viewport: function (): Viewport {
      return view;
    },

    orientation: function (): Orientation {
      return orientation;
    },

    tableRect: function (): number[] {
      return fit === null ? [0, 0, view.width, view.height] : fit.tableRect;
    },

    cards: function (): (number[] | null)[] {
      return fit === null ? [null, null, null, null] : fit.cards;
    },

    handTop: function (): number {
      return fit === null ? view.height : fit.handTop;
    },

    dispose: function (): void {
      if (tiles !== null) tiles.dispose();
      backdrop.dispose();
      rain.dispose();
      if (environment !== null) environment.dispose();
      if (atlasTexture !== null) atlasTexture.dispose();
      renderer.dispose();
      probe.remove();
    },
  };
  return api;
}
