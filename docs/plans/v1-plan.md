# Heavenly Hand v1: build plan

Builder's plan for the three v1 milestones. M1 is planned in detail because it is being built now. M2 and M3 are outlines that get their own detailed pass when each starts.

Source of truth for scope and acceptance: [v1-spec.md](../v1-spec.md). Contract: [events.md](../events.md). Process: the Build SOP in `CLAUDE.md`.

---

## How each milestone runs

1. Branch `feat/mN-<name>` from master. No code on master.
2. Build, with tests alongside the code.
3. Write `docs/completions/phase-N-<name>.md` and a `docs/changelog.md` entry.
4. Stop and report. The reviewer (Opus 5.6, fresh session) scores the diff. Fix until the score is 9/10 or better with all tests passing.
5. Push, open the PR with `gh`, check `gh pr checks`. Only Phil merges.
6. Do not start the next milestone until told to.

---

## M1: core rules and AI (`feat/m1-core`)

Headless. No rendering, no DOM, no screens.

### M1.0 Scaffold

| Item | Choice |
| --- | --- |
| Package manager | pnpm, lockfile committed |
| Language | TypeScript, `strict`, plus `noUncheckedIndexedAccess` off (index-heavy integer code reads better without it; bounds are tested instead) |
| Test runner | Vitest, capped workers so kamino-dev stays light |
| Build | Vite. In M1 the build is a library build of `src/core/` so CI proves core bundles on its own and reports its size. M2 switches the build to the app |
| Script runner | `tsx` for the CLI and the scenario recorder |
| Scripts | `typecheck`, `test`, `build`, `play` (headless CLI), `scenarios:record`, `ai:stats` |
| Three.js | Not added in M1. Nothing would import it. It arrives with M2 |

Two TypeScript projects: the repo-wide one, and `tsconfig.core.json`, which compiles `src/core/` alone with no DOM library and no ambient types. A DOM or Node reference in core is then a type error, not a convention.

