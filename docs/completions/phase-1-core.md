# Phase 1 completion: core rules and AI (M1)

Branch `feat/m1-core`. Plan: [`docs/plans/v1-plan.md`](../plans/v1-plan.md). Acceptance criteria: "M1 acceptance" in [`docs/v1-spec.md`](../v1-spec.md).

M1 is headless. There is no screen, so the screen review rule did not apply and no `SCREEN READY` line was printed.

---

## 1. What was built

| Area | Where | What it does |
| --- | --- | --- |
| Tiles and wall | `src/core/tiles.ts`, `rng.ts`, `wall.ts` | The 46 kinds and 148 tiles in table order, `mulberry32`, the hand-seed mix, Fisher-Yates, explicit walls for scenarios, the deal pattern |
| Rules engine | `src/core/engine.ts`, `options.ts` | `createGame` and `submit`. A step loop with no recursion: deal, bonus replacement with chains, draw and discard, chow, pong, exposed, concealed and added kong, the claim window and its priority, self-drawn, discard and replacement wins, the drawn hand, dealer rotation, the end of the round. Intents are checked against the options core offered |
| Winning and scoring | `src/core/decompose.ts`, `tai.ts` | Every decomposition of a hand into sets and a pair, the best one chosen by tai. The tai table, cap, minimum and payments all read from config |
| Events and views | `src/core/types.ts`, `schema.ts`, `view.ts` | The typed event stream and intents of `docs/events.md`. `viewFor` hides what a seat may not see |
| AI | `src/core/ai/` | Shanten by cached suit tables. A cost per route to a hand that can be declared (standard, value-honour pong, all pongs, half flush, full flush). Discard danger from safe tiles and visible threat. Claim logic. Three knobs per profile. The AI is given an `AiView` of its own seat, never the state |
| Config | `config/rules/sg-v1.json`, `config/ai.json`, `config/README.md` | Rules numbers, tai table, payment scale, AI weights and the four profiles, with field notes. `src/core/config.ts` validates them |
| Headless | `src/headless/`, `scripts/` | Transcript, play loop with seat policies, scenario runner, `pnpm play`, `pnpm ai:stats`, `pnpm scenarios:record` |
| Golden scenarios | `tests/scenarios/*.json` | 20 language-neutral scenarios with exact expected events and scores |
| Tests | `tests/` | 369 tests in 19 files, including a replay checker that rebuilds the table from the event stream |
| SOP files | `.claude/commands/review_completions.md`, `.github/pull_request_template.md`, `.github/workflows/ci.yml` | Added on this branch as the M1 brief asked. The review command is Nova's file, copied unchanged |

Size: `src/core` is about 3,350 lines and bundles to 46.3 kB (13.3 kB gzipped).

### Try it

```
pnpm play --seed 7                              one AI hand, full transcript
pnpm play --seed 7 --mode round                 a full round
pnpm play --seed 12 --seat0 auto:balanced --view 0    seat 0 asked like a player, printed as seat 0 sees it
pnpm play --scenario tests/scenarios/priority-two-winners-nearest.json
pnpm ai:stats --knobs                           each knob swept on one seat
```

---

## 2. Decisions

These fill gaps in the spec. Each is written into `docs/events.md` or `docs/v1-spec.md` (marked *M1* there) and is either config or a small, isolated piece of code.

