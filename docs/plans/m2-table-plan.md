# M2 plan: the play space and a playable hand

Builder's detailed plan for M2, on `feat/m2-table`. It replaces the M2 outline in [v1-plan.md](v1-plan.md).

Scope and acceptance: [v1-spec.md](../v1-spec.md), "M2 acceptance". Look: [art-direction.md](../art-direction.md). Contract: [events.md](../events.md). Brief: Nova's M2 build brief (2 Jan 2027).

M2 ends with a hand, and then a round, playable by touch on a phone held upright (390 x 844) or on its side (844 x 390), in the Sunshower look. M3 adds the juice.

> **Revised on 2 Jan 2027 after Phil's first screen review.** The first pass built a literal teak-and-felt table, landscape only, with a rotate hint in portrait. Phil: "looks acceptable... i think we could maybe abstract it even more in terms of it not actually having to look like a table. it could just be a space in the centre. also i think it's going to be quite important for us to think about having a portrait vertical mode screen so that the game doesn't have to be played in landscape". This plan now says what was built after that: **no table, an abstract centre; portrait first, landscape supported.** Section 7 lists what changed.
 Nothing in M2 touches the rules: `src/core/` is changed only if a bug is found.

---

## 1. What gets built

```
index.html                 app shell, viewport and safe-area meta
src/app/                   boot, URL parameters, the game session, scenes, settings, window.__hh
src/table/                 client table model, event pacer, choices offered to the player
src/theme/                 theme and tileset data, the atlas interface, asset URLs
src/render/                three.js: camera fit, layout, tiles, ground with its centre glow, rain, shadows
src/input/                 touch gestures on the hand
src/ui/                    DOM: HUD, portrait cards, action buttons, result, menus
config/feel.json           pacing, motion, input thresholds, resolution scaling
config/layout.json         the portrait and the landscape layout: camera, hand rail, river, seat zones
config/themes/*.json       sunshower, storm-lantern
config/tilesets/*.json     first-table-bone
config/opponents.json      name, AI profile and portrait per opponent
config/scenes.json         the three named scenes
assets/                    atlas, portraits, fonts, UI glyph outlines
scripts/build-assets.ts    makes everything in assets/ from its sources
scripts/budget.ts          draw calls and gzipped initial download
e2e/journey.spec.ts        the Playwright journey
```

### Who may know what

| Part | May import from core | Holds |
| --- | --- | --- |
| `src/app/` | The whole public surface | Core's state, opaque. Calls `createGame`, `submit`, `viewFor`, `suggestIntent` |
| `src/table/` | Types and tile codes | A picture of the table built from seat 0's view. No rules |
| `src/render/`, `src/ui/`, `src/input/` | Types and tile codes | Nothing about the game beyond what `src/table/` gives them |

A Vitest architecture test scans imports and enforces this table, and that `src/ui/` imports nothing from three.js or `src/render/`. The core purity test from M1 stays.

### The flow

```
session (core state) ── seat-0 view events ──► pacer ──► table model ──► renderer
        ▲                                                     │     └──► ui
        └────────────── one of request.options ◄── input, ui ─┘
```

- **Session** (`src/app/session.ts`) owns the core state. Seat 0 is `human`; the three opponents are `ai` seats played inside core. Everything downstream receives `viewFor(events, 0)` only.
- **Pacer** (`src/table/pacer.ts`) releases events one at a time. After each it holds for a time from `config/feel.json`, so AI turns are watchable. It runs on the render clock, can be paused (menu) and has a speed factor.
- **Table model** (`src/table/model.ts`) is a reducer over released events: per seat the concealed tiles (faces known only for seat 0 until the hand ends), melds, bonus tiles and discards; plus wall count, dealer, scores, the open request and the result. It is M1's replay reducer without the checks.
- **Choices** (`src/table/choices.ts`) turns the open request's `options` into what the player can press. An intent sent back is always one of those option objects, never one built by the client.

---

