# Heavenly Hand v1: spec and architecture

The spec is Nova's. Acceptance criteria per milestone, and the items marked *proposed*, were added when the docs were written and are open to correction.

Phil's brief for v1, verbatim:

> "ensure the claude herdr agent has it all written down in md files in the repo and can then begin working on a first version of the game, super basic functionality - just single player against AI. Nothing else. But aesthetically must be on-point as a 3D animated game. Must be mobile optimised heavily, in fact mobile first. Browser version ok for now but with the thought of this being android and ios before launch."

Related: [art-direction.md](art-direction.md), [events.md](events.md), [tiles.md](tiles.md), [lore/](lore/universe.md).

---

## 1. Scope

**In:** one player against three AI opponents. One full Singapore-rules hand, through to a round of hands. Draw and discard, chow, pong, kong, win detection, flowers and animals, basic tai scoring.

**Out:** accounts, network, multiplayer, economy, points purchases, collection, story, regions, and any menu beyond **Play**, **Settings** and **Theme**.

**The bar:** basic in function, on point in look and feel. It must read as a 3D animated game from the first frame.

## 2. Platform decision

Phil asked about native versus Capacitor.

- **Decision: web plus Capacitor for v1.** The browser build is the product for now. iOS and Android come later through Capacitor.
- **Revisit gate:** reconsider Unity (native) when rigged 3D characters arrive.
- Consequences now: use no web API that breaks in WKWebView, and keep the game able to run fully offline. See section 12 for the rules that keep a move to Unity cheap.

## 3. Stack

TypeScript, Vite, Three.js (`WebGLRenderer`; WebGPU later only if it earns it), pnpm, Vitest, Playwright. Capacitor later.

## 4. Architecture