| Topic | Decision | Why |
| --- | --- | --- |
| API | `createGame(config, catalog) -> { state, events }`, `submit(state, intent) -> events`, `viewFor(events, seat)` | State is plain data with functions over it: no classes, direct to port. Core takes its config as an argument and reads no files |
| AI seats | Played inside core, in one synchronous call. Four AI seats means `createGame` returns the whole game | Core has no clock; pacing is the client's job |
| Several seats asked at once | Every non-AI seat that can act on a discard gets a request; core waits for all answers, then resolves by priority | The order of answers can never matter |
| Deal | Traditional 4-4-4-1 from the dealer | Tile ids are wall positions, so the renderer can animate the real deal |
| Bonus chains | A replacement that is itself a bonus tile is set aside at once, at the deal and on a turn alike | One rule, and it reads naturally on screen |
| End of the wall | A bonus tile that cannot be replaced is still set aside, then the hand is drawn. No kong is offered when no replacement is left | Avoids a kong or flower with nothing to draw |
| Kong timing | Concealed and added kongs only straight after a draw | The common rule; keeps the options after a claim to discards only |
| Payment scale | 1, 2, 4, 8, 16 points for 1 to 5 tai. Shooter pays 4 times, self-draw each pays 2 times | The spec left the scale open. This is the common doubling table with "shooter pays". All of it is in `config/rules/sg-v1.json` |
| Scored reading | When a hand decomposes more than one way, the most tai wins; ties go to a fixed order | Deterministic across ports |
| Hand seed | `mix32(seed XOR mix32(imul(hand + 1, 0x9E3779B9)))` | Each hand replays alone, as `events.md` required |
| Views | Requests and rejections for other seats are dropped from a view | Their options would reveal a hand |
| Three knobs | Three integer parameters, 0 to 100: `defence`, `speedOverValue`, `claimAppetite`. Characters are presets | The spec's own proposal. Levels, if wanted, are more presets |
| AI and the one-tai minimum | The AI plans along routes that can actually be declared, and charges a penalty for a hand that can only hope for a bonus tile | Without this an AI happily builds hands it cannot win with |
| AI randomness | None. The AI is a pure function of its view | Nothing to reproduce in a port beyond integer arithmetic |
| Push or fold | A ready hand pushes through ordinary danger, but gets no discount against a seat whose threat has reached `threatStrong` (three melds down, or two and late, with tai on show). From a `defence` of about 90 it breaks the hand instead | Review round 1. A blanket rule (never discount a ready hand) cut Ah Ma's deal-ins further but cost her a quarter of her wins. The targeted rule keeps the spec's promise at a fraction of that cost |
| Low `claimAppetite` | Near 0 a call must both make the hand ready and secure the tai; one of the two is not enough | Review round 1. The spec said "or"; the weights said "and". The spec was changed: "and" is the stricter, more concealed style the knob's low end is for |
| Build in M1 | A library build of `src/core` | Proves core bundles alone; no app shell yet, so nothing visual |

Schema changes to `docs/events.md` (it was a draft; it now matches the code):

- `scored.items[]` gained `count`.
- `handEnded` gained `melds`, which is where concealed kongs are revealed.
- `intentRejected.reason` is one of `notYourTurn`, `notOffered`, `gameOver`. `seat` is `-1` when the intent names no real seat.
- Game config gained `firstDealer`, `maxHands` and `wall`. Controller `"scripted"` is documented.
- `flower` is not followed by a `drew` in the one case where the wall is spent.
- Orderings are now stated: `dealt` by id, melds and hands in table order then id, options in a fixed order.
- The random number generator, hand seed, shuffle and deal are specified exactly.

---

## 3. Deviations from the plan

| Plan | What happened |
| --- | --- |
| Three.js "fine to add now" (brief) | Not added. Nothing in M1 imports it. It arrives with M2 |
| AI weights as first listed | Five were added while tuning: `dangerByShanten`, `riskByPassAge`, `riskOwnDiscardPercent`, and in review round 1 `threatStrong` and `strongThreatPercent`. Pure folding cost too much win rate for the deal-ins it saved; these make defence cheaper and aim it at real threats. All in config |
| Scenario list | Two more than planned: `flower-and-animal-tai` and `human-seat-with-ai-opponents` |
| Scripts | `test:coverage` and `@vitest/coverage-v8` were added to give a number for "full coverage" |
| SOP files | `CLAUDE.md` says Nova adds the review command, PR template and CI. The M1 brief asked the builder to add them, so they are on this branch |
| Linting | None set up. Not in the brief or the plan; `tsc` runs strict with unused-code checks |

Nothing in the plan's M1 work order was dropped.

---

## 4. Test results

Run on kamino-dev, Node 24.22, pnpm 12.16.

