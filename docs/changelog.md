# Changelog

One entry per pull request, newest first: what changed, where, how and why.

---

## M2: the play space and a playable hand (`feat/m2-table`)

**What.** The game on a screen. One player against Kai, Ah Ma and Pak Rahim, by touch, on a phone held upright or on its side: deal, draw and discard, chow, pong, kong, win, the tally, the next hand, a whole round. All 148 tiles are one instanced mesh in a Sunshower scene with rain; Storm Lantern is one tap away in the Theme menu. There is no table: after Phil's review of the first pass, the middle of the screen is an abstract space where the discards lie, and portrait is the first layout with landscape supported. `src/core/` is unchanged.

**Where.**

- `src/app/`: boot, URL parameters, settings, the frame loop, `window.__hh`, and `session.ts`, the only client code that calls core.
- `src/table/`: the table model built from seat 0's view, the event pacer, the choices offered to the player.
- `src/render/`: camera fit, the portrait and landscape layouts, the instanced tiles and their shader, the ground with its centre glow, the light rig, rain.
- `src/input/`: tap and flick. `src/ui/`: the HUD, portrait cards, action buttons, the result, the menu, as DOM. `src/theme/`: theme and tileset data and the tile atlas interface.
- `config/`: `feel.json` (pacing, motion, input, resolution), `layout.json` (the two layouts), `themes/`, `tilesets/`, `opponents.json`, `scenes.json`. Field notes in `config/README.md`.
- `assets/`: the placeholder tile atlas, portrait cards, fonts, CJK outlines. `scripts/build-assets.ts`, `build-scenes.ts` and `budget.ts`.
- `e2e/journey.spec.ts` and `playwright.config.ts`; eight new Vitest files in `tests/`.
- `index.html`, `vite.config.ts` (the app build), `vite.core.config.ts` (M1's core-only build, kept as `pnpm build:core`), `.github/workflows/ci.yml` (budget and core build added to `check`; a new `journey` job).
- `docs/art/targets/`: the eight FF screen concepts Phil OK'd, named the v1 build targets in `docs/art-direction.md` section 9. The polish pass toward them is a later change.
- Docs: `docs/plans/m2-table-plan.md`, `docs/completions/phase-2-table.md`; `docs/v1-spec.md`, `docs/art-direction.md`, `docs/tiles.md`, `CLAUDE.md` and `README.md` brought in line.

**How.**

- One-way flow. The session hands seat 0's view of each batch of events to a pacer, which releases them one at a time into a table model; the renderer and the UI draw the model; input and buttons send back one of the option objects core offered. An import test keeps three.js in `src/render/`, the scene out of `src/ui/`, and core's engine out of everything but the session.
- The layout is pure arithmetic from the model, with two sets of numbers, portrait and landscape, picked by aspect ratio. A river in the middle holds every discard in the order thrown; each seat has a zone for its melds and bonus tiles; the wall and the opponents' hands are implied by counts. The camera is pulled back until the play space and the cards fit the room the hand leaves inside the safe area.
- The player's hand is on a rail just in front of the camera, its tiles scaled to a set size on screen. Upright it is two rows of seven at about 52 px a tile, as large as the width allows (it was first one row at 27 px, which was too small); sideways it is one row at about 50. A selected tile leaves its row and is shown larger above the hand in portrait.
- Four draw calls: ground, tiles, shadows, rain. The tile shader fakes gloss with a blurred environment image drawn from theme numbers and a rim term; there is no clearcoat and no shadow map. Every look and timing number is in config.
- The tile faces are behind an interface that answers "where is kind X" and nothing else. The atlas behind it is a placeholder, built by loading the old tile generator unchanged and arranging its primitives into all 46 faces.
- Scenes are explicit walls with scripted intents, like golden scenarios. Every page has an address (`?scene=`, `?screen=`), so it can be screenshotted in both orientations.
- Fonts are bundled and loaded through the FontFace API from theme data. The few CJK characters the UI shows are drawn from outlines, so no CJK font ships.

**Why.** M2 of the v1 plan: the point at which the game can be played and judged. The first pass proved the pipeline from core's events to a playable 3D table. Phil's review then set the direction the rest of v1 builds on: the phone is held upright, and the space the tiles live in does not pretend to be furniture. Both changes were layout and scene data plus one removed mesh, because the renderer had never owned anything but how things look.

---

## M1: core rules and AI (`feat/m1-core`)

**What.** The first game code: a complete Singapore-rules mahjong engine and three-knob AI that plays headless. One hand through to a full round: deal, flowers and animals, draw and discard, chow, pong, all three kongs, claim priority, win detection, tai scoring with the cap and the one-tai minimum, shooter-pays, the drawn hand, dealer rotation. No screen yet.

**Where.**

- `src/core/`: the engine (`engine.ts`, `options.ts`), tiles and wall (`tiles.ts`, `rng.ts`, `wall.ts`), winning and scoring (`decompose.ts`, `tai.ts`), the event and intent types and schema (`types.ts`, `schema.ts`), per-seat views (`view.ts`), config validation (`config.ts`), and the AI (`ai/`).
- `config/`: `rules/sg-v1.json` (rules numbers, tai table, payment scale) and `ai.json` (weights and the `ah-ma`, `pak-rahim`, `kai` and `balanced` profiles), with `README.md` describing every field.
- `src/data/catalog.ts`: loads `config/` for core.
- `src/headless/` and `scripts/`: transcript, play loop, scenario runner, `pnpm play`, `pnpm ai:stats`, `pnpm scenarios:record`.
- `tests/`: 369 Vitest tests in 19 files, and 20 golden scenarios in `tests/scenarios/`.
- Scaffold and SOP: `package.json`, `tsconfig.json`, `tsconfig.core.json`, `vite.config.ts`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`, `.claude/commands/review_completions.md`.
- Docs: `docs/events.md` rewritten from draft to the implemented schema; `docs/v1-spec.md` sections 4, 5, 6 and 14 updated; `docs/completions/phase-1-core.md`; `README.md`.

**How.**

- Core is plain data and functions. `createGame(config, catalog)` and `submit(state, intent)` return events; a step loop plays forward until a seat that core does not play must decide. AI seats are played inside core.
- Core offers the legal intents and accepts only those. Claim priority is resolved by core after every asked seat has answered, so answer order never matters.
- Everything is integers with fixed tie-breaks. The random number generator, hand seed, shuffle and deal are specified in `docs/events.md` and pinned by tests, so a C# port can reproduce a game exactly.
- The AI plans along routes that respect the one-tai minimum, and is handed a view of its own seat only.
- A replay checker in the tests rebuilds the table from the event stream and verifies tile conservation, zero-sum scores and dealer rotation on every hand of a 1,100-hand soak.
- Tests keep the promises mechanical: one scans `src/core` for anything non-portable, one compares `docs/events.md` with the code.

**Why.** M1 of the v1 plan. The engine is the part that must be right, must be deterministic and must survive a move to Unity, so it is built and tested on its own before any rendering depends on it. The renderer in M2 only plays this event stream and sends intents back.

**Decisions to confirm** (all in `docs/completions/phase-1-core.md`, section 2): the payment scale, the kong timing rule, what happens to a bonus tile at the end of the wall, and the reading of "three knobs" as three parameters.

**Known gaps** (section 5 of the completion doc): CI runs on pull requests and on master, so it has not run yet; it is confirmed with `gh pr checks` once the PR opens. The three characters play differently, and Ah Ma deals in least, but they are not balanced against each other. AI defence is a heuristic. One claim knob cannot give Pak Rahim "pongs eagerly, seldom chows".

**After review round 1** (8/10; section 6 of the completion doc): full defence now breaks a ready hand rather than throw a live tile at a seat showing a strong threat, as the spec promised (`threatStrong` and `strongThreatPercent` in `config/ai.json`, `src/core/ai/evaluate.ts`). The spec's wording for a low `claimAppetite` was corrected to match the code. `viewFor` keeps a rejection that names no real seat in every view. `pnpm play` refuses unknown flags and reports missing files plainly. `docs/events.md` says a rejection advances `seq`. Two AI tests were rewritten to assert what their names say, and tests were added for each of these.
