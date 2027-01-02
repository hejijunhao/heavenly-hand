import { expect, test } from "@playwright/test";
import type { CDPSession, Locator, Page } from "@playwright/test";

// The journey: a phone, touch only. It runs in both orientations (see
// playwright.config.ts): upright at 390 x 844, which is the first layout, and
// on its side at 844 x 390.
//
// Everything the player does here is a real touch: taps and flicks on the
// canvas, taps on the buttons. window.__hh is used to look, not to act: where
// a tile is on screen, what is being asked, what a sensible answer would be.
// The one exception is the round test, which fast-forwards discards with
// __hh.step() after the first hand has been played by hand.
//
// Pacing is sped up (?speed=) and the resolution scale fixed (?scale=) because
// a headless box renders WebGL in software.

const FAST = "speed=10&scale=0.5";

interface Ask {
  context: string;
  suggestion: { type: string; tileId?: number; tileIds?: number[]; kongType?: string; kind?: string } | null;
  discards: number;
  others: number;
  hand: number;
  phase: string;
}

function size(page: Page): { width: number; height: number } {
  return page.viewportSize() as { width: number; height: number };
}

function upright(page: Page): boolean {
  return size(page).width < size(page).height;
}

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__hh !== undefined && window.__hh.ready, null, { timeout: 60000 });
}

async function waiting(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__hh.waiting, null, { timeout: 120000 });
}

async function ask(page: Page): Promise<Ask> {
  return page.evaluate(() => {
    const hh = window.__hh;
    const request = hh.model.request;
    const options = request === null ? [] : request.options;
    return {
      context: request === null ? "" : request.context,
      suggestion: hh.suggest() as Ask["suggestion"],
      discards: options.filter((option) => option.type === "discard").length,
      others: options.filter((option) => option.type !== "discard").length,
      hand: hh.model.hand,
      phase: hh.model.phase,
    };
  });
}

async function centreOf(page: Page, tileId: number): Promise<{ x: number; y: number }> {
  const rect = await page.evaluate((id) => window.__hh.tileRect(id), tileId);
  expect(rect, "tile " + tileId + " is on screen").not.toBeNull();
  const r = rect as number[];
  return { x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 };
}

// Touches on the canvas are sent with their own timestamps, 20 ms apart, the
// way a finger produces them. Without that the time between two synthetic
// events is however long this machine took to draw a frame, and on a loaded
// box with software rendering a flick can appear to take over a second.

/** A finger goes down on a point and lifts. */
async function tapAt(cdp: CDPSession, x: number, y: number): Promise<void> {
  const t = Date.now() / 1000;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x, y: y }], timestamp: t });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: t + 0.06 });
}

/** A finger goes down on a point, moves up and lifts. */
async function flickUp(cdp: CDPSession, x: number, y: number): Promise<void> {
  let t = Date.now() / 1000;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x, y: y }], timestamp: t });
  for (const rise of [12, 28, 46, 64]) {
    t += 0.02;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 2, y: y - rise }], timestamp: t });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: t + 0.02 });
}

/** The box of a button once its pop-in has finished: the size the player actually presses. */
async function settledBox(chip: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  await chip.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  const box = await chip.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

function choiceKey(s: NonNullable<Ask["suggestion"]>): string {
  if (s.type === "chow") return "chow-" + (s.tileIds as number[]).join("-");
  if (s.type === "kong") return "kong-" + s.kongType + "-" + s.kind;
  return s.type;
}

/** Checks the buttons on screen against the open request, then presses one. */
async function pressChoice(page: Page, key: string): Promise<void> {
  const chip = page.locator('[data-choice="' + key + '"]');
  await expect(chip).toBeVisible();
  const box = await settledBox(chip);
  expect(Math.min(box.width, box.height), key + " is at least 48 px on its short side").toBeGreaterThanOrEqual(48);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size(page).width);
  expect(box.y + box.height).toBeLessThanOrEqual(size(page).height);
  await chip.tap();
}

