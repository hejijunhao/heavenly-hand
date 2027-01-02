// The HUD and the menus: DOM above the canvas.
//
// The UI is told what the table model looks like and which choices core is
// offering, and it reports what the player pressed. It never reads core's
// state and never works out a legal move or a score: every number it shows
// arrived in an event.

import "./ui.css";
import { WIND_CODES, windOfSeat } from "../core/index";
import type { GameEvent, Intent, Meld } from "../core/index";
import type { Choice } from "../table/choices";
import { PLAYER, SEATS } from "../table/model";
import type { TableModel } from "../table/model";
import type { TileAtlas } from "../theme/atlas";
import type { Theme } from "../theme/types";
import { button, clear, el, glyph, signed, tileSprite } from "./dom";
import { loadFonts } from "./fonts";
import { CHOICE_LABELS, RULE_LABELS, SPEED_LABELS, TEXT, WIND_GLYPHS, WIND_NAMES, WIN_TYPE_LABELS } from "./text";

export interface SeatCard {
  name: string;
  portrait: string;
  /** CSS filter, or "" for none. */
  filter: string;
}

export interface MenuState {
  /** A game is in progress behind the menu. */
  inGame: boolean;
  themes: { id: string; name: string }[];
  themeId: string;
  speeds: string[];
  speed: string;
  seed: number | null;
}

export interface UiCallbacks {
  /** One of the options core offered. */
  onChoice(intent: Intent): void;
  onMenuOpen(): void;
  /** Play from the main menu, or Resume from the pause menu. */
  onPlay(): void;
  onNewGame(): void;
  onTheme(id: string): void;
  onSpeed(speed: string): void;
}

/** Where things are on screen, in CSS pixels. The app works these out with the scene; the UI only places itself. */
export interface UiLayout {
  orientation: string;
  /** The middle of each seat's card, by seat: x and y from the top left. Null for the player. */
  cards: (number[] | null)[];
  /** Height of the hand from the bottom of the viewport to its top edge. */
  handTop: number;
  /** Distance from the bottom of the viewport to the bottom of the play space. */
  tableBottom: number;
}

export interface Ui {
  /** Applies a theme's UI look and the cards for seats 1 to 3. */
  setTheme(theme: Theme, atlas: TileAtlas, cards: SeatCard[]): void;
  /** Redraws what changed. `settled` is false while events are still being played out. */
  update(model: TableModel, choices: Choice[], settled: boolean): void;
  /** Lets the cards react to an event. */
  react(event: GameEvent): void;
  /** Opens the menu. `page` is "main", "settings" or "theme"; left out, it opens where it was. */
  openMenu(state: MenuState, page?: string): void;
  closeMenu(): void;
  menuOpen(): boolean;
  setLayout(layout: UiLayout): void;
}

const SEAT_CLASS = ["self", "right", "across", "left"];

interface SeatNodes {
  root: HTMLElement;
  card: HTMLElement | null;
  wind: HTMLElement;
  name: HTMLElement;
  score: HTMLElement;
  count: HTMLElement | null;
  windShown: string;
}