## 2. Decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Orientation | Portrait first, landscape supported. Two layouts of one shape in `config/layout.json`; the viewport's aspect ratio picks. No rotate hint | Phil's review |
| The centre | No table. One ground plane with a soft-edged disc where the discards lie, and a faint lit rim. The disc's place and size come from the layout | Phil's review: "a space in the centre" |
| Discards | One river in the middle: every discard in the order thrown, in rows, whoever threw it. A claimed tile leaves it. The last discard is marked | A Singapore table has one pool, and one grid lets the tiles be about 30 px in portrait. **Who threw a tile is not shown once it lands: for Phil at the review** |
| The wall and the opponents' hands | Not drawn. The HUD has the wall count and each card its seat's tile count. An opponent's tile appears from its card | "Walls minimal or implied" |
| Face-up tiles | All read upright to the player, whoever owns them | Readability |
| Own hand | On a rail a short fixed distance in front of the camera, its tiles scaled to a set size on screen. Portrait: two rows of seven at about 52 px (first built as one row at 27 px; Nova's follow-up asked for the largest the width allows). Landscape: one row at about 50 px. Same mesh, same draw call | Seven across 390 px is twice fourteen across |
| Selecting | A tap lifts the tile out of its row and shows it half as large again above the hand (portrait), or lifts it in place a little larger (landscape). A second tap on it or on its place, or a flick up, discards | Phil's review: a preview above the hand |
| Melds and bonus tiles | Each seat has a zone by its card where they are set down left to right, wrapping into rows, at four fifths size. The player's are just above the hand | One rule for four seats and two orientations |
| Camera | Lower than a top-down view: 48 degrees below the horizontal in portrait, 44 in landscape. It is pulled back until the play space and the cards fit the room the hand leaves | Phil's review: "lower, more cinematic" |
| Tile geometry | Rounded box, 2 bevel segments, 300 triangles (44,400 for the set). Segments are tileset data | One bevel segment (108 triangles) shows facets on the hand rail. The art note says "roughly 100 to 200"; the budget that matters is draw calls. Listed as a deviation |
| Tile shading | One small custom shader on the instanced mesh: atlas face and back, two-tone edge, wrapped sun, sky and ground fill, a blurred environment image for the highlight, a fresnel rim and an amber edge glow. Every number is theme or tileset data | No clearcoat, cheap on mobile, and the parameters port |
| Environment image | Drawn at load from theme numbers (sky, horizon, ground, sun) on a 256 x 128 canvas | Costs no download; a port redraws it from the same numbers |
| Contact shadow | One instanced quad mesh, a soft tinted blob per tile on the ground, fading as a tile lifts | The one shadow allowed |
| Rain | One `Points` object: falling beads that end in a short splash ring | One draw call |
| Tone mapping | Khronos Neutral, sRGB output | Keeps saturation; ACES does not |
| Fonts | Fraunces and Jost (Sunshower), Marcellus SC and Alegreya Sans (Storm Lantern), Latin subsets as WOFF2 from the fontsource packages, bundled. No CJK font: the six characters the M2 UI needs (東 南 西 北 天 胡) are drawn from the Noto outlines already in `docs/tiles/placeholder/gen/glyphs.js` | Offline, and no megabyte of CJK font |
| Portrait cards | DOM images, 240 x 320 WebP, cut by script from the two table images. Kai in Storm Lantern is the Sunshower crop with a CSS regrade from theme data | Art note 2 |
| Scenes | Data in `config/scenes.json`: an explicit wall, the first dealer and a few scripted intents, as in a golden scenario. In a scene all four seats are `scripted` and the session plays the opponents with `suggestIntent`, so a scene is exact whatever the AI tuning does later. The player is East in all three | `GameConfig.wall` was added in M1 for this |
| Pages by address | `?screen=loading`, `menu`, `settings`, `theme`, `results`, `final`, beside `?scene=` | So every page can be screenshotted in both orientations |
| Debug | `window.__hh`: `state`, `seed`, `step()`, `counters` (fps, draw calls, triangles), plus what the journey needs to find things on a canvas (`tileRect(id)`, `suggest()`, `waiting`, `model`) | Spec section 10 |
| Build | `pnpm build` becomes the app. `pnpm build:core` keeps M1's core-only library build, and CI runs both | Core must still bundle alone |

### The atlas interface

```
Tileset (config/tilesets/<id>.json)
  atlas: "tiles/<id>/atlas.webp"        image
  layout: "tiles/<id>/atlas.json"       { width, height, cells: { C1: [x, y, w, h], ... }, backs: { honey: [...], green: [...] }, blank: [...] }
  geometry, material                    numbers

TileAtlas (src/theme/atlas.ts)
  uv(kindCode) -> [u0, v0, u1, v1]      what the renderer asks
  backUv(name), blankUv()
  sprite(kindCode) -> CSS rect          what the UI asks, for faces on buttons and in the result
```

The renderer and the UI know nothing else about the faces. New art means a new image and a new layout file.

The placeholder atlas is made by `scripts/build-assets.ts`, which loads `docs/tiles/placeholder/gen/build.js` unchanged, takes its First Table Bone theme and its drawing functions (dots, sticks, characters, honours, flower, animals) and lays out all 46 faces, two backs (honey bamboo, and green for Phil's open question) and a blank. The generator only ever drew sixteen faces; the other thirty are the same primitives arranged by count. **It is a placeholder and gets no polish.**

---

## 3. Work order

1. **Tooling.** three, Playwright, sharp (asset scripts only), fonts. Vite app build with relative asset paths. TypeScript gets the DOM library everywhere except `tsconfig.core.json`.
2. **Assets.** Atlas, portraits, fonts, glyph outlines. `pnpm assets` rebuilds them; the outputs are committed so the build needs no image tools.
3. **Data.** Themes, tileset, feel, the two layouts, opponents, scenes. Loaders with validation in `src/theme/`.
4. **Table model, pacer, choices, session, scenes.** With Vitest.
5. **Stage.** Renderer, camera fit to the safe area, DPR cap 2 and adaptive resolution, counters.
6. **Layout and tiles.** Pure layout from the model; the instanced mesh with eased moves between poses.
7. **Table, backdrop, shadows, rain.**
8. **First render: `SCREEN READY: table`.** From here no visual polish on it until Phil has seen it. (Done; then the rework, announced as `portrait-table`, `landscape-table` and the pages in section 2 of the completion doc.)
9. **Input.** Tap to select, tap again or flick up to discard. Gesture classifier is pure and tested.
10. **UI.** HUD (wall, round, hand, seat winds, scores), portrait cards, action buttons, chow chooser, result and tally, menus (Play, Settings, Theme). Each new screen is announced and then left alone.
11. **Debug and scenes.** `window.__hh`, `?scene=`, `?seed=`.
12. **Proof.** Playwright journey (single worker, one browser, 390 x 844 and 844 x 390, touch). Budget script. CI.
13. **Docs.** Spec and README brought in line, completion doc, changelog.

Non-visual work (4, 9's logic, 11, 12, 13) carries on while a screen waits for review.

---

## 4. Tests

| Area | Test |
| --- | --- |
| Table model | Replays every golden scenario and a few hundred seeded AI hands through seat 0's view. Each of the 148 tiles is in exactly one place after every event; the model never holds a face the view did not show; wall count, dealer and scores follow the stream |
| Layout | In both orientations. For the same streams, no two visible tiles overlap and every tile is inside the play space; the hand rail fits the safe width at 390 x 844, 844 x 390 and at narrower and wider phones |
| Pacer | Order kept, holds taken from config, pause, speed, drain |
| Choices | Every option of every request in the streams maps to exactly one thing to press, and pressing it returns that same option |
| Session and scenes | Same seed, same view stream. The claim scene stops on a claim request with pong and chow; the win scene offers a win; the deal scene stops on the first turn |
| Atlas and themes | All 46 kinds have a cell inside the image, cells do not overlap; both themes have the same shape, so a swap is data only; every asset a theme names exists |
| Gestures | Tap, second tap, flick up, slow drag, sideways swipe |
| Architecture | The import rules in section 1 |
| Journey (Playwright) | At 390 x 844 and at 844 x 390 with touch, one after the other: Play, then a whole hand with real taps and flicks on the canvas and real button presses, to the result and on to the next hand; a whole round. Also: claim buttons appear only with a claim request and are at least 48 px; the selected tile is shown larger and stays on screen; seat winds hold through a hand; every page by its address; theme switch changes theme data and nothing reloads; draw calls under 100 |
| Budgets | `pnpm budget`: gzipped bytes of everything fetched before the first hand is up, against 1.5 MB, and draw calls in menu, mid-hand and result |

---

## 5. Risks

- **Readability at 390 px.** The whole layout is built around it. If discards are still too small, the levers are camera pitch and dropping to nine columns; both are config.
- **Headless WebGL on kamino-dev** is software rendering. The journey runs with fast pacing and a low resolution scale. Frame rate is not measured there; it is Phil's and Nova's check on phones.
- **The 1.5 MB budget.** Expected about 0.5 MB: three.js near 0.2, atlas 0.1, portraits 0.05, fonts 0.1, app and data 0.05. Storm Lantern's own images load only when it is chosen.
- **Placeholder faces.** Thirty of the 46 are arranged here, not drawn by the tile helper. They are there to play with and will be thrown away.

## 6. Done means

Every line of "M2 acceptance" in the spec, each mapped to a test or a script in `docs/completions/phase-2-table.md`; the screens announced and not polished past their review; typecheck, Vitest, both builds and the journey green.

## 7. What the review changed

| Before Phil's review | After |
| --- | --- |
| A teak table with a felt inset, as a mesh with a baked texture | No table. Open ground with a glowing centre. The table mesh, its shader and its textures are gone; one draw call fewer |
| Landscape only; a rotate hint in portrait | Portrait first, landscape supported, one layout system. The rotate hint is gone |
| `config/table.json` | `config/layout.json`, with a `portrait` and a `landscape` layout of the same shape |
| A discard block per seat | One river in the middle |
| Opponents' hands as rows of standing tiles | Not drawn; a tile count on each card |
| Hand tiles about 50 px, lifted when selected | Portrait: two rows of seven at about 52 px, and a selected tile is shown larger above the hand |
| Camera 52 degrees below the horizontal | 48 in portrait, 44 in landscape |
| Portrait cards placed by CSS | Placed where the scene says each seat is, so a tile appears from its card |
| The claim scene was dealt by the seat on the left, so the player was South there and East in the other two | The player is East in all three scenes |
| Journey at 844 x 390 | The same journey at 390 x 844 and at 844 x 390, single worker |

The three fixes asked for:

1. **The hand overflowing the right edge in landscape.** A tile off to the side of the view shows its edge face, so a hand is wider on screen than its slots add up to. The rail was sized from the slots alone. It is now measured as drawn, thickness and tilt included, and shrunk until it is inside the safe area; `tests/layout.test.ts` checks a full hand of fourteen at nine phone sizes, and the journey checks it on screen in both orientations.
2. **Seat winds changing within a hand.** No event moves the dealer within a hand: it is set once, by `handStarted`. What changed between the screenshots was the scene: the claim scene was a different game from the deal and win scenes, dealt by the seat on the left, and all three say "Hand 1". All three scenes now have the player as East. Pinned by three tests: the model's dealer is fixed between two `handStarted` events over every stream; every scene deals from seat 0; and the journey reads the wind labels on every turn of a whole hand.
3. **A lower camera.** As in the table above.

## 8. Follow-up: the build targets and the hand size

Nova, 2 Jan 2027, after the portrait rework:

- The FF screen concepts Phil OK'd are in `docs/art/targets/` and are named the v1 build targets in `docs/art-direction.md`, section 9. **The polish pass toward them is a later change and was not started.**
- The portrait hand was too small at 27 px a tile. It is now two rows of seven at about 52 px at 390 x 844, which is what the width allows. Overlapping neighbours in one row was measured and set aside: a tenth of overlap gains 3 px and covers the edge of every face. Tap-to-lift is kept: the tile leaves its row and is shown half as large again above the hand. Landscape is unchanged at one row. On a short screen the hand is held to 18 percent of the height.
