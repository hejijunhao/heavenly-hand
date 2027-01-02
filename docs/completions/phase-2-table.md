# Phase 2 completion: the play space and a playable hand (M2)

Branch `feat/m2-table`. Plan: [`docs/plans/m2-table-plan.md`](../plans/m2-table-plan.md). Acceptance criteria: "M2 acceptance" in [`docs/v1-spec.md`](../v1-spec.md).

M2 was built in two passes. The first was a literal teak-and-felt table, landscape only. Phil reviewed its screens on 2 Jan 2027 and asked for two changes of direction and three fixes. The second pass is what this document describes: **no table, an abstract centre; portrait first, landscape supported.** Section 5 records what the review changed and what each fix was, and ends with Nova's follow-up: the build targets added to the docs, and the portrait hand made twice as large.

**Status of the screens.** The first-pass screens were reviewed ("looks acceptable"). The reworked screens were announced with `SCREEN READY` and have had no polish since; they are waiting for Phil's review. So is the two-row portrait hand from the follow-up (`portrait-hand-two-rows`). The polish pass toward the FF targets has not been started. No PR is open.

---

## 1. What was built

| Area | Where | What it does |
| --- | --- | --- |
| App shell | `index.html`, `src/app/` | Boot screen, URL parameters, settings in local storage, the frame loop. `session.ts` is the only client code that calls core: it holds core's state and hands everything else seat 0's view |
| Table model | `src/table/model.ts` | The client's picture of the game from seat 0's view: hands, melds, bonus tiles, the river, wall count, dealer, scores, the open request, the result. No rules |
| Pacing | `src/table/pacer.ts`, `config/feel.json` | Releases events one at a time with a hold after each, so AI turns can be followed. Pause, speed, drain |
| Choices | `src/table/choices.ts` | Turns the open request's options into buttons and tappable tiles. What is sent back is always one of core's own option objects |
| Layout | `src/render/layout.ts`, `config/layout.json` | Pure arithmetic from the model to a pose per tile. Two layouts of one shape, portrait and landscape; the aspect ratio picks. A river in the middle, a zone per seat for melds and bonus tiles, the hand on a rail |
| Camera | `src/render/camera.ts` | Fits the play space and the portrait cards into the room the hand leaves, inside the safe area. Places the hand rail and sizes its tiles to a set width on screen |
| Tiles | `src/render/tiles.ts` | All 148 as one `InstancedMesh` of a rounded box, one draw call, with one more instanced mesh for contact shadows. A small shader: atlas face and back, two-tone edge, the shared light rig, an edge glow. Eased moves between poses |
| Atlas interface | `src/theme/atlas.ts`, `config/tilesets/` | `uv(kind)`, `backUv(name)`, `blankUv()` for the renderer; `sprite(kind, width)` for the UI. New tile art is a new image and a new layout file |
| Ground and centre | `src/render/backdrop.ts` | One unlit plane: a colour wash, dapples of light, and the soft disc where the discards lie |
| Light rig | `src/render/lighting.ts`, `environment.ts` | Sun, sky-over-ground fill, one lamp, a fresnel rim, and a blurred environment image drawn from theme numbers for the gloss. No clearcoat, no shadow map |
| Rain | `src/render/rain.ts` | One `Points` object: falling beads that end in a splash ring. One draw call |
| Input | `src/input/` | Tap to select, tap again or flick up to discard. The gesture classifier is pure |
| UI | `src/ui/` | DOM above the canvas: the HUD line, portrait cards with wind, name, score and tile count, action buttons with tile faces on them, the result and tally, the menu (Play, Settings, Theme). No three.js, nothing from the scene |
| Themes | `config/themes/`, `src/theme/` | Sunshower (default) and Storm Lantern as data: light rig, environment, ground, centre, rain, UI colours and fonts, portraits. Switching changes no code and reloads nothing |
| Scenes and pages | `config/scenes.json`, `src/app/params.ts` | `?scene=deal`, `claim`, `win`, `?seed=`, and `?screen=` for every page |
| Debug | `src/app/debug.ts` | `window.__hh`: state, seed, step, counters, the model, where a tile is on screen |
| Assets | `assets/`, `scripts/build-assets.ts` | The placeholder tile atlas (46 faces, two backs, a blank), five portrait crops, four font families, six CJK outlines. All rebuilt by `pnpm assets` from sources in the repo |
| Proof | `e2e/journey.spec.ts`, `scripts/budget.ts`, `tests/` | The journey in both orientations; the budget report; Vitest suites for everything that is not pixels |

