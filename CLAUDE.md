# Heavenly Hand — agent brief (build mode)

This repo is **Heavenly Hand (天胡)**, a premium Singapore-style mahjong game set in the world of *The Blank Edict*. The design is locked. The phase is now **building v1**: one player against three AI opponents, in the browser, mobile first, looking and feeling like a 3D animated game.

This is a public open-source repo. The only long-lived branch is `master`.

## Read in this order

1. `CLAUDE.md` (this file)
2. `docs/v1-spec.md` — scope, stack, architecture, budgets, milestones and acceptance criteria
3. `docs/events.md` — the core event and intent schema
4. `docs/art-direction.md` — Sunshower (primary) and Storm Lantern (alternate), with images in `docs/art/`, and the v1 build targets in `docs/art/targets/` (section 9)
5. `docs/lore/` — `universe.md`, `regions.md`, `cast.md`, `skins.md`
6. `docs/tiles.md` — tile themes (in redesign; placeholder faces only)
7. `vision.md` — the original idea and the game around mahjong

Then the current plan in `docs/plans/` and any completion docs in `docs/completions/`.

## Hard rules

- **Never commit `refs/*.txt`.** It is copyrighted book text, kept local and gitignored. Run `git status` before every commit and check nothing under `refs/` is staged.
- **Never commit code directly on master.** Code and config go on a `feat/` branch with a pull request. Only Phil merges.
- **No force-pushes to master. No deploys.**
- **Locked art direction:** the stylized Sunshower and Storm Lantern only. Not the refined round, not Inkwind, not Wet Ink.
- **No table.** The centre of the screen is an abstract play space: a soft glow where the discards land, on open ground, with rain. No rails, no felt, no rectangle. The wall and the opponents' hands are implied (Phil, M2 screen review).
- **Product rule:** money buys time at the table; everything you show off is earned by playing. Points, packs and items are never cashable, tradeable or giftable. The look is tactile and material, never casino.
- Do not touch other Herdr workspaces or other sessions' files.

## v1 in one paragraph

One player versus three AI. One full Singapore-rules hand through to a round of hands: draw and discard, chow, pong, kong, win detection, flowers and animals, basic tai scoring. No accounts, network, economy or collection. Menus: Play, Settings, Theme. Portrait-first on phones, landscape supported. Stack: TypeScript, Vite, Three.js (`WebGLRenderer`), pnpm, Vitest, Playwright. Web plus Capacitor later; reconsider Unity when rigged 3D characters arrive.

## Architecture

| Folder | Owns | Rule |
| --- | --- | --- |
| `src/core/` | Rules engine and AI | Pure, deterministic, seeded. No DOM, three.js or browser imports. Fully tested |
| `src/render/` | The 3D scene | Plays core events. Never owns rules |
| `src/input/` | Touch-first input | Tap to select (the tile lifts and is shown larger), tap again or flick up to discard, big claim buttons |
| `src/ui/` | HUD and menus | Hairline HUD per the art direction. Isolated, so Vek can refine it later |
| `src/app/` | Boot, the game session, scenes, `window.__hh` | The only client folder that calls core |
| `src/table/` | Table model, event pacer, choices | Built from seat 0's view. No rules, no DOM |
| `src/theme/` | Theme and tileset data, the atlas interface | Data only |

- Core emits typed events; the renderer and UI play them and send intents back. **The renderer never mutates core state** and never computes a legal move or a score.
- AI v1: shanten-based discards, sensible claims, three difficulty knobs in config.
- Debugging: `window.__hh` (state, seed, step, counters), URL scenes `?scene=deal|claim|win` and `seed=`, pages by address `?screen=loading|menu|settings|theme|results|final`, and one Playwright journey that plays a hand to completion at 390 × 844 and at 844 × 390, single worker.

## Mobile budgets

- **Portrait-first, landscape supported**, safe-area aware in both. One responsive layout system picks by aspect ratio (`config/layout.json`); there is no rotate hint. Reference sizes are 390 × 844 and 844 × 390. 60 fps on mid-range Android, 30 fps floor. DPR capped at 2 with adaptive resolution.
- Under 100 draw calls. All 148 tiles as one `InstancedMesh` with a face atlas.
- Initial download 1.5 MB gzipped or less, JS plus assets. KTX2 or WebP textures.
- Baked or environment lighting. No realtime shadows beyond one cheap contact shadow.
- No `MeshPhysicalMaterial` clearcoat on mobile: fake gloss with an environment map and rim.
- Cheap bloom. Particles as one instanced or points system.
- No web API that breaks in WKWebView. Keep the game offline-capable.