| Folder | Owns | Rules |
| --- | --- | --- |
| `src/core/` | The rules engine and the AI | Pure, deterministic, seeded. Zero DOM, three.js or browser imports. Full Vitest coverage: wall, deal, claim priority, win decomposition, tai |
| `src/render/` | The 3D scene | Reads core events. Never owns rules |
| `src/input/` | Touch-first input | Tap to select, tap again or flick up to discard, big claim buttons |
| `src/ui/` | The HUD and menus | Minimal hairline HUD per the art direction. Kept isolated so that Vek (Phil's game-UI agent) can refine it later |

**One-way flow.** Core emits a stream of typed events. The renderer and UI play those events and send player intents back. Nothing outside `src/core/` computes a legal move, a score or an outcome. The schema is in [events.md](events.md).

```
            intents
  input ─────────────────┐
  ui    ─────────────────┤
                         ▼
                    src/core  ── events ──►  src/render
                   (rules, AI)            ►  src/ui
                                          ►  tests, window.__hh
```

The client has three more folders between core and those four (*M2*):

| Folder | Owns | Rules |
| --- | --- | --- |
| `src/app/` | Boot, URL parameters, the game session, scenes, settings, `window.__hh` | The only client folder that calls core. `src/app/session.ts` holds core's state and hands everything else seat 0's view |
| `src/table/` | The table model, the event pacer, the choices offered to the player | A picture of the table built from seat 0's view. Takes core's types and tile codes, nothing that decides. No DOM |
| `src/theme/` | Theme and tileset data, the atlas interface, asset URLs | Data only |

```
session (core state) ── seat-0 view ──► pacer ──► table model ──► src/render
        ▲                                               │    └──► src/ui
        └────────── one of request.options ◄── src/input, src/ui
```

`tests/architecture.test.ts` enforces who may import what: three.js stays in `src/render/`, `src/ui/` imports nothing from the scene, and no client folder but `src/app/` reaches core's engine.

Supporting folders:

| Folder | Holds |
| --- | --- |
| `config/` | JSON. For core: rules and tai table (`rules/sg-v1.json`), AI weights and profiles (`ai.json`). For the client (*M2*): pacing, motion and input (`feel.json`), the portrait and landscape layouts (`layout.json`), `themes/`, `tilesets/`, `opponents.json`, `scenes.json`. Field notes are in `config/README.md` |
| `src/data/` | Loads core's part of `config/` into the catalog that core is handed. Core itself reads no files |
| `src/headless/` | Transcript, play loop, scenario runner and the `pnpm play` command line (M1) |
| `tests/` | Vitest suites. `tests/scenarios/` holds the language-neutral golden scenarios (JSON) |
| `scripts/` | The scenario recorder, AI statistics, the asset builder (`pnpm assets`), the scene builder (`pnpm scenes`) and the budget report (`pnpm budget`) |
| `assets/` | What the build ships: the tile atlas (PNG, with a WebP copy for delivery, and its layout JSON), portrait crops, fonts, and the CJK outlines the UI draws. All made by `pnpm assets` from sources in the repo. glTF later |
| `e2e/` | The Playwright journey (`pnpm e2e`) |

## 5. Rules baseline

Singapore rules. The tai table and every number below live in `config/rules/sg-v1.json`, not in code. Where Nova's brief was silent, the choice made in M1 is marked *M1* and can be changed in config or overruled.

- **Tiles:** 148. 136 playing tiles (three suits of nine, four winds, three dragons, four of each) plus 12 bonus tiles (four flowers, four seasons, four animals).
- **Deal:** thirteen tiles each, in the traditional pattern: three passes of four tiles starting with the dealer, then one each (*M1*). The dealer draws a fourteenth to start.
- **Bonus tiles:** a flower, season or animal is set aside face up and replaced from the back of the wall, immediately and automatically. A replacement that is itself a bonus tile is replaced again.
- **Turn order:** East, South, West, North.
- **Chow** only from the seat to your left. **Pong** and **kong** from anyone.
- **Kong:** exposed (from a discard), concealed (four in hand) and added (fourth tile onto an exposed pong). Each takes a replacement tile from the back. Concealed and added kongs are declared straight after a draw, not straight after a chow or pong (*M1*). No kong is offered when there is no replacement tile left (*M1*).
- **Claim priority:** win, then pong or kong, then chow. If two seats can win on one discard, the nearer in turn order wins.
- **Winning hand:** four sets and a pair, with at least **one tai**. Special hands (such as Thirteen Wonders) are not in M1. A hand that can be read in more than one way is scored the way that gives the most tai.
- **Tai cap:** five.
- **The shooter pays** for a win on a discard. On a self-drawn win all three pay. A win on a replacement tile is paid like a self-drawn win.
- **Payment scale** (*M1*): points double with each tai, 1, 2, 4, 8, 16 for one to five tai. The shooter pays four times the points. On a self-drawn win each of the three pays twice the points.
- **Draw:** the hand is drawn when fifteen tiles remain. If a bonus tile turns up then and cannot be replaced, it is still set aside and the hand is drawn (*M1*).
- **Deal:** East keeps the deal on an East win or a draw. Otherwise it passes to the next seat. A round ends when the deal has passed four times. v1 plays one round, the East round (`rounds: 1`).
- **Scoring:** a running points total per seat for the session, shown at the end of each hand. Totals always sum to zero. It is a score, not a currency.

**Starter tai table** (*proposed*; correct it in config as needed). The rule id is what appears in `scored.items`:

| Rule | Rule id | Tai |
| --- | --- | --- |
| Each flower or season matching your seat | `seatFlower` | 1 |
| Each animal | `animal` | 1 |
| Pong or kong of a dragon | `dragonPong` | 1 each |
| Pong or kong of your seat wind | `seatWind` | 1 |
| Pong or kong of the prevailing wind | `prevailingWind` | 1 |
| Win on a replacement tile | `replacementWin` | 1 |
| All pongs (碰碰胡) | `allPongs` | 2 |
| Half flush (one suit plus honours) | `halfFlush` | 2 |
| Full flush (one suit only) | `fullFlush` | 4 |

Rules stack. A pong of East by the East seat in the East round is two tai. An all-honours hand counts as all pongs, not as a flush.

Not in v1: instant payments during a hand (animal pairs, kongs), robbing a kong, and region house rules.

## 6. AI v1

- Shanten-based discard choice plus sensible claim logic.
- **Three knobs**, each an integer from 0 to 100, in `config/ai.json`:
  - **`defence`**: how much a discard's danger counts against it. At 0 the AI plays its own hand only. From about 90 up it will break a ready hand rather than throw a live middle tile at a seat that shows a strong threat: three melds down, or two melds late in the hand, with tai on show. Against anything less, a ready hand keeps pushing at any setting; a hand that is far from ready folds much sooner.
  - **`speedOverValue`**: at 100 it takes the shortest road to any winning hand. Toward 0 it leans harder toward flushes and all pongs, accepting a slower hand for more tai.
  - **`claimAppetite`**: how readily it calls a discard. At 100 it calls anything that shortens the hand. Near 0 it calls only a tile that both makes the hand ready and secures its one tai, and only once some of the wall has gone (at 0, about three quarters of it). One of the two is not enough at a low appetite, however late it is.
- If "three knobs" was meant as three difficulty levels, the same three parameters give three presets.
- Character play styles are presets of those knobs. The default opponents and their presets are in [lore/cast.md](lore/cast.md): `ah-ma`, `pak-rahim` and `kai`, plus a neutral `balanced`.
- The AI sees only what a player in its seat could see. It is handed a view built for its seat, never core's state.
- AI evaluation uses integers and fixed tie-breaks so that it is deterministic across languages. It uses no random numbers.

How it thinks (M1):

- **The one-tai minimum shapes everything.** A hand is costed along several routes to a hand that can actually be declared: the standard hand (free only if tai is already certain from bonus tiles or a value-honour set, otherwise charged a "hope" penalty), a pong of a held pair of dragons or winds that score, all pongs, a half flush, a full flush. The cheapest route is the plan.
- **Discards** are scored by the cost of the hand left behind, the number of unseen tiles that would improve it, and the danger of the tile times `defence`.
- **Danger** comes from what is visible: a tile a seat has just let go is safe against that seat; tiles it let go a turn or two ago are probably safe; a seat with melds down, or deep into the hand, is a bigger threat; a seat showing no tai at all is a smaller one.
- **Push or fold.** Danger is discounted for a hand that is ready or nearly so, which has something to lose by folding. The discount does not apply against a seat whose threat has reached `threatStrong`: there the danger counts in full and more, whatever the hand.
- **Claims** are taken when they bring the hand closer and `claimAppetite` plus urgency reaches `claimThreshold` (100). Urgency is up to 40 for how much of the wall has gone, plus 30 if the call makes the hand ready, plus 40 if it secures the tai. An exposed kong has a lower threshold, since it costs no discard.
- One `claimAppetite` covers chows and pongs alike. A character who pongs eagerly but seldom chows (Pak Rahim, in the cast notes) gets that only indirectly, from a low `speedOverValue` steering him toward all pongs and flushes.

The shared tuning numbers (`weights` in `config/ai.json`) are described in `config/README.md`. `pnpm ai:stats` measures win, deal-in and claim rates over seeded hands.

## 7. Mobile-first

- **Portrait first, landscape supported** (Phil, after the first M2 screen review). One responsive layout system with two layouts of the same shape; the viewport's aspect ratio picks one. Safe-area aware in both. There is no rotate hint: the game is played either way up.
- In portrait (390 × 844 is the reference) the player's hand is **two rows of seven** across the full width of the bottom, at about 52 px a tile: as large as the width allows. (One row of fourteen would be 27 px, which Phil found too small.) The rows read left to right, top then bottom, in hand order; the drawn tile stands apart at the end of the bottom row. Tapping a tile lifts it out of its row and shows it half as large again above the hand; a second tap, or a swipe up, discards it. On a short screen the hand takes at most 18 percent of the height, so its tiles are smaller there. Opponents are portrait cards at the top, the left and the right. The discard space is in the middle, the HUD is one hairline of text at the top, and claim buttons sit above the hand.
- Landscape (844 × 390 is the reference) has the same parts, with the hand at about 50 px a tile.
- Target 60 fps on a mid-range Android phone. 30 fps is the floor on low-end devices.
- Cap device pixel ratio at 2, with adaptive resolution.

| Budget | Limit |
| --- | --- |
| Draw calls | Under 100 |
| Tiles | All 148 as one `InstancedMesh` with a face-texture atlas |
| Initial download | 1.5 MB gzipped or less, JS plus assets |
| Textures | KTX2 or WebP for delivery |
| Lighting | Baked or environment lighting. No realtime shadows beyond one cheap contact shadow |
| Materials | No `MeshPhysicalMaterial` clearcoat on mobile. Fake the gloss with an environment map and a rim term |
| Bloom and particles | Cheap bloom. Particles as a single instanced or points system |

WKWebView cautions (*proposed*; verify when Capacitor lands): do not depend on the Vibration API, orientation lock, fullscreen, service workers or cross-origin isolation. Load every asset by relative path from the bundle. Start audio only after a touch.

## 8. Look

Follow [art-direction.md](art-direction.md). The minimum for v1:

- Chunky, rounded, glossy tiles (rounded-box geometry).
- **No table.** The middle of the screen is an abstract play space: a soft-edged disc in a Sunshower tone on open ground, where the discards lie. Phil, after the first M2 screen review: "we could maybe abstract it even more in terms of it not actually having to look like a table. it could just be a space in the centre". The rain and the backdrop stay. The wall and the opponents' concealed hands are implied, not drawn: a count in the HUD and a count on each card.
- A lower, more cinematic camera than a top-down table view: 48 degrees below the horizontal in portrait and 44 in landscape.
- The screen concepts Phil has OK'd as the **v1 build targets** are in `docs/art/targets/` ([art-direction.md](art-direction.md), section 9). The polish pass toward them is a later change.
- A warm sun-shower environment with light rain particles.
- Opponents as seat portrait cards cut from the concept art. 3D characters come later through a Blender to glTF pipeline.
- Sunshower is the default theme. Storm Lantern is the alternate, chosen in the Theme menu.

## 9. Game feel

Animation juice everywhere: draw arcs, a discard slam with hit-stop and a dust puff, claim callouts with a camera punch-in, a win cinematic, squash and stretch on tiles, haptics hooks and sound hooks (placeholder SFX are fine).

Phil's reference for feel is a browser-built game he calls slick: <https://x.com/Leo_Elory/status/2138710640244265329>

Techniques to carry over, mapped to Singapore mahjong:

1. 2 to 3 frames of hit-stop plus a crisp snap SFX when a discard lands.
2. Low-frequency camera jolts, only on pong, kong and wins.
3. Slow-motion time-ramping on the winning tile, then a snap back to the tally.
4. A cinematic win camera: swoop to table level with depth of field and frame the winning hand heroically.
5. Big callouts (碰 PONG / 槓 KONG / 食胡 WIN) that scale down and slam in with a screen shake, in the Sunshower type style.
6. Lit particles bursting from tiles on melds, with bloom on glossy jade and bone.
7. Squash and stretch: selected tiles lift and glow, and dropped tiles bounce.
8. Strong directional sun with god-rays or rain glints and long soft shadows. On mobile, fake the shadows with a baked contact shadow.
9. Discards tossed with a slight tumble, not slid.
10. A HUD that always reacts: tai counter ticks and glowing trails.
11. Gameplay-to-outro transitions that are seamless, with no screen cut.

All of it stays within the mobile budgets. How each technique looks in the two themes is in [art-direction.md](art-direction.md), section 8.

## 10. Inspect and play

- **`window.__hh`**: a debug API exposing state, seed, a step function and counters (fps, draw calls, triangles).
- **Named test scenes by URL:** `?scene=deal`, `?scene=claim`, `?scene=win`, and `seed=`.
- **One Playwright journey** at a phone viewport, touch, that plays a hand to completion against the AI. From M2 it runs in both orientations, 390 × 844 and 844 × 390, one after the other on a single worker.

As built in M2:

| `window.__hh` | |
| --- | --- |
| `state` | Core's state, to look at. Nothing in the client reads rules from it |
| `seed`, `scene`, `theme` | What is being played |
| `model` | The table model the renderer and UI are drawing |
| `step()` | Answers the open request the way the hint AI would, through the same path as a tap |
| `suggest()` | That answer, without sending it |
| `counters` | `fps`, `drawCalls`, `triangles`, `pixelRatio`, `resolutionScale`, `frames`, `events` |
| `ready`, `waiting`, `settled`, `selected` | Whether the first theme is up, whether the player is being asked, whether anything is still playing out, and the selected tile |
| `tileRect(id)` | A tile's box on screen, in CSS pixels |
| `start(seed, scene)`, `setSpeed(n)` | Start another game; change the pace |

| URL parameter | |
| --- | --- |
| `seed=2027` | Play that seed. Skips the menu. The same seed gives the same game |
| `scene=deal`, `claim`, `win` | A scene from `config/scenes.json`: a fixed wall and the intents that set it up, like a golden scenario. `deal` stops on the first turn, `claim` on a pong-or-chow decision, `win` with Win offered. The player is East in all three |
| `screen=loading`, `menu`, `settings`, `theme`, `results`, `final` | Go straight to a page, for screenshots. `loading` holds the boot screen. `menu`, `settings` and `theme` open the menu on that page, over a game if a seed or scene is also given. `results` plays the win scene (or the given seed) to the end of the hand. `final` plays a whole round to the final scores |
| `theme=storm-lantern` | Start in a theme |
| `back=green` | Tile back, for the open question below |
| `speed=4` | Pace factor |
| `auto=3` | Answer this many of the player's requests with the hint AI, then stop. For screenshots of a state a few moves in |
| `scale=1` | Fix the resolution scale and switch adaptive resolution off. Use it for screenshots on a machine with no GPU |

## 11. Milestones

| | Milestone | Branch |
| --- | --- | --- |
| M1 | Core rules and AI with tests, playable headless | `feat/m1-core` |
| M2 | 3D table, tiles and a playable hand on a phone viewport | `feat/m2-table` |
| M3 | Juice, polish and the win cinematic | `feat/m3-juice` |

**How a milestone is delivered.** Each milestone follows Phil's build SOP, which is set out in `CLAUDE.md`: a plan in `docs/plans/`, work on a `feat/` branch, a completion doc in `docs/completions/`, a changelog entry, review rounds by a separate reviewer until the score is at least 9 out of 10 with all tests passing, then a pull request to master that only Phil merges. Code is never committed directly on master. Visual work also follows the screen review rule: announce `SCREEN READY: <name>` and wait for Phil before building on top of it. Stop and report after each milestone.

### M1 acceptance: core and AI

- `src/core/` imports nothing from the DOM, three.js or the browser, and this is checked automatically.
- The wall has exactly 148 tiles in the right composition.
- The same seed gives the same wall, deal and complete event stream, every run.
- Dealing, bonus-tile replacement, draw and discard, chow, pong, all three kongs, claim priority, win decomposition, tai counting, the tai cap, the one-tai minimum, shooter-pays, the draw at fifteen tiles, and dealer rotation through a full round are each covered by tests.
- Core emits the event stream in [events.md](events.md), and that file matches the code.
- Golden scenarios in `tests/scenarios/` run under Vitest and cover at least: a self-drawn win, a win on a discard, a drawn hand, each claim type, a claim-priority conflict, and a bonus-tile chain.
- Four AIs play at least 1,000 seeded hands headless with no illegal intent, no stuck state and no crash.
- The three AI knobs are in config and change behaviour measurably (for example, deal-in rate falls as defence rises).
- A hand can be played headless from the command line or a test, with a readable transcript.
- Tai table, rules numbers and AI profiles are config files.
- Typecheck, tests and build pass locally and in CI.

### M2 acceptance: table and a playable hand

- On a 390 × 844 touch viewport, and on an 844 × 390 one, a player can play a hand from deal to result, and then a full round, using touch only.
- Tap selects a tile and shows it larger above the hand; tap again or flick up discards. Claim buttons appear only when core offers the intent, and are at least 48 CSS px on the short side.
- All 148 tiles render as one `InstancedMesh` from one face atlas. Tiles are rounded, glossy and readable at phone size.
- The Sunshower play space (the abstract centre, the ground and the environment) is in place with light rain. There is no table. The Theme menu switches to Storm Lantern by swapping theme data only.
- Three opponents are shown as seat portrait cards. Exposed melds, discards, bonus tiles, wall count, seat winds and tai are all readable.
- The renderer consumes the seat-0 view of the event stream and holds no rules logic.
- Portrait is the first layout and landscape is supported; the aspect ratio picks. Both respect the safe areas, and neither shows a rotate hint.
- `window.__hh` and the three named scenes work. `?seed=` reproduces a hand.
- The Playwright journey plays a hand to completion in both orientations, running as a single worker.
- Draw calls stay under 100 and the initial download is 1.5 MB gzipped or less, both reported by a script.
- Play, Settings and Theme exist. Nothing else does.
- Each screen was announced with `SCREEN READY` and reviewed before work continued on it.

### M3 acceptance: juice and the win cinematic

- Each of the eleven game-feel techniques is present and can be seen in a named scene.
- Hit-stop is 2 to 3 frames. Camera jolts happen only on pong, kong and wins.
- The win sequence runs from the winning tile to the tally with no screen cut, and includes the time ramp and the win camera.
- Callouts for pong, kong and win slam in and clear in under a second.
- Particles are one system in one draw call. Bloom is cheap and can be switched off.
- Every timing, camera shot and VFX parameter is in config.
- Haptics and sound go through hook interfaces, with placeholder effects.
- Settings include sound, haptics and reduced motion.
- All M2 budgets still hold with every effect on.
- Frame rate is checked on real phones by Phil or Nova: 60 fps on a mid-range Android device, never under 30 on a low-end one.

## 12. Portability (web → Unity later)

Phil wants to prototype as mobile-optimised web first and may move to Unity later without a rewrite. Five rules follow from that.

1. **Core is portable.** `src/core/` has no DOM, three.js or browser imports. It is plain TypeScript that ports cleanly to C#: plain data structures, and no clever TypeScript-only type tricks in the logic.
2. **The contract is an event stream.** Core emits typed events (dealt, drew, discarded, claimed pong, kong or chow, flower, won, scored). The renderer only plays those events and sends player intents back. It never mutates core state. The schema is [events.md](events.md), and it is kept in sync with the code.
3. **Golden tests are language-neutral.** JSON scenario files (seed plus intents, giving expected events and scores) live in `tests/scenarios/`. Vitest runs them now, and a C# port can reuse them unchanged.
4. **Game feel is data.** Timings, camera shots, VFX parameters, AI difficulty knobs and tai tables live in JSON or config, not in code.
5. **Assets are standard formats.** glTF or GLB for models, plain PNG or KTX2 for textures, and tile faces as SVG source plus exported atlas PNGs. Nothing three.js-proprietary.

What this means day to day (*proposed*):

- In core, prefer arrays, plain objects, integers and string ids. Avoid classes with behaviour spread across inheritance, conditional or mapped types in logic, generators, symbols, proxies, and reliance on the iteration order of maps and sets.
- No floats in rules, scoring or AI decisions.
- The random number generator and the shuffle are specified exactly, because a port must reproduce them.
- Material looks are parameters in theme data. Shader code stays small and is described in words next to the parameters.
- WebP is allowed as a delivery format made from a PNG source. The PNG is the asset.

## 13. Later, not now

Capacitor wrappers for iOS and Android. Rigged 3D characters through Blender and glTF. A UI pass by Vek. The six tile themes from [tiles.md](tiles.md). The committed wall and the River Record. Everything in `vision.md` under mechanics.

## 14. Open questions

- Tile backs: honey bamboo as written, or green as in the approved concept images? (See [art-direction.md](art-direction.md), section 3.)
- The starter tai table and the payment scale. M1 ships the table above and the doubling scale in section 5. Both are config.
- Whether "three difficulty knobs" means three parameters or three levels. M1 builds three parameters; levels would be further presets.
- Balance between the three characters. They play differently and measurably so, and Ah Ma deals in least, but her concealed, defensive style scores worst over many hands. That is a tuning pass in `config/ai.json`, not a code change.
- Whether the AI needs a fourth knob to tell pongs from chows, so that Pak Rahim's "pongs eagerly, seldom chows" can be set directly.
- Font licences for the commercial faces. v1 uses the free stand-ins.
- **One river, not four discard rows** (*M2*). Every discard goes into the middle in the order thrown, whoever threw it, which is how a Singapore table looks and what lets the tiles be about 30 px wide. Who threw a tile is not shown once it has landed; the last discard is marked. If per-seat discards matter for reading opponents, a tint or a notch per seat is the cheap way back.
- **The wall and the opponents' hands are not drawn** (*M2*). The HUD has the wall count and each card has its seat's tile count. The hands are therefore not turned over on the table when a hand ends; the result shows the winner's hand.
- **Every tile on the ground reads upright to the player** (*M2*), whoever owns it.
- **The portrait hand is two rows of seven** (*M2*), not one row of fourteen. It doubles the tile width (27 px to 52 at 390 wide). The cost is that a run can be split across the two rows, and that the play space gives up height: a discard in the river is 26 to 29 px wide at 390 × 844, where it was 27 to 31. A slight overlap in one row was the other option; it gains about 3 px and hides the edge of every face. The FF targets show one row. Phil to confirm.
- Portrait cards are 48 × 64 CSS px in portrait and 42 × 56 in landscape (*M2*).