| Check | Result |
| --- | --- |
| `pnpm typecheck` | Pass. `src/core` alone with no DOM or Node types, then the whole repo |
| `pnpm test` | **369 passed, 0 failed, 0 skipped**, 19 files, about 45 seconds (the knob measurements are most of it) |
| `pnpm build` | Pass. `dist/heavenly-hand-core.js` 46.3 kB, 13.3 kB gzipped |
| `pnpm scenarios:record --check` | 20 scenarios up to date |
| `pnpm test:coverage` (`src/core`) | 98.8% of lines (1210 of 1225), 95.7% of branches, 100% of functions (135 of 135). About five minutes with instrumentation, so it is a manual script, not part of CI |
| CI on GitHub | **Not run yet.** The branch is pushed, but the workflow runs only on pull requests and on master, and no PR is open. It gets confirmed with `gh pr checks` once the PR opens, before the PR is called ready |

### Acceptance criteria, line by line

| M1 acceptance | Covered by |
| --- | --- |
| `src/core/` imports nothing from the DOM, three.js or the browser, checked automatically | `tests/purity.test.ts` (every import resolves inside `src/core`; 33 banned constructs including `window`, `Date`, `Math.random`, classes, generators, `any`). `tsconfig.core.json` compiles core with no DOM or Node types |
| The wall has exactly 148 tiles in the right composition | `tests/wall.test.ts` "wall composition" |
| Same seed gives the same wall, deal and complete event stream | `tests/wall.test.ts` "shuffled wall" (with pinned values), `tests/determinism.test.ts` |
| Dealing | `tests/wall.test.ts` "deal order", `tests/engine-flow.test.ts` "starting a game" |
| Bonus-tile replacement | `tests/engine-flow.test.ts` "bonus tiles" |
| Draw and discard | `tests/engine-flow.test.ts` "draw and discard" |
| Chow, pong | `tests/claims.test.ts` "chow", "pong" |
| All three kongs | `tests/claims.test.ts` "exposed kong", `tests/kongs.test.ts` "concealed kong", "added kong" |
| Claim priority | `tests/claims.test.ts` "claim priority": pong over chow, win over pong, two winners, in both answer orders |
| Win decomposition | `tests/decompose.test.ts`, `tests/win-score.test.ts` "the scored reading" |
| Tai counting | `tests/tai.test.ts` "tai counting" (every rule, alone and stacked) |
| The tai cap | `tests/tai.test.ts`, `tests/win-score.test.ts` "the tai cap" |
| The one-tai minimum | `tests/tai.test.ts` "the best win", `tests/win-score.test.ts` "the one-tai minimum" |
| Shooter-pays | `tests/tai.test.ts` "payments", `tests/win-score.test.ts` "a win on a discard" |
| The draw at fifteen tiles | `tests/round.test.ts` "a drawn hand" |
| Dealer rotation through a full round | `tests/round.test.ts` "the deal", "a round" (40 seeded rounds) |
| Core emits the event stream in `events.md`, and that file matches the code | `tests/schema-doc.test.ts` (doc tables against `schema.ts`), `tests/soak.test.ts` "every emitted event matches the schema" |
| Golden scenarios: self-drawn win, discard win, drawn hand, each claim type, a priority conflict, a bonus chain | `tests/scenarios.test.ts` over the 20 files in `tests/scenarios/` |
| Four AIs play at least 1,000 seeded hands with no illegal intent, no stuck state, no crash | `tests/soak.test.ts`: 1,100 hands in full rounds, every stream passed through the replay checker, plus 200 hands with an outside seat |
| The three knobs are in config and change behaviour measurably | `tests/ai-knobs.test.ts`, `tests/config.test.ts`. What each end of a knob does in a single position: `tests/ai.test.ts` "defence in a discard", "a low claim appetite" |
| A hand can be played headless with a readable transcript | `pnpm play`; `tests/headless.test.ts` |
| Tai table, rules numbers and AI profiles are config files | `config/`; `tests/config.test.ts`, and `tests/tai.test.ts` "follows the config" |
| Typecheck, tests and build pass locally and in CI | Locally yes. CI runs when the PR opens; to be confirmed with `gh pr checks` (see above) |
| The AI sees only its seat's information (spec section 6) | `tests/ai.test.ts` "the AI sees only its own seat": the view and the AI's answer are unchanged when every hidden tile is reshuffled |

### The replay checker