`src/core/` was not changed in M2.

### Try it

```
pnpm dev                      http://127.0.0.1:5173
pnpm build && pnpm preview    http://127.0.0.1:4173
```

Upright or sideways. Tap a tile to lift it out of the hand and see it larger; tap it again, or flick it up, to discard.

---

## 2. Pages, and the address of each

Every page that exists can be reached by address, in both 390 x 844 and 844 x 390. On a machine with no GPU add `&scale=1` so the resolution is not scaled down.

| Page | Address | Exists |
| --- | --- | --- |
| Boot, loading | `/?screen=loading` (holds it) | Yes. 天胡, the wordmark and a hairline. It is up from first paint until the first theme is loaded |
| Menu | `/?screen=menu`, or `/` | Yes: Play, Settings, Theme |
| Settings | `/?screen=settings` | Yes: pace (Relaxed, Normal, Fast), and in a game New game and the seed. Sound, haptics and reduced motion are M3 |
| Theme | `/?screen=theme` | Yes: Sunshower, Storm Lantern |
| Pause menu over a game | `/?scene=deal&screen=menu` | Yes: the same menu, with Resume |
| Deal | `/?scene=deal` | Yes. The player's thirteen tiles arrive, bonus tiles are set aside, and it stops on the first turn |
| Mid-hand | `/?seed=11&auto=16` | Yes |
| Claim prompt | `/?scene=claim` | Yes: Pong, two Chows with their tiles, Pass |
| Win offered | `/?scene=win` | Yes: the Win button on the player's turn |
| Result at the end of a hand | `/?screen=results` | Yes: who won and how, the hand, tai marks, the tai items, the tally, Next hand |
| Result of a drawn hand | by play only | Yes, the same page with "Drawn hand" |
| Final scores at the end of the round | `/?screen=final&speed=20` | Yes: the result page with the final scores and Play again. It plays a whole round to get there |
| Storm Lantern, any of the above | add `&theme=storm-lantern` | Yes |
| Green tile backs | add `&back=green` | Yes, for the open question on back colour |
| Selected tile, shown larger | tap a tile in `/?scene=deal` | Yes, but it needs a tap: no address |
| Rotate hint | | Removed: the game plays either way up |
| Claim and win callouts (碰 PONG and the rest) | | Not yet: M3 |
| Win cinematic | | Not yet: M3 |
| Title screen apart from the menu | | Not planned for v1: the menu over the live scene is the title |
| Any other page (accounts, shop, collection, story) | | Out of scope for v1 |

---

## 3. Decisions

Each is in `docs/v1-spec.md` (marked *M2*), and each is data or a small isolated piece of code.