export function createUi(root: HTMLElement, callbacks: UiCallbacks): Ui {
  let atlas: TileAtlas | null = null;
  let names: string[] = [TEXT.you, "", "", ""];

  // ---------------------------------------------------------------- the HUD

  const info = el("div", "hh-info");
  const infoRound = el("span", "hh-info-round");
  const infoWall = el("span", "hh-info-wall");
  info.appendChild(infoRound);
  info.appendChild(infoWall);
  root.appendChild(info);

  const menuButton = button("hh-menu-button", function (): void {
    callbacks.onMenuOpen();
  });
  menuButton.setAttribute("aria-label", TEXT.menu);
  for (let i = 0; i < 3; i++) menuButton.appendChild(el("span", ""));
  root.appendChild(menuButton);

  const seats: SeatNodes[] = [];
  for (let seat = 0; seat < SEATS; seat++) {
    const node = el("div", "hh-seat hh-seat-" + SEAT_CLASS[seat]);
    node.setAttribute("data-seat", String(seat));
    let card: HTMLElement | null = null;
    if (seat !== PLAYER) {
      card = el("div", "hh-card");
      card.addEventListener("animationend", function (): void {
        (card as HTMLElement).classList.remove("is-discard", "is-claim");
      });
      node.appendChild(card);
    }
    const label = el("div", "hh-seat-label");
    const line = el("div", "hh-seat-line");
    const wind = el("span", "hh-wind");
    const name = el("span", "hh-seat-name", seat === PLAYER ? "" : "");
    const dot = el("span", "hh-dot");
    const score = el("span", "hh-score", "0");
    line.appendChild(wind);
    if (seat !== PLAYER) line.appendChild(name);
    line.appendChild(dot);
    label.appendChild(line);
    let count: HTMLElement | null = null;
    if (seat === PLAYER) {
      label.appendChild(score);
    } else {
      const second = el("div", "hh-seat-line");
      count = el("span", "hh-count", "0");
      second.appendChild(score);
      second.appendChild(count);
      label.appendChild(second);
    }
    node.appendChild(label);
    root.appendChild(node);
    seats.push({ root: node, card: card, wind: wind, name: name, score: score, count: count, windShown: "" });
  }

  const actions = el("div", "hh-actions");
  root.appendChild(actions);
  let actionsKey = "";

  const result = el("div", "hh-overlay hh-result hh-hidden");
  root.appendChild(result);
  let resultKey = "";

  const menu = el("div", "hh-overlay hh-menu hh-hidden");
  root.appendChild(menu);
  let menuState: MenuState | null = null;
  let menuPage = "main";

  const chip = function (label: string, onPress: () => void, className?: string): HTMLButtonElement {
    const node = button("hh-chip" + (className ? " " + className : ""), onPress);
    node.appendChild(el("span", "", label));
    return node;
  };

  // ---------------------------------------------------------------- actions

  const drawActions = function (choices: Choice[]): void {
    let key = "";
    for (const choice of choices) key += choice.key + "|";
    if (key === actionsKey) return;
    actionsKey = key;
    clear(actions);
    for (const choice of choices) {
      if (choice.kind === "nextHand") continue; // pressed in the result, not here
      const node = chip(CHOICE_LABELS[choice.kind], function (): void {
        callbacks.onChoice(choice.intent);
      });
      node.setAttribute("data-choice", choice.key);
      node.setAttribute("data-kind", choice.kind);
      if (atlas !== null && choice.tiles.length > 0 && (choice.kind === "chow" || choice.kind === "kong" || choice.kind === "pong")) {
        const tiles = el("span", "hh-chip-tiles");
        for (const kind of choice.tiles) tiles.appendChild(tileSprite(atlas, kind, 20));
        node.appendChild(tiles);
      }
      actions.appendChild(node);
    }
  };

  // ---------------------------------------------------------------- result

  const meldNode = function (meld: Meld | { tiles: { kind: string | null }[] }, width: number): HTMLElement {
    const set = el("span", "hh-set");
    if (atlas !== null) for (const tile of meld.tiles) set.appendChild(tileSprite(atlas, tile.kind, width));
    return set;
  };

  const tallyNode = function (model: TableModel): HTMLElement {
    const tally = el("div", "hh-tally");
    const change = [0, 0, 0, 0];
    if (model.scored !== null) {
      for (const payment of model.scored.payments) {
        change[payment.from] -= payment.amount;
        change[payment.to] += payment.amount;
      }
    }
    for (let seat = 0; seat < SEATS; seat++) {
      const cell = el("div", "");
      cell.setAttribute("data-seat", String(seat));
      cell.appendChild(el("span", "", names[seat]));
      const total = el("b", change[seat] > 0 ? "is-up" : "", String(model.scores[seat]));
      cell.appendChild(total);
      if (model.scored !== null && model.gameEnded === null) cell.appendChild(el("span", "", change[seat] === 0 ? "\u00a0" : signed(change[seat])));
      tally.appendChild(cell);
    }
    return tally;
  };

  const drawResult = function (model: TableModel, choices: Choice[], settled: boolean): void {
    const show = settled && (model.phase === "handEnd" || model.phase === "gameEnd") && model.ended !== null;
    const key = show ? model.hand + ":" + model.phase + ":" + choices.length : "";
    if (key === resultKey) return;
    resultKey = key;
    clear(result);
    result.classList.toggle("hh-hidden", !show);
    if (!show) return;

    const won = model.won;
    const scored = model.scored;
    if (won !== null && scored !== null) {
      result.appendChild(el("h2", "hh-title hh-display", won.seat === PLAYER ? TEXT.youWin : names[won.seat] + " " + TEXT.wins));
      let how = WIN_TYPE_LABELS[won.winType];
      if (won.winType === "discard" && won.from !== null) how += ", " + TEXT.from + " " + names[won.from];
      result.appendChild(el("p", "hh-sub", how));
      const hand = el("div", "hh-hand");
      for (const set of won.sets) hand.appendChild(meldNode(set, 22));
      hand.appendChild(meldNode({ tiles: won.pair }, 22));
      if (won.bonus.length > 0) hand.appendChild(meldNode({ tiles: won.bonus }, 22));
      result.appendChild(hand);
      const tai = el("div", "hh-tai");
      tai.setAttribute("data-tai", String(scored.tai));
      for (let i = 0; i < 5; i++) tai.appendChild(el("i", i < scored.tai ? "is-lit" : ""));
      tai.appendChild(el("span", "", scored.tai + " " + TEXT.tai));
      result.appendChild(tai);
      const items = el("ul", "hh-items");
      for (const item of scored.items) {
        const label = RULE_LABELS[item.rule] || item.rule;
        items.appendChild(el("li", "", label + (item.count > 1 ? " \u00d7" + item.count : "") + " \u00b7 " + item.tai));
      }
      result.appendChild(items);
    } else {
      result.appendChild(el("h2", "hh-title hh-display", TEXT.drawnHand));
      result.appendChild(el("p", "hh-sub", TEXT.drawnDetail));
    }
    if (model.phase === "gameEnd") result.appendChild(el("p", "hh-sub hh-display", TEXT.roundOver + " \u00b7 " + TEXT.finalScores));
    else if (model.ended !== null) result.appendChild(el("p", "hh-sub", model.ended.dealerStays ? TEXT.dealerKeeps : TEXT.dealPasses));
    result.appendChild(tallyNode(model));

    const row = el("div", "hh-menu-row");
    if (model.phase === "gameEnd") {
      const again = chip(TEXT.playAgain, function (): void {
        callbacks.onNewGame();
      });
      again.setAttribute("data-choice", "playAgain");
      row.appendChild(again);
    } else {
      for (const choice of choices) {
        if (choice.kind !== "nextHand") continue;
        const next = chip(CHOICE_LABELS.nextHand, function (): void {
          callbacks.onChoice(choice.intent);
        });
        next.setAttribute("data-choice", "nextHand");
        row.appendChild(next);
      }
    }
    result.appendChild(row);
  };

  // ---------------------------------------------------------------- menu

  const drawMenu = function (): void {
    clear(menu);
    const state = menuState;
    menu.classList.toggle("hh-hidden", state === null);
    if (state === null) return;
    menu.setAttribute("data-page", menuPage);

    const logo = el("h1", "hh-logo hh-display");
    logo.appendChild(el("span", "", "HEAVENLY HAND"));
    const cjk = el("span", "hh-logo-cjk");
    cjk.appendChild(glyph("天", ""));
    cjk.appendChild(glyph("胡", ""));
    logo.appendChild(cjk);
    menu.appendChild(logo);

    const row = el("div", "hh-menu-row");
    const page = function (name: string): () => void {
      return function (): void {
        menuPage = name;
        drawMenu();
      };
    };
    if (menuPage === "main") {
      const play = chip(state.inGame ? TEXT.resume : TEXT.play, function (): void {
        callbacks.onPlay();
      });
      play.setAttribute("data-menu", "play");
      const settings = chip(TEXT.settings, page("settings"), "is-quiet");
      settings.setAttribute("data-menu", "settings");
      const theme = chip(TEXT.theme, page("theme"), "is-quiet");
      theme.setAttribute("data-menu", "theme");
      row.appendChild(play);
      row.appendChild(settings);
      row.appendChild(theme);
      menu.appendChild(row);
    } else if (menuPage === "theme") {
      for (const theme of state.themes) {
        const node = chip(
          theme.name,
          function (): void {
            callbacks.onTheme(theme.id);
          },
          theme.id === state.themeId ? "is-on" : "is-quiet",
        );
        node.setAttribute("data-theme", theme.id);
        row.appendChild(node);
      }
      menu.appendChild(row);
      const back = chip(TEXT.back, page("main"), "is-quiet");
      back.setAttribute("data-menu", "back");
      menu.appendChild(back);
    } else {
      menu.appendChild(el("p", "hh-menu-note", TEXT.pace));
      for (const speed of state.speeds) {
        const node = chip(
          SPEED_LABELS[speed] || speed,
          function (): void {
            callbacks.onSpeed(speed);
          },
          speed === state.speed ? "is-on" : "is-quiet",
        );
        node.setAttribute("data-speed", speed);
        row.appendChild(node);
      }
      menu.appendChild(row);
      const second = el("div", "hh-menu-row");
      if (state.inGame) {
        const fresh = chip(
          TEXT.newGame,
          function (): void {
            callbacks.onNewGame();
          },
          "is-quiet",
        );
        fresh.setAttribute("data-menu", "newGame");
        second.appendChild(fresh);
      }
      const back = chip(TEXT.back, page("main"), "is-quiet");
      back.setAttribute("data-menu", "back");
      second.appendChild(back);
      menu.appendChild(second);
      if (state.seed !== null) menu.appendChild(el("p", "hh-menu-note", TEXT.seed + " " + state.seed));
    }
  };

  // ---------------------------------------------------------------- the API

  return {
    setTheme: function (theme: Theme, nextAtlas: TileAtlas, cards: SeatCard[]): void {
      atlas = nextAtlas;
      const look = theme.ui;
      loadFonts(look.fonts.files);
      root.setAttribute("data-theme", theme.id);
      root.setAttribute("data-stroke", look.stroke);
      const set = function (name: string, value: string): void {
        root.style.setProperty(name, value);
      };
      set("--bone", look.colors.bone);
      set("--ink", look.colors.ink);
      set("--accent", look.colors.accent);
      set("--seal", look.colors.seal);
      set("--chip", look.colors.chip);
      set("--chip-text", look.colors.chipText);
      set("--dip", look.colors.dip);
      set("--veil", look.colors.veil);
      set("--display", look.fonts.display);
      set("--body", look.fonts.body);
      set("--display-weight", String(look.fonts.displayWeight));
      set("--display-variation", look.fonts.displayVariation);
      set("--display-tracking", look.fonts.displayTracking);
      for (let seat = 1; seat < SEATS; seat++) {
        const card = cards[seat - 1];
        const nodes = seats[seat];
        names[seat] = card.name;
        nodes.name.textContent = card.name;
        if (nodes.card !== null) {
          nodes.card.style.backgroundImage = 'url("' + card.portrait + '")';
          nodes.card.style.filter = card.filter;
          nodes.card.setAttribute("aria-label", card.name);
        }
      }
      // Sprites carry the atlas URL, so anything drawn with them is redrawn.
      actionsKey = "\u0000";
      resultKey = "\u0000";
    },

    update: function (model: TableModel, choices: Choice[], settled: boolean): void {
      const playing = model.phase !== "idle";
      info.classList.toggle("hh-hidden", !playing);
      for (const nodes of seats) nodes.root.classList.toggle("hh-hidden", !playing);
      menuButton.classList.toggle("hh-hidden", !playing);
      if (playing) {
        infoRound.textContent = WIND_NAMES[model.roundWind] + " " + TEXT.round + " \u00b7 " + TEXT.hand + " " + (model.hand + 1) + " \u00b7";
        infoWall.textContent = TEXT.wall + " " + model.wallLeft;
        infoWall.setAttribute("data-wall", String(model.wallLeft));
        for (let seat = 0; seat < SEATS; seat++) {
          const nodes = seats[seat];
          const wind = WIND_GLYPHS[windOfSeat(seat, model.dealer)];
          if (nodes.windShown !== wind) {
            nodes.windShown = wind;
            clear(nodes.wind);
            nodes.wind.appendChild(glyph(wind, ""));
            nodes.wind.setAttribute("data-wind", WIND_CODES[windOfSeat(seat, model.dealer)]);
          }
          nodes.score.textContent = String(model.scores[seat]);
          if (nodes.count !== null) {
            nodes.count.textContent = String(model.seats[seat].concealed.length);
            nodes.count.setAttribute("data-count", String(model.seats[seat].concealed.length));
          }
          nodes.root.classList.toggle("is-turn", model.turn === seat && model.phase === "playing");
          if (nodes.card !== null && model.won === null) nodes.card.classList.remove("is-win");
        }
      }
      drawActions(settled ? choices : []);
      drawResult(model, choices, settled);
    },

    react: function (event: GameEvent): void {
      let seat = -1;
      let reaction = "";
      if (event.type === "discarded") {
        seat = event.seat;
        reaction = "is-discard";
      } else if (event.type === "claimed" || event.type === "kongDeclared") {
        seat = event.seat;
        reaction = "is-claim";
      } else if (event.type === "won") {
        seat = event.seat;
        reaction = "is-win";
      }
      if (seat <= PLAYER) return;
      const card = seats[seat].card;
      if (card === null) return;
      card.classList.remove("is-discard", "is-claim");
      void card.offsetWidth; // restart the animation
      card.classList.add(reaction);
    },

    openMenu: function (state: MenuState, page?: string): void {
      if (page !== undefined) menuPage = page;
      else if (menuState === null) menuPage = "main";
      menuState = state;
      drawMenu();
    },

    closeMenu: function (): void {
      menuState = null;
      drawMenu();
    },

    menuOpen: function (): boolean {
      return menuState !== null;
    },

    setLayout: function (layout: UiLayout): void {
      root.setAttribute("data-orientation", layout.orientation);
      root.style.setProperty("--actions-bottom", Math.round(layout.tableBottom + 6) + "px");
      root.style.setProperty("--hand-top", Math.round(layout.handTop) + "px");
      for (let seat = 0; seat < SEATS; seat++) {
        const at = layout.cards[seat];
        if (at === null || at === undefined) continue;
        seats[seat].root.style.transform = "translate(" + Math.round(at[0]) + "px, " + Math.round(at[1]) + "px)";
      }
    },
  };
}