`tests/helpers/replay.ts` rebuilds the table from the event stream alone, the way the M2 renderer will, and checks every event against it: draws come off the right end of the wall in order, discards and melds use tiles the seat really holds, a win's sets and pair use exactly the winner's tiles, scores follow from payments and sum to zero, the deal moves as the rules say, and at every hand end all 148 tiles are accounted for exactly once. It shares no rules code with the engine. The soak, the round tests and every golden scenario go through it.

### What the knobs do

One probe seat against three `balanced` seats, 3,000 seeded hands per row (`pnpm ai:stats --hands 3000 --knobs`):

| Knob on the probe seat | 0 | 50 | 100 |
| --- | --- | --- | --- |
| `defence`: deal-in rate | 18.2% | 14.8% | 14.2% |
| `defence`: win rate | 25.8% | 22.8% | 20.2% |
| `speedOverValue`: wins that are a flush or all pongs | 7.0% | 3.8% | 1.7% |
| `speedOverValue`: average tai per win | 1.84 | 1.78 | 1.73 |
| `speedOverValue`: win rate | 20.6% | 22.8% | 23.4% |
| `claimAppetite`: claims per hand | 0.02 | 0.33 | 1.27 |
| `claimAppetite`: win rate | 15.4% | 21.0% | 29.2% |

The v1 table over 4,000 seeded hands (`pnpm ai:stats --hands 4000`). 14.3% of hands were drawn.

| Seat | Profile | Win | Deal-in | Tai per win | Flush or all-pongs wins | Claims per hand | Score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | `balanced` | 21.1% | 15.2% | 1.75 | 2.6% | 0.39 | -1100 |
| 1 | `kai` | 30.4% | 14.7% | 1.76 | 3.3% | 1.24 | +4020 |
| 2 | `ah-ma` | 12.2% | 12.6% | 1.69 | 2.0% | 0.03 | -4676 |
| 3 | `pak-rahim` | 22.0% | 15.6% | 1.89 | 6.8% | 0.44 | +1756 |

Before review round 1 the same table had Ah Ma at 12.7% wins and 14.4% deal-ins. A 12,000-hand run puts her at 12.1% and 12.6% now, against 14.6% to 15.3% deal-ins for the other three. Two runs of 4,000 hands can differ by about a point from sampling alone, so read these as "about two points fewer deal-ins for about half a point to a point of wins".

An AI hand takes about 2 ms on kamino-dev.

---

## 5. Known gaps

Stated plainly, so the reviewer and Phil do not have to find them.

**Not verified**

1. **CI has not run.** The branch is pushed, but the workflow is triggered by pull requests and by master, and there is no PR yet. It must be seen green with `gh pr checks` after the PR opens and before the PR is called ready. In particular `pnpm/action-setup@v4` picking up pnpm 12 from `packageManager` is an assumption until it runs.
2. **Not measured on a phone.** AI decisions are about 2 ms per whole hand on a server CPU. That leaves a wide margin, but it is not a phone measurement.

**AI quality**

3. **The characters are distinct but not balanced.** Kai (calls everything) wins most and scores best. Ah Ma (concealed, defensive) deals in least, by about two points in fifteen, but also wins least and scores worst. That is short of the cast's "never deals in". Under these rules a concealed hand is simply slower and nothing rewards it. This is a tuning pass in `config/ai.json`, or a rules-table question (for example a tai for a concealed hand), not a code change.
4. **Defence is a heuristic.** Full defence cuts deal-ins by about a fifth and costs about a fifth of the seat's wins. It reads safe tiles, melds and visible tai. It breaks a ready hand only against a strong, visible threat; it does not count an opponent's likely waits from their discards, so a quiet concealed hand can still catch it.
5. **The AI never declines a win** and does not weigh how much a win is worth against waiting for more. `speedOverValue` shapes the hand it builds, not whether it takes a win it is offered.
6. **The AI does not use the scores.** It plays every hand the same whether ahead or behind.
7. **Pak Rahim's claim style cannot be set directly.** The cast has him pong and kong eagerly but seldom chow. One `claimAppetite` knob covers pongs and chows alike. He gets some of it indirectly: his low `speedOverValue` steers him to all pongs and flushes, where a chow costs more than it gains. A fourth knob, or separate appetites, would be the direct way, and that is a spec question ("three knobs").

**Rules**

