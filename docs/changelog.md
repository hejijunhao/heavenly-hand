# Changelog

One entry per pull request, newest first: what changed, where, how and why.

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
