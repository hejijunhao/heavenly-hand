// The app: wires the session, the pacer, the table model, the renderer, the
// UI and the input together, and owns the frame loop.
//
//   session --view events--> pacer --> table model --> renderer, ui
//      ^                                                  |
//      +------------- one of request.options <---- input, ui
//
// Only this folder talks to core. Everything below it is handed the table
// model and the choices core is offering.

import feelJson from "../../config/feel.json";
import scenesJson from "../../config/scenes.json";
import layoutJson from "../../config/layout.json";
import type { GameEvent, Intent } from "../core/index";
import { defaultCatalog } from "../data/catalog";
import { attachTouch } from "../input/touch";
import { createTableRenderer } from "../render/renderer";
import { actionChoices, canDiscard, discardChoice } from "../table/choices";
import { PLAYER, applyEvent, createTableModel } from "../table/model";
import { createPacer } from "../table/pacer";
import { createAtlas } from "../theme/atlas";
import { DEFAULT_THEME, OPPONENTS, THEMES, assetUrl, findOpponent, findTheme, findTileset, layoutOf, opponentAt, portraitUrl } from "../theme/themes";
import type { Theme } from "../theme/types";
import { createUi } from "../ui/ui";
import type { MenuState, SeatCard } from "../ui/ui";
import { installDebug } from "./debug";
import { readParams } from "./params";
import { createSession } from "./session";
import type { SceneData, Session } from "./session";
import { loadSettings, saveSettings } from "./settings";

const HINT_PROFILE = "balanced";

function randomSeed(): number {
  try {
    const box = new Uint32Array(1);
    crypto.getRandomValues(box);
    return box[0];
  } catch (error) {
    return Math.floor(Math.random() * 4294967296);
  }
}

function findScene(id: string | null): SceneData | null {
  if (id === null) return null;
  for (const scene of scenesJson.scenes as SceneData[]) if (scene.id === id) return scene;
  return null;
}