/** Plays the player's seat with touch until the hand is over. Returns what was done. */
async function playHandByTouch(page: Page, cdp: CDPSession): Promise<{ taps: number; flicks: number; presses: number; maxDrawCalls: number }> {
  const done = { taps: 0, flicks: 0, presses: 0, maxDrawCalls: 0 };
  for (let turn = 0; turn < 200; turn++) {
    await waiting(page);
    const state = await ask(page);
    done.maxDrawCalls = Math.max(done.maxDrawCalls, await page.evaluate(() => window.__hh.counters.drawCalls));
    if (state.context === "handEnd") return done;
    expect(state.suggestion, "the hint AI has an answer").not.toBeNull();
    const suggestion = state.suggestion!;

    // Buttons exist only for what core offers beyond discards.
    await expect(page.locator(".hh-actions .hh-chip")).toHaveCount(state.others);

    if (suggestion.type === "discard") {
      const id = suggestion.tileId as number;
      const at = await centreOf(page, id);
      if (turn % 2 === 0) {
        await tapAt(cdp, at.x, at.y);
        await expect.poll(() => page.evaluate(() => window.__hh.selected)).toBe(id);
        const lifted = await centreOf(page, id);
        expect(lifted.y, "a selected tile lifts").toBeLessThan(at.y - 4);
        // The second tap goes on the enlarged tile one time and on its place in the row the next.
        if (done.taps % 2 === 0) await tapAt(cdp, lifted.x, lifted.y);
        else await tapAt(cdp, at.x, at.y);
        done.taps++;
      } else {
        await flickUp(cdp, at.x, at.y);
        done.flicks++;
      }
      // The tile leaves the hand: core accepted the discard.
      await page.waitForFunction((tileId) => !window.__hh.model.seats[0].concealed.some((tile) => tile.id === tileId), id, { timeout: 30000 });
    } else {
      await pressChoice(page, choiceKey(suggestion));
      done.presses++;
      await page.waitForFunction(() => !window.__hh.waiting || window.__hh.model.request === null || window.__hh.model.ended !== null, null, { timeout: 30000 });
    }
  }
  throw new Error("the hand did not end");
}

