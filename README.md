# Heavenly Hand (天胡)

A premium Singapore-style mahjong game set in the world of *The Blank Edict*. Working title.

**Current phase: building v1.** Single player against three AI opponents, mobile-first in the browser (portrait first, landscape supported), with iOS and Android to follow. The design discussion is finished and the look is locked. The rules engine and AI (M1) are merged. The play space and a playable hand (M2) are built on `feat/m2-table` and in review.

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

Milestone by milestone, through pull requests. The plans are [`docs/plans/v1-plan.md`](docs/plans/v1-plan.md) and [`docs/plans/m2-table-plan.md`](docs/plans/m2-table-plan.md); what each phase delivered is in [`docs/completions/`](docs/completions/), and [`docs/changelog.md`](docs/changelog.md) has one entry per PR.

| | Milestone | State |
| --- | --- | --- |
| M1 | Core rules and AI, playable headless | Built ([completion doc](docs/completions/phase-1-core.md)) |
| M2 | The 3D play space and a playable hand on a phone, upright or on its side | Built, in review ([completion doc](docs/completions/phase-2-table.md)) |
| M3 | Juice, polish and the win cinematic | Not started |

## Run it

Needs Node 22 or later and pnpm.

```
pnpm install
pnpm dev              # the game at http://127.0.0.1:5173
pnpm typecheck        # src/core on its own (no DOM, no Node), then everything
pnpm test             # Vitest: rules, AI, golden scenarios, soak, and the client's model, layout and import rules
pnpm build            # the app, into dist/ (relative paths: it runs from a file bundle too)
pnpm preview          # serve dist/ at http://127.0.0.1:4173
pnpm e2e              # build, then the Playwright journey: 390 x 844 and 844 x 390, touch, one worker, one browser
pnpm budget           # draw calls and gzipped initial download, against the mobile budgets
pnpm build:core       # src/core alone as a library
```

Play is touch-first, upright or sideways: tap a tile to lift it out of your hand and see it larger, tap it again or flick it up to discard. Chow, Pong, Kong, Win and Pass appear as buttons when the rules offer them.

Useful addresses (all optional, see [`docs/v1-spec.md`](docs/v1-spec.md) section 10):

```
/?seed=2027                 that seed, straight to the game
/?scene=deal                a fresh deal          /?scene=claim   a pong-or-chow decision
/?scene=win                 Win is offered        /?theme=storm-lantern
/?back=green                green tile backs      /?speed=4       faster pacing
/?seed=11&auto=16&scale=1   sixteen of your moves played for you, at full resolution: a mid-hand view
```

Every page has an address, for screenshots. Each works upright (390 x 844) and sideways (844 x 390); add `&scale=1` on a machine with no GPU.

| Page | Address |
| --- | --- |
| Boot, loading | `/?screen=loading` |
| Menu | `/?screen=menu` (or just `/`) |
| Settings | `/?screen=settings` |
| Theme | `/?screen=theme` |
| Deal | `/?scene=deal` |
| Claim prompt | `/?scene=claim` |
| Win offered | `/?scene=win` |
| Result at the end of a hand | `/?screen=results` |
| Final scores at the end of the round | `/?screen=final&speed=20` (plays a whole round first) |
| Pause menu over a game | `/?scene=deal&screen=menu` |

In the browser console, `__hh` shows the seed, the table model and the frame counters, and `__hh.step()` plays a sensible move for you.

The rules engine also plays without a screen:

```
pnpm play --seed 7                      # one hand, four AI seats, full transcript
pnpm play --seed 7 --mode round         # a full round
pnpm play --seed 7 --seat0 auto:kai --view 0    # seat 0 asked like a player; print only what seat 0 may see
pnpm play --scenario tests/scenarios/priority-pong-beats-chow.json
pnpm play --help
pnpm ai:stats                           # win, deal-in and claim rates over 1,000 seeded hands
```

Content is rebuilt with `pnpm assets` (the placeholder tile atlas and the portrait cards, from sources in the repo) and `pnpm scenes` (the three named scenes). Their outputs are committed, so a build needs no image tools.

**Headless machines.** The journey and the budget report need Chromium (`pnpm exec playwright install chromium`). With no GPU it renders WebGL in software, which is slow but correct; the tests speed the pacing up and fix the resolution scale for that reason. If the machine lacks Chromium's system libraries and you cannot install them, unpack them somewhere and set `HH_BROWSER_LIBS` to that folder.

## Layout

| Path | Holds |
| --- | --- |
| `src/core/` | The rules engine and AI. Pure, seeded, no DOM or browser imports. Ports to C# |
| `src/app/` | Boot, the game session (the only client code that calls core), scenes, settings, `window.__hh` |
| `src/table/` | The client's picture of the table, the event pacer, the choices offered to the player |
| `src/render/` | The 3D scene in three.js: camera fit, the portrait and landscape layouts, tiles, the ground and its centre glow, rain |
| `src/input/` | Touch gestures on the hand |
| `src/ui/` | The HUD and menus, as DOM above the canvas |
| `src/theme/` | Theme and tileset data, the tile atlas interface |
| `config/` | Rules, tai table and AI for core; pacing, the two layouts, themes, tilesets and scenes for the client ([notes](config/README.md)) |
| `assets/` | The tile atlas, portrait cards and fonts the build ships |
| `src/headless/` | Transcript, play loop, scenario runner, command line |
| `tests/` | Vitest suites. `tests/scenarios/` are the language-neutral golden scenarios |
| `e2e/` | The Playwright journey |
| `scripts/` | Scenario recorder, AI statistics, asset and scene builders, the budget report |
