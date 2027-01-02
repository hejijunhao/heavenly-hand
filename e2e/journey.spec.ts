import { expect, test } from "@playwright/test";
import type { CDPSession, Locator, Page } from "@playwright/test";

// The journey: a phone in landscape, 844 x 390, touch only.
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

/** A finger goes down on a point, moves up and lifts. */
async function flickUp(cdp: CDPSession, x: number, y: number): Promise<void> {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x, y: y }] });
  for (const rise of [12, 28, 46, 64]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 2, y: y - rise }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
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
  expect(box.x + box.width).toBeLessThanOrEqual(844);
  expect(box.y + box.height).toBeLessThanOrEqual(390);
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
        await page.touchscreen.tap(at.x, at.y);
        await expect.poll(() => page.evaluate(() => window.__hh.selected)).toBe(id);
        const lifted = await centreOf(page, id);
        expect(lifted.y, "a selected tile lifts").toBeLessThan(at.y - 4);
        await page.touchscreen.tap(lifted.x, lifted.y);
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

test.describe("Heavenly Hand at 844 x 390, touch", () => {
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
    for (let i = 0; i < 4; i++) {
      const box = await settledBox(chips.nth(i));
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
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

  test("in portrait the player gets a rotate hint and the table waits", async ({ page }) => {
    await page.goto("/?seed=11&" + FAST);
    await ready(page);
    const hint = page.locator(".hh-rotate");
    await expect(hint).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(hint).toBeVisible();
    await expect(hint).toContainText("Turn your phone sideways");
    const box = await hint.boundingBox();
    expect(box!.width).toBe(390);
    expect(box!.height).toBe(844);
    await page.waitForTimeout(300);
    const events = await page.evaluate(() => window.__hh.counters.events);
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.__hh.counters.events), "nothing plays while the hint is up").toBe(events);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(hint).toBeHidden();
    await waiting(page);
  });

  test("the layout keeps inside the safe area", async ({ page }) => {
    await page.goto("/?scene=claim&" + FAST);
    await ready(page);
    await waiting(page);
    // Every piece of HUD is inside the viewport, and the hand sits above its bottom edge.
    for (const selector of [".hh-info", ".hh-menu-button", ".hh-seat-across", ".hh-seat-left", ".hh-seat-right", ".hh-seat-self", ".hh-actions"]) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.x, selector).toBeGreaterThanOrEqual(0);
      expect(box!.y, selector).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, selector).toBeLessThanOrEqual(844);
      expect(box!.y + box!.height, selector).toBeLessThanOrEqual(390);
    }
    const rects = await page.evaluate(() => window.__hh.model.seats[0].concealed.map((tile) => window.__hh.tileRect(tile.id)));
    for (const rect of rects) {
      expect(rect).not.toBeNull();
      expect(rect![0]).toBeGreaterThanOrEqual(0);
      expect(rect![2]).toBeLessThanOrEqual(844);
      expect(rect![3]).toBeLessThanOrEqual(390);
      expect(rect![2] - rect![0], "a hand tile is a touch target").toBeGreaterThanOrEqual(40);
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