test.describe("Heavenly Hand on a phone, touch", () => {
  test("menu has Play, Settings and Theme, and the theme switches without a reload", async ({ page }) => {
    await page.goto("/?" + FAST);
    await ready(page);
    const menu = page.locator(".hh-menu");
    await expect(menu).toBeVisible();
    await expect(menu.locator(".hh-logo")).toContainText("HEAVENLY HAND");
    await expect(menu.locator("[data-menu]")).toHaveCount(3);
    for (const name of ["play", "settings", "theme"]) {
      const box = await settledBox(menu.locator('[data-menu="' + name + '"]'));
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
    }
    // Nothing is dealt behind the menu.
    expect(await page.evaluate(() => window.__hh.model.phase)).toBe("idle");

    await page.evaluate(() => ((window as unknown as { marker: number }).marker = 148));
    expect(await page.evaluate(() => window.__hh.theme)).toBe("sunshower");
    await menu.locator('[data-menu="theme"]').tap();
    await expect(menu.locator("[data-theme]")).toHaveCount(2);
    await menu.locator('[data-theme="storm-lantern"]').tap();
    await expect.poll(() => page.evaluate(() => window.__hh.theme)).toBe("storm-lantern");
    await expect(page.locator("#ui")).toHaveAttribute("data-theme", "storm-lantern");
    await expect(page.locator("#ui")).toHaveAttribute("data-stroke", "tally");
    expect(await page.evaluate(() => (window as unknown as { marker: number }).marker), "the page was not reloaded").toBe(148);
    expect(await page.evaluate(() => window.__hh.counters.drawCalls)).toBeLessThan(100);

    // The choice is remembered.
    await page.reload();
    await ready(page);
    expect(await page.evaluate(() => window.__hh.theme)).toBe("storm-lantern");
    await page.locator('[data-menu="theme"]').tap();
    await page.locator('[data-theme="sunshower"]').tap();
    await expect.poll(() => page.evaluate(() => window.__hh.theme)).toBe("sunshower");
    await page.locator('[data-menu="back"]').tap();

    await page.locator('[data-menu="settings"]').tap();
    await expect(page.locator("[data-speed]")).toHaveCount(3);
    await page.locator('[data-menu="back"]').tap();

    await page.locator('[data-menu="play"]').tap();
    await expect(menu).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__hh.model.phase)).not.toBe("idle");
    await expect(page.locator(".hh-card")).toHaveCount(3);
    await expect(page.locator(".hh-info-wall")).toBeVisible();
    await expect(page.locator("#ui")).toHaveAttribute("data-orientation", upright(page) ? "portrait" : "landscape");

    // The menu button pauses the table and Resume returns to it.
    await page.locator(".hh-menu-button").tap();
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-menu="play"]')).toContainText("Resume");
    const paused = await page.evaluate(() => window.__hh.counters.events);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.__hh.counters.events)).toBe(paused);
    await menu.locator('[data-menu="play"]').tap();
    await expect(menu).toBeHidden();
  });

  test("a hand is played from deal to result with taps and flicks, then the next hand starts", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await page.goto("/?seed=2027&" + FAST);
    await ready(page);
    expect(await page.evaluate(() => window.__hh.seed)).toBe(2027);

    const done = await playHandByTouch(page, cdp);
    expect(done.taps + done.flicks, "discards were made by touch").toBeGreaterThan(3);
    expect(done.taps).toBeGreaterThan(0);
    expect(done.flicks).toBeGreaterThan(0);
    expect(done.maxDrawCalls).toBeGreaterThan(0);
    expect(done.maxDrawCalls).toBeLessThan(100);

    // The result: who won or a drawn hand, the tally for four seats, and the way on.
    const result = page.locator(".hh-result");
    await expect(result).toBeVisible();
    await expect(result.locator(".hh-title")).not.toBeEmpty();
    await expect(result.locator(".hh-tally > div")).toHaveCount(4);
    const model = await page.evaluate(() => ({ won: window.__hh.model.won !== null, tai: window.__hh.model.scored === null ? -1 : window.__hh.model.scored.tai, scores: window.__hh.model.scores }));
    if (model.won) {
      await expect(result.locator(".hh-tai")).toHaveAttribute("data-tai", String(model.tai));
      await expect(result.locator(".hh-tai i.is-lit")).toHaveCount(model.tai);
      await expect(result.locator(".hh-hand .hh-tile").first()).toBeVisible();
    }
    expect(model.scores.reduce((a: number, b: number) => a + b, 0)).toBe(0);
    for (let seat = 0; seat < 4; seat++) {
      await expect(result.locator('.hh-tally [data-seat="' + seat + '"] b')).toHaveText(String(model.scores[seat]));
    }

    await pressChoice(page, "nextHand");
    await expect(result).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__hh.model.hand)).toBe(1);
    await waiting(page);
    expect((await ask(page)).context).not.toBe("handEnd");
  });

  test("a whole round is played through to the final scores", async ({ page }) => {
    await page.goto("/?seed=7&speed=40&scale=0.5");
    await ready(page);
    let hands = 0;
    for (let guard = 0; guard < 4000; guard++) {
      await waiting(page);
      const state = await ask(page);
      if (state.context === "handEnd") {
        hands++;
        expect(await page.evaluate(() => window.__hh.counters.drawCalls)).toBeLessThan(100);
        await pressChoice(page, "nextHand");
        await page.waitForFunction((hand) => window.__hh.model.hand !== hand || window.__hh.model.phase === "gameEnd", state.hand, { timeout: 60000 });
        if (await page.evaluate(() => window.__hh.model.phase === "gameEnd")) break;
        continue;
      }
      expect(await page.evaluate(() => window.__hh.step())).toBe(true);
    }
    expect(hands).toBeGreaterThanOrEqual(4);
    await expect.poll(() => page.evaluate(() => window.__hh.settled && window.__hh.model.phase)).toBe("gameEnd");
    const result = page.locator(".hh-result");
    await expect(result).toContainText("Final scores");
    await expect(result.locator('[data-choice="nextHand"]')).toHaveCount(0);
    const again = result.locator('[data-choice="playAgain"]');
    await expect(again).toBeVisible();
    await again.tap();
    await expect.poll(() => page.evaluate(() => window.__hh.model.hand + ":" + window.__hh.model.scores.join(","))).toBe("0:0,0,0,0");
    await expect(result).toBeHidden();
  });

  test("scene=claim offers the claim buttons, and only then", async ({ page }) => {
    await page.goto("/?scene=claim&" + FAST);
    await ready(page);
    expect(await page.evaluate(() => window.__hh.scene)).toBe("claim");
    // While the deal plays out nothing is asked, so there is nothing to press.
    await expect(page.locator(".hh-actions .hh-chip")).toHaveCount(0);
    await waiting(page);
    const chips = page.locator(".hh-actions .hh-chip");
    await expect(chips).toHaveCount(4);
    expect(await chips.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-kind")))).toEqual(["pong", "chow", "chow", "pass"]);
    const handTop = await page.evaluate(() => Math.min(...window.__hh.model.seats[0].concealed.map((tile) => (window.__hh.tileRect(tile.id) as number[])[1])));
    for (let i = 0; i < 4; i++) {
      const box = await settledBox(chips.nth(i));
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size(page).width);
      expect(box.y + box.height, "the buttons sit above the hand").toBeLessThanOrEqual(handTop);
    }
    // Each chow shows its three tiles.
    await expect(chips.nth(1).locator(".hh-tile")).toHaveCount(3);
    await expect(chips.nth(2).locator(".hh-tile")).toHaveCount(3);

    await pressChoice(page, "pong");
    await expect.poll(() => page.evaluate(() => window.__hh.model.seats[0].melds.length)).toBe(1);
    await waiting(page);
    // After a pong the player must discard: tiles to tap, no buttons.
    await expect(chips).toHaveCount(0);
    const state = await ask(page);
    expect(state.context).toBe("turn");
    expect(state.others).toBe(0);
    expect(state.discards).toBe(11);
    // The claimed tile left the river for the player's melds: three discards lie there, not four.
    expect(await page.evaluate(() => window.__hh.model.river.length)).toBe(3);
  });

  test("scene=win offers Win and shows the tally", async ({ page }) => {
    await page.goto("/?scene=win&" + FAST);
    await ready(page);
    await waiting(page);
    await expect(page.locator(".hh-actions .hh-chip")).toHaveCount(1);
    await pressChoice(page, "win");
    const result = page.locator(".hh-result");
    await expect(result).toBeVisible();
    await expect(result.locator(".hh-title")).toHaveText("You win");
    const scored = await page.evaluate(() => window.__hh.model.scored);
    expect(scored).not.toBeNull();
    await expect(result.locator(".hh-tai i.is-lit")).toHaveCount(scored!.tai);
    await expect(result.locator(".hh-items li")).toHaveCount(scored!.items.length);
    await expect(result.locator('.hh-tally [data-seat="0"] b')).toHaveText(String(scored!.scores[0]));
    await expect(result.locator('[data-choice="nextHand"]')).toBeVisible();
  });

  test("scene=deal and seed= reproduce a hand", async ({ page }) => {
    const hand = async (): Promise<string> => {
      await ready(page);
      await waiting(page);
      return page.evaluate(() => window.__hh.model.seats[0].concealed.map((tile) => tile.id + ":" + tile.kind).join(" "));
    };
    await page.goto("/?scene=deal&" + FAST);
    const fromScene = await hand();
    expect(fromScene.split(" ")).toHaveLength(14);
    expect(await page.evaluate(() => window.__hh.seed)).toBe(2027);
    await page.goto("/?seed=2027&" + FAST);
    expect(await hand()).toBe(fromScene);
    await page.goto("/?seed=2028&" + FAST);
    expect(await hand()).not.toBe(fromScene);
  });

  test("window.__hh exposes state, seed, step and the counters", async ({ page }) => {
    await page.goto("/?seed=11&" + FAST);
    await ready(page);
    await waiting(page);
    const before = await page.evaluate(() => ({
      seed: window.__hh.seed,
      step: window.__hh.state === null ? "" : window.__hh.state.step,
      events: window.__hh.counters.events,
      keys: Object.keys(window.__hh.counters),
    }));
    expect(before.seed).toBe(11);
    expect(before.step).toBe("awaitTurn");
    expect(before.keys).toEqual(expect.arrayContaining(["fps", "drawCalls", "triangles", "events"]));
    expect(await page.evaluate(() => window.__hh.step())).toBe(true);
    await page.waitForFunction((events) => window.__hh.counters.events > events, before.events);
    await page.waitForFunction(() => window.__hh.counters.fps > 0, null, { timeout: 20000 });
    const counters = await page.evaluate(() => ({ ...window.__hh.counters }));
    expect(counters.drawCalls).toBeGreaterThan(0);
    expect(counters.drawCalls).toBeLessThan(100);
    // 148 tiles of one mesh: the set alone is tens of thousands of triangles in one call.
    expect(counters.triangles).toBeGreaterThan(148 * 100);
    expect(counters.pixelRatio).toBeLessThanOrEqual(2);
  });

  test("the seat winds stay put for a whole hand, and the player is East in every scene", async ({ page }) => {
    const winds = (): Promise<string[]> =>
      page.evaluate(() => [0, 1, 2, 3].map((seat) => (document.querySelector('.hh-seat[data-seat="' + seat + '"] .hh-wind') as HTMLElement).getAttribute("data-wind") || ""));
    for (const scene of ["deal", "claim", "win"]) {
      await page.goto("/?scene=" + scene + "&" + FAST);
      await ready(page);
      await waiting(page);
      expect(await winds(), scene).toEqual(["E", "S", "W", "N"]);
    }
    // Through a whole hand the labels never move, whoever is on turn.
    await page.goto("/?seed=11&speed=40&scale=0.5");
    await ready(page);
    await waiting(page);
    const first = await winds();
    const dealer = await page.evaluate(() => window.__hh.model.dealer);
    expect(first[dealer]).toBe("E");
    expect(first.slice().sort()).toEqual(["E", "N", "S", "W"]);
    let turns = 0;
    for (let guard = 0; guard < 300; guard++) {
      await waiting(page);
      expect(await winds(), "turn " + turns).toEqual(first);
      if ((await ask(page)).context === "handEnd") break;
      expect(await page.evaluate(() => window.__hh.step())).toBe(true);
      await page.waitForFunction(() => !window.__hh.waiting || window.__hh.model.ended !== null, null, { timeout: 30000 });
      turns++;
    }
    expect(turns).toBeGreaterThan(3);
    // With the result up the hand is still the same hand, so the winds are still the same.
    await expect(page.locator(".hh-result")).toBeVisible();
    expect(await winds()).toEqual(first);
    // They move only when the next hand starts, and then they follow its dealer.
    await pressChoice(page, "nextHand");
    await expect.poll(() => page.evaluate(() => window.__hh.model.hand)).toBe(1);
    const next = await winds();
    expect(next[await page.evaluate(() => window.__hh.model.dealer)]).toBe("E");
  });

  test("the selected tile is shown larger above the hand, and the hand never leaves the screen", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await page.goto("/?scene=deal&" + FAST);
    await ready(page);
    await waiting(page);
    const view = size(page);
    const ids = await page.evaluate(() => window.__hh.model.seats[0].concealed.map((tile) => tile.id));
    expect(ids).toHaveLength(14);
    const rects = await page.evaluate(() => window.__hh.model.seats[0].concealed.map((tile) => window.__hh.tileRect(tile.id) as number[]));
    for (const rect of rects) {
      expect(rect[0], "left edge").toBeGreaterThanOrEqual(0);
      expect(rect[2], "right edge").toBeLessThanOrEqual(view.width);
      expect(rect[3], "bottom edge").toBeLessThanOrEqual(view.height);
      expect(rect[3] - rect[1], "taller than wide").toBeGreaterThan(rect[2] - rect[0]);
    }
    // A hand tile is a real touch target in both orientations. Upright it is two rows of seven.
    const width = rects[0][2] - rects[0][0];
    expect(width).toBeGreaterThanOrEqual(upright(page) ? 48 : 40);
    const handTop = Math.min(...rects.map((rect) => rect[1]));
    const rowTops = new Set(rects.map((rect) => Math.round(rect[1] / 4)));
    expect(rowTops.size).toBe(upright(page) ? 2 : 1);
    if (upright(page)) {
      expect(rects.filter((rect) => rect[1] < handTop + 10)).toHaveLength(7);
      // No tile lies on another.
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i];
          const b = rects[j];
          const apart = a[2] <= b[0] + 4 || b[2] <= a[0] + 4 || a[3] <= b[1] + 4 || b[3] <= a[1] + 4;
          expect(apart, "tiles " + i + " and " + j).toBe(true);
        }
      }
    }
    // The first, a middle and the last tile: each is shown larger and whole, above its place in the row.
    for (const index of [0, 6, 13]) {
      const rest = rects[index];
      await tapAt(cdp, (rest[0] + rest[2]) / 2, (rest[1] + rest[3]) / 2);
      await expect.poll(() => page.evaluate(() => window.__hh.selected)).toBe(ids[index]);
      const shown = (await page.evaluate((id) => window.__hh.tileRect(id), ids[index])) as number[];
      expect(shown[0]).toBeGreaterThanOrEqual(0);
      expect(shown[2]).toBeLessThanOrEqual(view.width);
      expect(shown[1]).toBeLessThan(rest[1]);
      expect(shown[2] - shown[0]).toBeGreaterThan((rest[2] - rest[0]) * 1.08);
      if (upright(page)) {
        expect(shown[2] - shown[0], "half as large again").toBeGreaterThan((rest[2] - rest[0]) * 1.35);
        expect(shown[3], "above the whole hand").toBeLessThanOrEqual(handTop + 2);
      }
    }
    // A tap away from the hand puts the tile back.
    await tapAt(cdp, view.width / 2, view.height * 0.45);
    await expect.poll(() => page.evaluate(() => window.__hh.selected)).toBe(-1);
    expect(await page.evaluate(() => window.__hh.model.seats[0].concealed.length)).toBe(14);
  });

  test("every page can be reached by its address", async ({ page }) => {
    // ?screen=loading holds the boot screen.
    await page.goto("/?screen=loading");
    await ready(page);
    await expect(page.locator("#boot")).toBeVisible();
    await expect(page.locator("#boot svg path")).toHaveCount(2);

    await page.goto("/?screen=menu&" + FAST);
    await ready(page);
    await expect(page.locator("#boot")).toHaveCount(0);
    await expect(page.locator(".hh-menu")).toHaveAttribute("data-page", "main");
    await expect(page.locator('[data-menu="play"]')).toContainText("Play");

    await page.goto("/?screen=settings&" + FAST);
    await ready(page);
    await expect(page.locator(".hh-menu")).toHaveAttribute("data-page", "settings");
    await expect(page.locator("[data-speed]")).toHaveCount(3);

    await page.goto("/?screen=theme&" + FAST);
    await ready(page);
    await expect(page.locator(".hh-menu")).toHaveAttribute("data-page", "theme");
    await expect(page.locator(".hh-menu [data-theme]")).toHaveCount(2);

    // The menu over a game in progress: the pause menu.
    await page.goto("/?scene=deal&screen=menu&" + FAST);
    await ready(page);
    await expect(page.locator('[data-menu="play"]')).toContainText("Resume");

    await page.goto("/?screen=results&" + FAST);
    await ready(page);
    const result = page.locator(".hh-result");
    await expect(result).toBeVisible();
    await expect(result.locator(".hh-title")).toHaveText("You win");
    await expect(result.locator('[data-choice="nextHand"]')).toBeVisible();
    // The result fits the screen.
    const view = size(page);
    for (const selector of [".hh-title", ".hh-hand", ".hh-tally", '[data-choice="nextHand"]']) {
      const box = await settledBox(result.locator(selector));
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(view.width);
      expect(box.y, selector).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, selector).toBeLessThanOrEqual(view.height);
    }
  });

  test("the layout keeps inside the screen in this orientation", async ({ page }) => {
    await page.goto("/?scene=claim&" + FAST);
    await ready(page);
    await waiting(page);
    const view = size(page);
    await expect(page.locator(".hh-rotate")).toHaveCount(0);
    // Every piece of HUD is inside the viewport.
    for (const selector of [".hh-info", ".hh-menu-button", ".hh-seat-self .hh-seat-label", ".hh-actions"]) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.x, selector).toBeGreaterThanOrEqual(0);
      expect(box!.y, selector).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, selector).toBeLessThanOrEqual(view.width);
      expect(box!.y + box!.height, selector).toBeLessThanOrEqual(view.height);
    }
    // Opponents are cards at the top, the left and the right, each with its label, all on screen.
    const cards: { [side: string]: { x: number; y: number; width: number; height: number } } = {};
    for (const side of ["across", "left", "right"]) {
      // A card dips when its seat discards; measure it at rest.
      const card = await settledBox(page.locator(".hh-seat-" + side + " .hh-card"));
      const label = await page.locator(".hh-seat-" + side + " .hh-seat-label").boundingBox();
      for (const box of [card, label]) {
        expect(box, side).not.toBeNull();
        expect(box!.x, side).toBeGreaterThanOrEqual(0);
        expect(box!.y, side).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, side).toBeLessThanOrEqual(view.width);
        expect(box!.y + box!.height, side).toBeLessThanOrEqual(view.height);
      }
      expect(card!.width * 4).toBeCloseTo(card!.height * 3, 0);
      cards[side] = card!;
    }
    expect(Math.abs(cards.across.x + cards.across.width / 2 - view.width / 2)).toBeLessThan(3);
    expect(cards.left.x + cards.left.width).toBeLessThan(view.width / 2);
    expect(cards.right.x).toBeGreaterThan(view.width / 2);
    expect(cards.across.y).toBeLessThan(cards.left.y);
    // Each opponent's card says how many tiles it holds; the hands themselves are not drawn.
    expect(await page.locator(".hh-count").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-count")))).toEqual(["13", "13", "13"]);
    // The HUD is one hairline of text at the top.
    const info = await page.locator(".hh-info").boundingBox();
    expect(info!.y + info!.height).toBeLessThan(40);
    // The river is in the middle: every discard lies between the across card and the hand.
    const river = await page.evaluate(() => window.__hh.model.river.map((entry) => window.__hh.tileRect(entry.tile.id) as number[]));
    expect(river).toHaveLength(4);
    const hand = await page.evaluate(() => window.__hh.model.seats[0].concealed.map((tile) => window.__hh.tileRect(tile.id) as number[]));
    const handTop = Math.min(...hand.map((rect) => rect[1]));
    for (const rect of river) {
      expect(rect[0]).toBeGreaterThanOrEqual(0);
      expect(rect[2]).toBeLessThanOrEqual(view.width);
      expect(rect[1]).toBeGreaterThan(cards.across.y);
      expect(rect[3]).toBeLessThan(handTop);
      expect(rect[2] - rect[0], "a discard is readable").toBeGreaterThanOrEqual(18);
    }
    // No text under 14 px.
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const node of Array.from(document.querySelectorAll("#ui *"))) {
        if (node.children.length > 0 || (node.textContent || "").trim() === "") continue;
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") continue;
        if (parseFloat(style.fontSize) < 14) out.push(node.className + " " + style.fontSize);
      }
      return out;
    });
    expect(small).toEqual([]);
  });
});