8. **The tai table and payment scale are proposals**, as the spec says. Both are config.
9. **Not in v1, by the spec:** instant payments (animal pairs, kongs), robbing a kong, special hands (Thirteen Wonders, the Heavenly and Earthly hands, seven pairs). `won.special` is always `null`.
10. **No missed-win rule.** A seat that passes on a winning discard may win on the next one.
11. **A round has no length limit.** East keeps the deal on every draw, so a table that never wins would never finish its round. Real tables play it that way; `maxHands` is there for tests and scenes.

**Engineering**

12. **`state` is handed to the caller.** Core's contract is that a client only passes it back to `submit`. M2 should wrap it so the renderer is given a submit function and the seat-0 view and cannot reach the state at all.
13. **An explicit `wall` covers hand 0 only.** Later hands in a scenario are shuffled from the seed.
14. **`intentRequested(handEnd)` goes to one seat only**, the lowest-numbered non-AI seat. Enough for one human; multiplayer would need more.
15. **The shanten tables are a module-level cache** (bounded at 60,000 entries per table, then cleared). It changes speed, never results; a test checks cold against warm.
16. **The shuffle uses `next() mod (i + 1)`**, as `events.md` specified, which has a bias far too small to matter here (under one part in ten million).
17. **No linter or formatter** is configured.
18. **Uncovered lines** in `src/core` are almost all defensive `throw`s for states the engine should never reach.

---

## 6. Review rounds

### Round 1: 8/10

The reviewer found no rules, determinism, hidden-information or portability bug. The score was held back by the AI matching its own documentation. What changed in answer:

| # | Finding | What was done |
| --- | --- | --- |
| 1 | Full defence did not break a ready hand against a seat with melds down, as the spec said it would | Behaviour changed, not the spec's intent. Danger against a strong threat is no longer discounted for a ready hand (`threatStrong`, `strongThreatPercent`). The spec sentence now says exactly when: from a defence of about 90, against three melds down or two melds late. Tests in `tests/ai.test.ts` "defence in a discard" pin both sides: it breaks at 100, at 90 and as Ah Ma; it pushes at 50 and 0; and it pushes even at 100 against two melds or fewer |
| 2 | The spec said a low `claimAppetite` calls when a tile makes the hand ready "or" secures tai; the code needs both | Spec changed to "and", with the sums spelled out. Tests in `tests/ai.test.ts` "a low claim appetite" pin each case and tie the wording to the weights |
| 3 | CI unproven; docs said the branch was unpushed | This doc and the changelog now say what is true: pushed, no PR yet, CI to be confirmed with `gh pr checks` when the PR opens |
| 4 | Two AI tests did not test what their names said | Rewritten. The chow test now has one best run, offered last, and asserts that exact option in both orders. The defence tests assert specific discards at specific settings, and compare danger values directly |
| 5 | The CLI ignored unknown flags and printed stack traces for missing files | Unknown flags, non-numeric seeds and dealers, missing or malformed files now stop with a one-line message and exit code 2. Tested |
| 6 | `events.md` said a rejection leaves state unchanged, but `seq` advances | `events.md` now says "apart from `seq`" |
| 7 | A rejection with `seat: -1` appeared in no seat's view | `viewFor` keeps it in every view, so the sender always hears of it. Documented in `events.md`, tested |
| 8 | Pak Rahim's "pongs eagerly, seldom chows" cannot be expressed with one claim knob | Listed as known gap 7 and as an open question in the spec |

Side effects of item 1: the two AI-only golden scenarios were re-recorded (the AI now makes different discards in places), and the defence-size test in `tests/ai-knobs.test.ts` now uses 2,500 hands, because 1,000 were too few to measure a 20% effect reliably.

## 7. For M2

- The table model the renderer needs is the reducer in `tests/helpers/replay.ts` without the checks: it already turns a stream into hands, melds, discards and bonus tiles.
- `suggestIntent(state, seat, profile)` is there for `window.__hh.step` and for the Playwright journey to play seat 0.
- `GameConfig.wall` and `maxHands` are there for the `?scene=deal|claim|win` scenes: each scene can be an explicit wall plus a few intents, exactly like a golden scenario.
- The vite build switches from the core library to the app, and Three.js is added.