| Topic | Decision | Why |
| --- | --- | --- |
| One river | Every discard goes into the middle in the order thrown, whoever threw it. The last one is marked | A Singapore table has one pool. One grid is what lets a discard be about 30 px wide in portrait. **Who threw a tile is not shown once it has landed: for Phil** |
| Wall and opponents' hands | Implied, not drawn. Wall count in the HUD, tile count on each card. An opponent's tile appears from its card | "Walls minimal or implied" |
| Face-up tiles | All read upright to the player | Readability |
| The hand rail | A plane a fixed short distance in front of the camera, with its tiles scaled to a set size on screen | So the size of a hand tile is chosen in pixels, whatever the scale of the play space |
| Two rows in portrait | The upright hand is two rows of seven, in hand order left to right, top row then bottom; the drawn tile stands apart at the end of the bottom row; a short hand uses the bottom row only | Seven across 390 px is 52 px a tile, twice what fourteen across gives. **A run can be split across the rows: for Phil** |
| Selecting | Portrait: the tile leaves its row and is shown half as large again above the whole hand. Landscape: it lifts in place, a little larger. The row does not close up under it. A second tap on the enlarged tile or on its place in the row discards | Phil's direction; and a tile should not jump away from the finger |
| Cards placed by the scene | The UI is handed the screen position of each seat; it does not decide it | So a tile appears from the card it belongs to, in any orientation |
| Fonts through the FontFace API | Theme data names its font files; `src/ui/fonts.ts` loads them | Data-driven, and it is the only way text rendered on kamino-dev (section 8) |
| No CJK font | The six characters the UI shows are drawn from outlines in `assets/ui/glyphs.json` | A megabyte saved; works offline |
| Scenes as data | An explicit wall and scripted intents, like a golden scenario, with opponents answered by `suggestIntent` | Exact whatever the AI tuning does later |
| The hint AI | `__hh.step()` and `?auto=` play the `balanced` profile for the player through the same path as a tap | For tests and screenshots |
| Tone mapping | Khronos Neutral | Keeps saturation; ACES does not |

---

## 4. Deviations from the plan and the spec

| What | Deviation | Why |
| --- | --- | --- |
| The table | The spec's "Sunshower teak table and felt" is gone | Phil's review. Spec, art direction, plan and `CLAUDE.md` now say so |
| Orientation | The spec's "landscape-first" and "rotate hint in portrait" are gone | Phil's review. Same documents updated |
| Tile triangles | 300 per tile, not "roughly 100 to 200" | One bevel segment (108 triangles) shows facets on the hand. Segments are tileset data. The budget that is enforced is draw calls |
| Tile back in Storm Lantern | The honey back tinted darker, not a second back image | "Tea-dark bamboo" as a tint in theme data |
| Opponents' hands at the end of a hand | Not turned over on the ground | They are not drawn at all now. The result shows the winner's hand |
| M1 config tests | Two tests in `tests/config.test.ts` now apply the "integers only" rule to the files core reads (`ai.json`, `rules/`), not to all of `config/` | The client's config has times and lengths with decimals. They never reach core |
| Jost | Shipped as two static weights | The variable build failed to load in Chromium |
| `config/table.json`, `assets/tables/`, `src/render/table.ts` | Built in the first pass, removed in the second | No table |

---

## 5. The screen review, and what it changed

Phil, verbatim: "looks acceptable. we can always refine the aesthetics later on but that's fine. i think we could maybe abstract it even more in terms of it not actually having to look like a table. it could just be a space in the centre. also i think it's going to be quite important for us to think about having a portrait vertical mode screen so that the game doesn't have to be played in landscape"

| Asked | Done |
| --- | --- |
| Abstract centre | The table mesh, its shader and its textures are removed. The ground is one plane with a soft disc where the discards lie. Rain and backdrop kept. Draw calls went from 5 to 4 |
| Portrait first, landscape supported | `config/layout.json` has a `portrait` and a `landscape` layout of one shape. Portrait at 390 x 844: hand full width (first at about 27 px a tile in one row; now 52 px in two rows, see the follow-up below), selected tile shown larger above it, cards at top, left and right, river in the middle, one HUD line at the top, buttons above the hand. Landscape at 844 x 390 works. The rotate hint is removed. Both are safe-area aware, tested at nine sizes with and without insets |
| Every page reachable by address | Section 2 |

**The three fixes.**

