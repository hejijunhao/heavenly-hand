# Heavenly Hand (天胡) — Vision

> Working title. Alternatives: *Thirteen Wonders*, *Jade & Bone*. Name availability not yet checked.
> Publisher: a separate games label (name TBD — avoid anything near Königsberg / Kongsberg). Not Kamino.

> **Status:** the discussion phase is over. The world and the look are locked and the project is now building v1 (single player against three AI, mobile-first web). This file remains the original idea and the plan for the game around mahjong.
>
> - World and cast: [docs/lore/](docs/lore/universe.md) (*The Blank Edict*)
> - Look: [docs/art-direction.md](docs/art-direction.md) (Sunshower, with Storm Lantern as the alternate theme)
> - v1 scope, stack and architecture: [docs/v1-spec.md](docs/v1-spec.md), with the core event schema in [docs/events.md](docs/events.md)
> - Tiles: [docs/tiles.md](docs/tiles.md)

## One line

A premium Singapore-style mahjong game — free to play against AI and in multiplayer — where mahjong is the core action and the game is everything wrapped around it: collectibles, points, challenges, characters and status.

## What it is not

- Not a casino. No gold-and-red slot-machine chrome, no cash-out, no gambling loop.
- Not "another mahjong app". The rules are table stakes; the reason to play the next hand is the meta layer.

## The two things that matter first

1. **Lore / design** — the world, the idea, the characters, the style, the branding, the aesthetics.
2. **Game mechanics** — not mahjong rules, but the game *around* mahjong: collectibles, points, challenges, progression, status. We gamify the game.

Engine, stack and platforms were deferred while these were discussed. They are now decided for v1: TypeScript and Three.js in the browser, mobile first, with Capacitor for iOS and Android later. See [docs/v1-spec.md](docs/v1-spec.md).

---

## 1. Lore & design (starting point)

> Now locked: the world is *The Blank Edict* ([docs/lore/](docs/lore/universe.md)) and the look is Sunshower and Storm Lantern ([docs/art-direction.md](docs/art-direction.md)). The notes below are the starting point they grew from. The three archetypes became Su Wanqing ("Ah Ma"), Pak Rahim and Kavitha, and the limited sets became the eight sets in [docs/lore/skins.md](docs/lore/skins.md).

### Aesthetic
- Tactile and material, not casino. Heavy bone / bamboo tiles, real recorded clack, textured felt.
- Warm Singapore shophouse / kopitiam light.
- **Limited sets break the baseline**: jade, enamel, brushed steel, ink-wash, a retro-futurist chrome set (F84 style: industrial, Dieter Rams, aerospace), artist collaborations.

### Characters (AI opponents as a cast, not difficulty levels)
- **The defensive aunty** — never feeds you a tile, wins slow and small.
- **The reckless uncle** — chases big hands, explodes or collapses.
- **The sharp student** — plays by the numbers, reads discards.
- More to come. Each character should have a story, a table, and a play style that *is* their personality.

### Open questions — lore
- What is the world? Contemporary Singapore, a heightened/mythic Singapore, something else?
- Is there a narrative spine (a campaign, a parlour you build, a family story) or is the lore ambient?
- Who is the player in this world?
- What does 天胡 (Heavenly Hand — winning on the deal) mean as a brand promise?
- Brand: wordmark, tone of voice, label identity.

---

## 2. Mechanics — the game around mahjong (starting point)

### Rules base
- Proper Singapore rules: 148 tiles incl. animals and flowers, tai cap, animal bites, shooter-pays.
- House-rule toggles later.

### Modes
- **Practice** vs three AI opponents.
- **Character ladder** — climb through the cast of AI personalities.
- **Private friend tables.**
- **Ranked** — MMR that cannot be bought. Anti-collusion in multiplayer.

### Points (the fuel)
- Points are table stakes. Daily free allowance.
- Points can be bought, but points, packs and items are strictly **non-cashable, non-tradeable, non-giftable** (keeps it outside Singapore's Gambling Control Act — still needs a lawyer check, published pack odds, and a 17+/18+ store rating).
- Losing costs fuel, never progress.

### Mastery (the progress)
- A skill-based progress bar fills from *playing well* — not only from winning big. Defending, reading discards, closing a hand all count.
- Tiers unlock packs of themed tiles.

### Collectibles
- **Tile sets** — complete a 144-tile limited set to unlock its full table: skin, felt, tile sound, shuffle animation.
- **Dust** — duplicates break down into dust; dust crafts a specific missing tile.
- **Hands of record** — rare hands trigger a cinematic and are saved as a replayable trophy. Cannot be bought.
- **Characters** — unlocked by beating them; brings their story and their table.

### Challenges
- **Daily** — three small ones ("win all bamboo", "a full round without feeding a discard").
- **Weekly** — a themed table with a twist.
- **Character challenges** — beat the aunty at her own defensive game.
- **Seasonal events** — Lunar New Year, Mid-Autumn, etc., each with an event-only limited set.

### Status
- Ranked MMR, public best hands, your table setup as identity at friends' tables.

### Design rule
**Money buys time at the table. Everything you show off is earned by playing.**

### Open questions — mechanics
- What is the primary meta loop — collection, character ladder, a parlour you build, or a season pass?
- How do points, mastery and dust interact without becoming three confusing currencies?
- What makes a session feel complete in 10 minutes?
- What is the screenshot moment?
- What are the retention hooks without dark patterns?

---

## Platforms
Target iOS and Android, ideally Windows and macOS. The v1 decision is web plus Capacitor: a mobile-first browser build now, wrapped for iOS and Android before launch. Unity is reconsidered when rigged 3D characters arrive, and the code is kept portable for that. See [docs/v1-spec.md](docs/v1-spec.md).

## Process
Discussion between Phil, Nova (game engineer) and a Claude agent in the `heavenly-hand` Herdr workspace on kamino-one. Lore/design first, then mechanics. The visual game bible from that phase lives in `bible/index.html`.

The build phase follows the SOP in `CLAUDE.md`: a plan, a `feat/` branch, a completion doc, review rounds and a pull request that Phil merges.