## Portability (web → Unity later)

Phil wants to prototype as mobile-optimised web first and may move to Unity later without a rewrite.

1. `src/core/` has no DOM, three.js or browser imports. It is plain TypeScript that ports cleanly to C#: plain data structures, no clever TypeScript-only type tricks in the logic.
2. The core-to-renderer contract is an event stream. Core emits typed events (dealt, drew, discarded, claimed pong, kong or chow, flower, won, scored). The renderer only plays those events and sends player intents back. The schema is `docs/events.md`; keep it in sync with the code.
3. Golden tests are language-neutral: JSON scenario files (seed plus intents, giving expected events and scores) in `tests/scenarios/`, run by Vitest now and reusable by a C# port later.
4. Game feel is data-driven: timings, camera shots, VFX parameters, AI difficulty knobs and tai tables go in JSON or config, not in code.
5. Assets are glTF or GLB for models and plain PNG or KTX2 for textures, with tile faces as SVG source plus exported atlas PNGs. Nothing three.js-proprietary.

## Build SOP (Phil's, confirmed by Woz)

This supersedes any earlier instruction that conflicts with it.

- **Plan.** Write the phased plan in `docs/plans/<phase-plan>.md` (not `docs/plan.md`). Plans and design docs with no code may go straight to master. Anything containing code or config goes on a `feat/` branch with a PR, for example `feat/m1-core`, `feat/m2-table`, `feat/m3-juice`.
- **Completion doc per phase.** `docs/completions/phase-N-<name>.md`, covering what was built, decisions, deviations from plan, test results and known gaps. The reviewer reads it alongside the diff.
- **Changelog.** Every PR carries its own entry in `docs/changelog.md`: what, where, how, why.
- **Review.** The builder is Claude Fable (high). A separate reviewer, Claude Opus 5.6 (high), reviews in a fresh session each round by running `.claude/commands/review_completions.md`. It checks the diff against `docs/v1-spec.md`, the portability rules and the mobile budgets, and scores out of 10 with concrete issues. The builder fixes, and the loop repeats until the score is at least 9/10 and all tests pass.
- **PR.** Push the branch and open a PR to master with `gh`. Do not merge: only Phil merges. PR body: summary, link to the phase completion doc, review score and number of rounds, test results, and screenshots for anything visual. Screenshots are taken on the box, not on kamino-dev. `.github/pull_request_template.md` has those sections.
- **CI.** Before calling a PR ready, check the real GitHub CI status with `gh pr checks`. A simple GitHub Actions workflow runs typecheck, Vitest and the build.
- **Environment.** Run `eval "$(direnv export bash)"` inside `~/kaminocorp/...` in each pane. It provides the kamino git key and gh auth.

Nova adds `.claude/commands/review_completions.md`, the PR template and the CI workflow. If they are missing when needed, say so instead of inventing them.

## Screen review rule (Phil)

As soon as any screen or visual state is ready (table view, tiles in hand, claim callout, win cinematic, menu and so on), print a line

```
SCREEN READY: <name>
```

in your output and pause further visual work that builds on top of that screen. Non-visual core work may continue meanwhile. Nova screenshots it for Phil. Wait for Phil's review before building further on it.

## Milestones

| | Milestone | Branch |
| --- | --- | --- |
| M1 | Core rules and AI with tests, playable headless | `feat/m1-core` |
| M2 | 3D table, tiles and a playable hand on a phone viewport | `feat/m2-table` |
| M3 | Juice, polish and the win cinematic | `feat/m3-juice` |

- One milestone at a time, each through the full SOP above. Acceptance criteria are in `docs/v1-spec.md`.
- **Stop and report after each milestone.** Do not start the next one until told to.
- Report faithfully: failing tests, skipped steps and known gaps go in the completion doc and the report.

## kamino-dev resource limits

kamino-dev is a shared box. Keep it light.

- Playwright runs with a single worker. No parallel browsers.
- Do not leave dev servers, watchers or browsers running when a task is done.
- Screenshots for review are taken on the box, not on kamino-dev.

## Working style

- Propose a few strong options, not many weak ones. Challenge weak ideas. No filler, no generic AI or SaaS language.
- When a decision changes the spec, the art direction or the event schema, update the doc in the same PR.
- `bible/index.html` is the visual bible from the discussion phase. It is kept as a record and is not the source of truth for the build.

## Reference

- `refs/actionable-gamification.txt` (gitignored, Phil's copy): Yu-kai Chou, *Actionable Gamification* (the Octalysis framework). Shared vocabulary for the later mechanics phase. Never commit it.
