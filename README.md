# Heavenly Hand (天胡)

A premium Singapore-style mahjong game set in the world of *The Blank Edict*. Working title.

**Current phase: building v1.** Single player against three AI opponents, mobile-first in the browser, with iOS and Android to follow. The design discussion is finished and the look is locked. The rules engine and AI (M1) are built and play headless; the 3D table comes next.

## Start here

- [`CLAUDE.md`](CLAUDE.md): brief for agents working in this repo (build mode, SOP, rules)
- [`docs/v1-spec.md`](docs/v1-spec.md): v1 scope, stack, architecture, mobile budgets, milestones
- [`docs/events.md`](docs/events.md): the core event and intent schema
- [`docs/art-direction.md`](docs/art-direction.md): the look, Sunshower and Storm Lantern, with concept art in [`docs/art/`](docs/art/)
- [`docs/tiles.md`](docs/tiles.md): tile themes (in redesign)

## The world

- [`docs/lore/universe.md`](docs/lore/universe.md): the universe, the central myth, the rules of the chair, the blank tile
- [`docs/lore/regions.md`](docs/lore/regions.md): the six regions
- [`docs/lore/cast.md`](docs/lore/cast.md): the cast, and the three v1 opponents
- [`docs/lore/skins.md`](docs/lore/skins.md): the eight tile sets

## Background

- [`vision.md`](vision.md): the original idea and the game around mahjong
- [`bible/index.html`](bible/index.html): the visual game bible from the discussion phase (open in a browser)

## Build status

Milestone by milestone, through pull requests. The plan is [`docs/plans/v1-plan.md`](docs/plans/v1-plan.md); what each phase delivered is in [`docs/completions/`](docs/completions/), and [`docs/changelog.md`](docs/changelog.md) has one entry per PR.

| | Milestone | State |
| --- | --- | --- |
| M1 | Core rules and AI, playable headless | Built ([completion doc](docs/completions/phase-1-core.md)) |
| M2 | 3D table and a playable hand on a phone viewport | Not started |
| M3 | Juice, polish and the win cinematic | Not started |

## Run it

Needs Node 22 or later and pnpm.

```
pnpm install
pnpm typecheck        # src/core on its own (no DOM, no Node), then everything
pnpm test             # Vitest: unit suites, golden scenarios, 1,000-hand soak
pnpm build            # M1: bundles src/core as a library
```

There is no screen yet. M1 is played from the command line:

```
pnpm play --seed 7                      # one hand, four AI seats, full transcript
pnpm play --seed 7 --mode round         # a full round
pnpm play --seed 7 --seat0 auto:kai --view 0    # seat 0 asked like a player; print only what seat 0 may see
pnpm play --scenario tests/scenarios/priority-pong-beats-chow.json
pnpm play --help
pnpm ai:stats                           # win, deal-in and claim rates over 1,000 seeded hands
```

## Layout

| Path | Holds |
| --- | --- |
| `src/core/` | The rules engine and AI. Pure, seeded, no DOM or browser imports. Ports to C# |
| `config/` | Rules numbers, the tai table, AI profiles and weights, as JSON ([notes](config/README.md)) |
| `src/headless/` | Transcript, play loop, scenario runner, command line |
| `tests/` | Vitest suites. `tests/scenarios/` are the language-neutral golden scenarios |
| `scripts/` | Scenario recorder, AI statistics |