export function boot(): void {
  const params = readParams(window.location.search);
  const settings = loadSettings({ theme: DEFAULT_THEME, speed: "normal" });
  const catalog = defaultCatalog();
  const speeds = feelJson.speeds as { [name: string]: number };
  if (speeds[settings.speed] === undefined) settings.speed = "normal";

  const canvas = document.getElementById("stage") as HTMLCanvasElement;
  const uiRoot = document.getElementById("ui") as HTMLElement;

  let theme: Theme = findTheme(params.theme !== null ? params.theme : settings.theme);
  const tileset = findTileset(theme.tileset);
  const atlas = createAtlas(layoutOf(tileset), assetUrl(tileset.atlas) || "");

  const renderer = createTableRenderer({
    canvas: canvas,
    tileset: tileset,
    atlas: atlas,
    layouts: layoutJson,
    motion: feelJson.motion,
    resolution: feelJson.resolution,
    hit: feelJson.input,
    assetUrl: assetUrl,
    fixedScale: params.scale,
  });

  const model = createTableModel();
  let session: Session | null = null;
  let selected = -1;
  /** An intent has been sent and nothing has come back yet. */
  let locked = false;
  let autoLeft = params.auto;
  /** ?screen=results or final: keep answering for the player until the hand, or the game, is over. */
  let autoUntil: string | null = params.screen === "results" ? "handEnd" : params.screen === "final" ? "gameEnd" : null;
  let ready = false;
  /** A menu page to open over the game once it has settled, or null. */
  let menuWhenSettled: string | null = null;
  let wasSettled = false;
  let events = 0;
  let clock = 0;

  const pacer = createPacer(feelJson.pacing, function (event: GameEvent): void {
    locked = false;
    events++;
    applyEvent(model, event);
    if (selected >= 0) {
      let held = false;
      for (const tile of model.seats[PLAYER].concealed) if (tile.id === selected) held = true;
      if (!held) selected = -1;
    }
    renderer.sync(model, selected, event.type === "dealt");
    ui.react(event);
    refresh();
  });
  const applySpeed = function (): void {
    pacer.speed = params.speed !== null ? params.speed : speeds[settings.speed];
  };
  applySpeed();

  const settled = function (): boolean {
    return pacer.idle() && !locked;
  };
  const refresh = function (): void {
    ui.update(model, locked ? [] : actionChoices(model.request, model), settled());
  };

  const send = function (intent: Intent): boolean {
    if (session === null || locked || model.request === null || !pacer.idle()) return false;
    if (!model.request.options.includes(intent)) return false;
    locked = true;
    selected = -1;
    pacer.push(session.send(intent));
    refresh();
    return true;
  };

  const startGame = function (seed: number, scene: SceneData | null): void {
    session = createSession({
      seed: seed,
      catalog: catalog,
      opponents: OPPONENTS.seats.map(function (id: string): string {
        return findOpponent(id).profile;
      }),
      hintProfile: HINT_PROFILE,
      scene: scene,
    });
    selected = -1;
    locked = false;
    pacer.clear();
    pacer.paused = false;
    ui.closeMenu();
    pacer.push(session.start());
  };

  const menuState = function (): MenuState {
    return {
      inGame: session !== null,
      themes: THEMES.map(function (t: Theme): { id: string; name: string } {
        return { id: t.id, name: t.name };
      }),
      themeId: theme.id,
      speeds: Object.keys(speeds),
      speed: settings.speed,
      seed: session !== null ? session.seed : null,
    };
  };

  const applyTheme = function (next: Theme): Promise<void> {
    return renderer.setTheme(next, params.back).then(function (): void {
      theme = next;
      const cards: SeatCard[] = [];
      for (let seat = 1; seat <= 3; seat++) {
        const opponent = opponentAt(seat);
        cards.push({ name: opponent.name, portrait: portraitUrl(next, opponent), filter: next.ui.portraitFilters[opponent.id] || "" });
      }
      ui.setTheme(next, atlas, cards);
      document.documentElement.style.background = next.scene.clear;
      refresh();
    });
  };

  const ui = createUi(uiRoot, {
    onChoice: function (intent: Intent): void {
      send(intent);
    },
    onMenuOpen: function (): void {
      ui.openMenu(menuState());
    },
    onPlay: function (): void {
      if (session !== null) ui.closeMenu();
      else startGame(randomSeed(), null);
    },
    onNewGame: function (): void {
      startGame(randomSeed(), null);
    },
    onTheme: function (id: string): void {
      settings.theme = id;
      saveSettings(settings);
      applyTheme(findTheme(id)).then(function (): void {
        if (ui.menuOpen()) ui.openMenu(menuState());
      });
    },
    onSpeed: function (speed: string): void {
      settings.speed = speed;
      saveSettings(settings);
      applySpeed();
      ui.openMenu(menuState());
    },
  });

  const discard = function (tileId: number): void {
    const intent = discardChoice(model.request, tileId);
    if (intent !== null) send(intent);
  };

  attachTouch(canvas, feelJson.input, {
    pick: function (x: number, y: number): number {
      return renderer.handTileAt(x, y, model);
    },
    onTap: function (tileId: number): void {
      if (ui.menuOpen()) return;
      if (tileId >= 0 && tileId === selected && canDiscard(model.request) && settled()) {
        discard(tileId);
        return;
      }
      selected = tileId;
      renderer.sync(model, selected, false);
    },
    onFlick: function (tileId: number): void {
      if (ui.menuOpen()) return;
      if (canDiscard(model.request) && settled()) discard(tileId);
    },
  });

  const resize = function (): void {
    renderer.resize();
    const view = renderer.viewport();
    ui.setLayout({
      orientation: renderer.orientation(),
      cards: renderer.cards(),
      handTop: view.height - renderer.handTop(),
      tableBottom: view.height - renderer.tableRect()[3],
    });
  };
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);

  /** Answers the open request the way the hint AI would. For the debug API and ?auto=. */
  const step = function (): boolean {
    if (session === null || !settled() || model.request === null) return false;
    const intent = session.suggest();
    if (intent === null) return false;
    // The suggestion is the session's copy of the option; find the one the model holds.
    const wanted = JSON.stringify(intent);
    for (const option of model.request.options) {
      if (JSON.stringify(option) === wanted) return send(option);
    }
    return false;
  };

  installDebug({
    state: function () {
      return session === null ? null : session.state();
    },
    seed: function (): number | null {
      return session === null ? null : session.seed;
    },
    scene: function (): string | null {
      return session === null ? null : session.scene;
    },
    step: step,
    suggest: function (): Intent | null {
      return session !== null && settled() ? session.suggest() : null;
    },
    model: function () {
      return model;
    },
    ready: function (): boolean {
      return ready;
    },
    waiting: function (): boolean {
      return settled() && model.request !== null && !ui.menuOpen();
    },
    settled: settled,
    events: function (): number {
      return events;
    },
    theme: function (): string {
      return theme.id;
    },
    tileRect: function (id: number): number[] | null {
      return renderer.tileRect(id);
    },
    selected: function (): number {
      return selected;
    },
    counters: renderer.counters,
    setSpeed: function (speed: number): void {
      pacer.speed = speed;
    },
    start: function (seed: number, scene: string | null): void {
      startGame(seed, findScene(scene));
    },
  });

  let last = performance.now();
  const frame = function (now: number): void {
    const dt = Math.min(100, Math.max(0, now - last));
    last = now;
    clock += dt;
    pacer.paused = ui.menuOpen();
    pacer.tick(dt);
    const nowSettled = settled();
    if (nowSettled !== wasSettled) {
      wasSettled = nowSettled;
      refresh();
    }
    if (nowSettled && model.request !== null && !ui.menuOpen()) {
      if (autoUntil !== null) {
        const reached = autoUntil === "handEnd" ? model.request.context === "handEnd" : model.phase === "gameEnd";
        if (reached) autoUntil = null;
        else step();
      } else if (autoLeft > 0 && step()) {
        autoLeft--;
      }
    }
    if (nowSettled && autoUntil === "gameEnd" && model.phase === "gameEnd") autoUntil = null;
    // ?screen=menu over a game: the menu goes up once the game behind it has reached the player's first decision.
    if (menuWhenSettled !== null && nowSettled && model.request !== null) {
      ui.openMenu(menuState(), menuWhenSettled);
      menuWhenSettled = null;
    }
    renderer.frame(clock, dt);
    requestAnimationFrame(frame);
  };

  resize();
  refresh();
  const bootScreen = document.getElementById("boot");
  applyTheme(theme).then(function (): void {
    resize();
    ready = true;
    requestAnimationFrame(frame);
    // ?screen=loading keeps the boot screen up, for a look at it.
    if (params.screen === "loading") return;
    if (bootScreen !== null) bootScreen.remove();

    let scene = findScene(params.scene);
    if (scene === null && params.seed === null && params.screen === "results") scene = findScene("win");
    if (scene !== null) startGame(scene.seed, scene);
    else if (params.seed !== null) startGame(params.seed, null);
    else if (params.screen === "final") startGame(7, null);

    const page = params.screen === "settings" || params.screen === "theme" ? params.screen : "main";
    const wantMenu = params.screen === "menu" || page !== "main";
    if (session === null) ui.openMenu(menuState(), page);
    else if (wantMenu) menuWhenSettled = page;
  });
}