SOP files added on this branch: `.claude/commands/review_completions.md` (copied from Nova's source), `.github/pull_request_template.md`, `.github/workflows/ci.yml` (pnpm install, typecheck, Vitest, build, on pull requests and on master).

### M1.1 Layout

```
config/
  rules/sg-v1.json        rules numbers, tai table, payment scale
  ai.json                 AI weights and the character profiles (three knobs each)
src/core/                 the portable part
  tiles.ts                the 46 kinds, codes, suit and rank helpers
  rng.ts                  mulberry32, the hand-seed mix
  wall.ts                 table-order wall, Fisher-Yates, explicit walls
  types.ts                tiles, melds, events, intents, config, state
  config.ts               config validation
  decompose.ts            every way to split a hand into sets and a pair
  tai.ts                  tai counting and payments
  options.ts              legal intents for a turn and for a claim
  engine.ts               createGame, submit, the step loop
  view.ts                 viewFor: what one seat may see
  schema.ts               field list per event and intent (checked against events.md)
  ai/shanten.ts           standard, all-pongs and flush shanten
  ai/aiview.ts            what the AI is allowed to know
  ai/evaluate.ts          hand cost by route, discard danger
  ai/decide.ts            turn and claim decisions
  index.ts                the public surface
src/data/catalog.ts       loads config/ JSON into a catalog for core
src/headless/             transcript, scenario runner, play loop, CLI
scripts/                  scenario recorder, AI statistics
tests/                    Vitest suites, helpers
tests/scenarios/*.json    golden scenarios
```

Core takes its rules and AI data as arguments (a catalog). It never reads a file. A C# port loads the same JSON its own way.

### M1.2 Decisions where the spec is silent

These are the builder's proposals. Each is written into `events.md` or `v1-spec.md` in the M1 PR and listed in the completion doc so Phil can overrule any of them in config.

| Topic | Decision |
| --- | --- |
| API | `createGame(config, catalog) -> { state, events }`, `submit(state, intent) -> events`, `viewFor(events, seat) -> events`. `state` is plain data owned by core; clients hold it only to hand it back |
| Deal order | Traditional: three passes of four tiles starting with the dealer, then one each. The dealer's fourteenth is the first `drew` |
| Hand seed | `mix32(seed XOR mix32(imul(hand + 1, 0x9E3779B9)))`, with `mix32` the murmur3 finaliser. Specified in `events.md` |
| Bonus tile when the wall is spent | The tile is still set aside (`flower`), then the hand is drawn. A kong is not offered when no replacement tile is left |
| Kong timing | Concealed and added kongs are offered only after a draw, not straight after a chow or pong claim |
| Several seats asked at once | Every non-AI seat with a real option gets an `intentRequested`. Core waits for all answers, then resolves by priority |
| Hand end | `intentRequested(handEnd)` goes to the lowest-numbered non-AI seat. With four AI seats the game runs straight through |
| Payment scale | Points by tai are 1, 2, 4, 8, 16 for 1 to 5 tai. A discard win costs the shooter four times that. A self-drawn or replacement win costs each of the three others twice that. All in `config/rules/sg-v1.json` |
| Round | `rounds: 1` in config. The prevailing wind is East for the whole v1 game |
| Config extras | `firstDealer` (default 0) and `maxHands` (default none) on the game config, for tests, scenes and the CLI |
| Schema additions | `scored.items[].count`, `handEnded.melds` (reveals concealed kongs), `intentRejected.reason` values `notYourTurn`, `notOffered`, `gameOver` |
| Views | `viewFor` drops `intentRequested` and `intentRejected` addressed to other seats: their options would leak a hand |
| AI knobs | Three integers from 0 to 100: `defence`, `speedOverValue`, `claimAppetite`. The three characters (Ah Ma, Pak Rahim, Kai) are presets. Difficulty levels, if wanted later, are further presets of the same three |

### M1.3 Work order

Each step lands with its tests.

1. **Tiles, RNG, wall.** 148 tiles in table order, the specified shuffle, explicit walls for scenarios (validated to be exactly the 148-tile set).
2. **Decomposition and tai.** All decompositions of a concealed hand, the best one chosen by tai with a fixed tie-break. The tai table driven by config. Cap, minimum, payments.
3. **Engine.** An iterative step loop (no recursion, so a four-AI round is one call): start hand, deal, bonus replacement, draw, turn, claims window, resolve by priority, win, drawn hand, hand end, dealer rotation, game end. Intents are validated against the offered options.
4. **Views.** `viewFor`, and a test that follows the full stream and proves no hidden kind appears in a seat's view before it is public.
5. **AI.** Shanten by suit tables; a cost per route (standard, value-honour pong, all pongs, half flush, full flush) that respects the one-tai minimum; discard danger from safe tiles and visible threat; claim logic. Integers only, fixed tie-breaks. The AI is given an `AiView`, never the state.
6. **Headless.** Transcript formatter, play loop with seat policies, CLI: `pnpm play --seed 7 --mode hand|round --seat0 ai|tsumogiri|file:<intents.json>`.
7. **Golden scenarios.** Crafted walls for: self-drawn win, discard win, drawn hand, chow, pong, all three kongs, pong over chow, win over pong, two winners on one discard, a bonus chain, a win on a replacement tile, the tai cap, a complete hand with no tai, a rejected intent, plus seeded four-AI games. Recorded by a script that also asserts the intended outcome, then replayed by Vitest field for field.
8. **Soak and knobs.** At least 1,000 seeded four-AI hands with an event-stream replay checker (tile conservation, zero-sum scores, no rejected intent, every hand ends). Knob tests: deal-in rate falls as `defence` rises, average tai rises as `speedOverValue` falls, claims per hand rise with `claimAppetite`.
9. **Docs.** `events.md` and `v1-spec.md` brought in line with the code, completion doc, changelog.

### M1.4 Portability guard rails

- No classes, generators, symbols, proxies, or mapped and conditional types in core logic. Events and intents are tagged plain objects.
- Integers only. Division goes through one truncating helper, which matches C# integer division.
- Every sort has a total order (ties end on tile id), because C# sorts are not stable.
- Maps are used only as lookup tables, never iterated.
- A test scans every import in `src/core/` and fails on anything that is not another core file, and on `Date`, `Math.random`, `window`, `document`, `console` and friends.
- A test reads the event and intent tables out of `events.md` and compares them with `schema.ts` and with the events the engine really emits.

### M1.5 Done means

Every line of "M1 acceptance" in `v1-spec.md`, each mapped to a named test in the completion doc. Known gaps are written down, not hidden.

---

## M2: 3D table and a playable hand (`feat/m2-table`)

Outline only. Detailed plan when M2 starts.

1. **App shell.** Vite app build, `index.html`, landscape layout with safe-area insets, rotate hint in portrait. Three.js added here. `window.__hh` (state, seed, step, counters) and the URL scenes `?scene=deal|claim|win` with `seed=`.
2. **Table model.** A client-side reducer that turns the seat-0 view of the event stream into a picture of the table. It holds no rules. (M1's replay checker is the starting point.)
3. **Tiles.** One `InstancedMesh` for all 148 tiles, rounded-box geometry, faces from one atlas.
   **Swappable atlas interface.** A theme supplies an atlas image plus layout data: cell size, cell order, a UV rectangle per tile kind, and the back. The renderer asks for "the UV of kind X" and nothing else. The placeholder atlas is derived from `docs/tiles/placeholder/gen/`. When the redesigned tiles land, the image and the layout data are replaced and the renderer is not touched. No face pipeline beyond this is built before the redesign.
4. **Scene.** Sunshower teak table, felt, environment lighting, light rain as one points system, one contact shadow. Gloss faked with an environment map and a rim term.
5. **Input.** Tap to select, tap again or flick up to discard. Claim buttons only when core offers the intent, 48 CSS px minimum.
6. **HUD and menus.** DOM in `src/ui/`: seat portrait cards, winds, wall count, tai, Play, Settings, Theme. Storm Lantern by swapping theme data.
7. **Pacing.** A client-side event queue plays core events with timings from `config/feel.json`.
8. **Proof.** Playwright journey at 844 x 390 with touch, single worker. Budget script for draw calls and gzipped size.
9. **Screen review.** `SCREEN READY: <name>` for each screen, then wait for Phil.

Main risks: tile readability at phone size, draw calls with DOM HUD plus scene, and the 1.5 MB budget once the atlas and portraits are in.

## M3: juice and the win cinematic (`feat/m3-juice`)

Outline only.

1. The eleven game-feel techniques from the spec, each visible in a named scene, all parameters in config.
2. Hit-stop, tumble and squash on discards; camera jolts on pong, kong and win only.
3. Callouts for chow, pong, kong and win in the theme's type style.
4. The win sequence: time ramp on the winning tile, win camera, tally, no cut.
5. One particle system, cheap switchable bloom.
6. Sound and haptics behind hook interfaces with placeholder effects. Settings: sound, haptics, reduced motion.
7. Budgets re-measured with every effect on.

---

## Open questions carried from the spec

- The starter tai table and the payment scale (M1 proposes one; it is all config).
- Whether "three difficulty knobs" means three parameters or three levels (M1 builds three parameters; levels would be presets).
- Tile backs, and the font licences, matter from M2.