1. **The hand overflowing the right edge in landscape.** I could not reproduce an overflow at exactly 844 x 390: there the hand's right edge was at 812 px. The cause of the risk is real, though. A tile off to the side of the view shows its edge face, so a hand is wider on screen than its slots add up to (about 13 px each side at 844 wide), and the rail was sized from the slots alone with a 14 px margin. On a narrower window, or with a safe-area inset, that margin is not enough. The rail is now measured as it is drawn, thickness and tilt included, and shrunk until it is inside the safe area. `tests/layout.test.ts` checks a full hand of fourteen at nine phone sizes; the journey checks it on screen in both orientations.
2. **Seat winds changing within the same hand.** No event moves the dealer within a hand: the model's dealer is set once, by `handStarted`, and the labels are derived from it. What differed between screenshots was the scene. The claim scene was a different game from the deal and win scenes and was dealt by the seat on the left, so the player was South there and East in the other two, and all three say "Hand 1". All three scenes now have the player as East. Pinned three ways: the model's dealer is fixed between two `handStarted` events across every test stream (`tests/table-model.test.ts`); every scene deals from seat 0 (`tests/session.test.ts`); and the journey reads the four wind labels on every turn of a whole hand, with the result up, and after the next hand starts. If a change was seen inside one continuous hand, I have not found it and would need the screenshot.
3. **A lower, more cinematic camera.** 48 degrees below the horizontal in portrait and 44 in landscape, from 52. It is config.

**Nova's follow-up (2 Jan 2027).**

| Asked | Done |
| --- | --- |
| Add the FF screen concepts as the v1 build targets | The eight images are in `docs/art/targets/`. `docs/art-direction.md` section 9 names them the v1 build targets, says what they set (the jade-gold centre pool, the hairline HUD, portrait opponent cards, lacquer and gold-hairline buttons), and states that the polish pass toward them is later and not part of this change. It also lists nine places where the targets and the older sections of the art direction disagree (gold and dark ground against "no gold" and "will not go dark", panels against "no panels", tile racks, loose discards, a one-row hand, a tile sets page), for Phil to rule on before that pass |
| Do not start the polish pass | Not started. No colour, material, font or UI style was changed |
| Portrait hand tiles as large as the width allows | Two rows of seven. At 390 x 844 a hand tile is **52.2 CSS px wide, up from 26.7**. The width would allow 53.0 (seven tiles, the gap before the drawn tile, 3 px margins); 52.2 is what 18 percent of the height allows, which is the other limit and the one that binds by a pixel. Tap-to-lift is kept: the tile leaves its row and is shown 1.5 times the size above the hand. Landscape is unchanged: one row at 52 px |

What the larger hand costs, measured: the play space gives up height to the second row and to the room the enlarged tile needs, so a discard in the river is 26 to 29 px wide at 390 x 844 where it was 27 to 31. The portrait camera went from 54 degrees in config (the documents said 50) to 48 to win most of that back. On a 360 x 640 phone a hand tile is 39 px and a discard 19 to 21.

The overlap option was measured and not used: overlapping neighbours by a tenth in one row gives 30 px, a gain of 3, and covers the edge of every face.

---

## 6. Test results

Run on kamino-dev on 2 Jan 2027, on the last commit of the branch.

| Check | Result |
| --- | --- |
| `pnpm typecheck` | Pass (core alone, then everything) |
| `pnpm test` | **462 passed, 0 failed, 0 skipped**, 27 files, about 45 s. 369 of them are M1's; 93 are new, in eight new files |
| `pnpm build` | Pass. `dist/` is 15 files. The script is 649 kB, 172 kB gzipped |
| `pnpm build:core` | Pass. 46.3 kB, 13.3 kB gzipped, unchanged from M1 |
| `pnpm e2e` | **22 passed, 0 failed**: the same 11 tests at 390 x 844 and at 844 x 390, one worker, one browser. 6.5 minutes on the last run, with the box under heavy load from other users; 2.3 minutes when it was quiet |
| `pnpm budget` | Pass. Initial download **390 KB** gzipped against a limit of 1,536 KB (the whole build is 474 KB). **4 draw calls** per frame in every state measured: menu, through a hand, result, claim buttons, both themes, both orientations. 44,698 triangles |
| GitHub CI | **Not run.** The workflow runs on pull requests and on master, and no PR is open. It gains a `journey` job (Playwright and the budget report) that has never run on GitHub; it is to be confirmed with `gh pr checks` when the PR opens |

Nothing is skipped and nothing is failing.

What the new Vitest suites cover:

| File | Covers |
| --- | --- |
| `table-model.test.ts` | Every golden scenario and ten seeded games replayed through seat 0's view: each tile in at most one place, hand sizes, no face the view did not show, no opponent tile learned early, wall count, dealer, scores, the open request, the river, winds fixed within a hand, a pong becoming a kong |
| `layout.test.ts` | In both orientations: zones and river apart; after every event of 24 streams and at every hand end of 40 more games, every tile in play shown, none on another, all inside the play space, river within capacity, rail slots apart and centred. The camera fit at nine phone sizes: play space and cards inside the rectangle, a full hand inside the safe area on every side, the rail nearer than the play space, tiles taller than wide |
| `pacer.test.ts` | Holds from config by whose event it is, the short hold before a decision, order, pause, speed, drain, clear |
| `choices.test.ts` | Over 300 real requests: every option maps to exactly one button or tile, and pressing it returns that same object |
| `session.test.ts` | Same seed, same view stream; only seat 0's view reaches the client; a whole round to `gameEnded`; rejection keeps the request; the three scenes do what they say and are the same every time |
| `themes.test.ts` | The atlas: all 46 kinds, cells inside the image and apart, UVs distinct, sprites, a swapped layout. Themes: same shape, well-formed colours, every named asset exists and is bundled, no table. Opponents and portrait files |
| `gestures.test.ts` | Tap, flick, slow drag, sideways, wander-and-return |
| `architecture.test.ts` | Who may import what: three.js only in `src/render/`, the UI imports nothing from the scene, only `src/app/session.ts` calls core's engine, the pure modules touch no DOM, no absolute URLs |

The journey (`e2e/journey.spec.ts`), each test at 390 x 844 and at 844 x 390: the menu and a theme switch with no reload; a hand played from deal to result with real taps and flicks, then the next hand; a whole round to the final scores and Play again; the claim scene; the win scene; seed and scene reproducing a hand; `window.__hh`; the seat winds through a hand; the selected tile and the hand on screen; every page by its address; the layout inside the screen.

---

## 7. M2 acceptance, line by line

| Criterion | Met by |
| --- | --- |
| A hand from deal to result, then a full round, by touch only, at 390 x 844 and 844 x 390 | Journey: "a hand is played from deal to result with taps and flicks" and "a whole round is played through", both orientations. In the round test the discards after the first hand are sent with `__hh.step()`; Next hand and Play again are tapped |
| Tap selects and shows the tile larger; tap again or flick up discards. Claim buttons only when core offers, 48 px or more | Journey: taps and flicks alternate; the button count is compared with the request's options on every turn; every button's settled box is measured. `choices.test.ts`, `gestures.test.ts` |
| All 148 tiles as one `InstancedMesh` from one face atlas; rounded, glossy, readable | `src/render/tiles.ts`. Journey: four draw calls, over 14,800 triangles in them. Readability is for the screen review |
| The Sunshower play space with light rain, no table; Theme switches to Storm Lantern by data only | `src/render/backdrop.ts`, `rain.ts`. Journey: theme switch, no reload. `themes.test.ts`: same shape |
| Three opponents as portrait cards; melds, discards, bonus tiles, wall count, seat winds and tai readable | Journey: three cards at top, left and right with 3:4 boxes; wall in the HUD; wind labels; tai marks and items in the result. Readability is for the screen review |
| The renderer consumes seat 0's view and holds no rules | `architecture.test.ts`; `session.test.ts` "shows the player only seat 0's view" |
| Portrait first, landscape supported, safe areas, no rotate hint | `layout.test.ts` camera fit at nine sizes; journey "the layout keeps inside the screen" in both |
| `window.__hh` and the three scenes; `?seed=` reproduces a hand | Journey: four tests |
| The journey plays a hand to completion in both orientations, single worker | `playwright.config.ts`: `workers: 1`, two projects |
| Draw calls under 100, initial download 1.5 MB or less, reported by a script | `pnpm budget` |
| Play, Settings and Theme exist. Nothing else does | Journey: exactly three menu entries |
| Each screen announced with `SCREEN READY` and reviewed before work continued on it | Announced: `table` (first pass, reviewed), then `portrait-table`, `landscape-table`, `portrait-claim`, `portrait-selected-tile`, `results`, `menu-settings-theme`, `loading` (second pass, **awaiting review**). No polish after either announcement |

---

## 8. Known gaps

1. **The reworked screens have not been reviewed.** They were built to function and then left alone.
2. **Frame rate is unmeasured.** kamino-dev renders WebGL in software (15 to 55 fps depending on resolution). 60 fps on a mid-range Android phone is Phil's and Nova's check. Adaptive resolution exists and is untested on a real device.
3. **Who threw a discard is not shown** once it is in the river.
4. **Opponents' hands are never shown**, including at the end of a hand.
5. **The placeholder tile faces.** Thirty of the 46 are the generator's primitives arranged by count. None is polished and none is final.
6. **The boot wordmark uses a system serif**, because it shows before any font has loaded. The 天胡 mark is drawn from outlines and always shows.
7. **kamino-dev has no system fonts and no Chromium system libraries.** Two consequences. First, CSS `@font-face` loads fail there while the FontFace API works, which is why fonts are loaded through the API; in a normal browser both work. Second, the journey and the budget script need `HH_BROWSER_LIBS` pointing at a folder of unpacked libraries (README). I unpacked them into `~/.cache/heavenly-hand/chromium-libs` with `apt-get download`; nothing was installed system-wide.
8. **The CI `journey` job is unproven** until a PR exists. GitHub's runners also render in software, so its timing is a guess.
19. **kamino-dev's speed varies a great deal with its load.** The same page measured 11 and 40 frames a second a few minutes apart, and a journey run has taken from 2.3 to 6.2 minutes. The journey therefore sends its canvas touches with their own timestamps, 20 ms apart as a finger does; before that, a flick could appear to last over a second (the pause between two synthetic events was however long a frame took) and be rightly refused as too slow. The flick limit in `config/feel.json` (700 ms) was not changed.
9. **Four action buttons wrap to two rows in portrait.** They stay above the hand and inside the screen.
17. **The two-row hand splits runs.** A sequence such as 6-7-8 can end one row and start the next. The hand is still in sorted order, read like text. The FF targets show one row of small tiles; which way to go is Phil's call.
18. **The FF targets and the art direction disagree in nine places** (art-direction.md, section 9). Nothing was changed to follow either; it needs a ruling before the polish pass.
10. **A seat with four melds and five or more bonus tiles** gets more rows than its zone has room for; the rows are squeezed and overlap each other inside the zone. Not seen in any tested game.
11. **The deal is plain.** The player's tiles arrive in groups of four. Nothing is shown for the other seats.
12. **Settings is short:** pace, New game, the seed. Sound, haptics and reduced motion are M3. `prefers-reduced-motion` only switches the CSS animations off.
13. **Kai's Storm Lantern card** is his Sunshower crop regraded by a CSS filter, as the art direction says, until there is art.
14. **No real-device or WKWebView run.** The build uses relative paths and no service worker, fullscreen, orientation lock or vibration. WebGL 2 is required.
15. **Mouse and desktop** work through pointer events but are not tested.
16. **The budget's initial download** is measured for the default theme through the menu to the first hand. Storm Lantern's fonts and portraits load when it is chosen and are not in that number; they are in the whole-build number.

---

## 9. For M3

- Motion is one eased tween per tile with an arc (`src/render/tiles.ts`). Squash, tumble and hit-stop hang off the same per-tile state; the frame loop has its own clock (`src/app/game.ts`), so hit-stop and slow motion scale that clock and never reach core.
- Callouts belong in `src/ui/`. They need four more CJK outlines (碰 槓 食 吃) added to `scripts/build-assets.ts`; the generator's glyph file does not have them.
- Card reactions (dip, bounce, lean) are already CSS classes driven by events.
- The camera is fitted once per resize. A win camera is a second set of numbers in `config/layout.json` and a blend.
- Rain is one `Points` system with room for 400; particle bursts should join it.
