# Core events and intents (v1 schema)

The contract between the rules engine (`src/core/`) and everything that shows it (`src/render/`, `src/ui/`, tests, and later a Unity client).

**Status: implemented in M1.** This file matches the code. `src/core/schema.ts` lists the same fields as data, and `tests/schema-doc.test.ts` fails if this file, that list and the events the engine really emits ever disagree. When one changes, change the others in the same PR.

---

## The rules of the contract

1. **Core emits events. Clients send intents.** There is no other channel.
2. **The renderer never mutates core state.** It does not compute legal moves and does not decide outcomes. It plays events and sends back intents.
3. **Core has no clock.** One intent in, a list of events out, synchronously. Pacing, animation time, AI "thinking" pauses, hit-stop and slow-motion all belong to the client and are driven by config.
4. **Core is deterministic.** The same config, catalog, seed and intents always produce the same events, in TypeScript today and in C# later.
5. **Everything is plain data.** Events and intents are JSON-serialisable objects made of strings, integers, booleans, arrays and nulls. No classes, functions, dates, floats or undefined values cross the boundary.
6. **Core decides what is legal.** When it needs a decision it lists the legal intents. A client answers with one of them.

## The API

```
createGame(config, catalog)  -> { state, events }   start a game
submit(state, intent)        -> events              apply one intent
viewFor(events, seat)        -> events              hide what that seat may not see
```

- `state` is core's own plain-data state. A client holds it only to hand it back to `submit`. It never reads rules out of it and never writes to it.
- `catalog` is the content of `config/` (rules and AI data), loaded by the host and passed in. Core reads no files.
- Each call returns the events it produced, in order. `createGame` and `submit` play forward until a seat that core does not play has to decide, or the game is over.
- Helpers for hosts: `pendingSeats(state)`, `pendingOptions(state, seat)`, `isGameOver(state)`, and `suggestIntent(state, seat, profile)`, which returns what an AI with that profile would answer to the open request (for hints, autoplay and the debug step function).

AI seats are played inside core. Their decisions appear in the stream as ordinary events; a client is never asked for them.

### Game config

```json
{
  "rules": "sg-v1",
  "seed": 12345,
  "seats": [
    { "controller": "human" },
    { "controller": "ai", "profile": "kai" },
    { "controller": "ai", "profile": "ah-ma" },
    { "controller": "ai", "profile": "pak-rahim" }
  ],
  "firstDealer": 0,
  "maxHands": null,
  "wall": null
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `rules` | string | A rules id from the catalog. `"sg-v1"` |
| `seed` | integer | `0` to `4294967295` |
| `seats` | array of 4 | `controller` is `"human"`, `"ai"` or `"scripted"`. An `"ai"` seat needs a `profile` id from the catalog. `"human"` and `"scripted"` are the same to core: both are asked for intents. `"scripted"` marks a seat driven by a test or a scenario file |
| `firstDealer` | seat, optional | Who deals the first hand. Default `0` |
| `maxHands` | integer or null, optional | Stop after this many hands. Default `null`: play the whole game |
| `wall` | array of 148 kind codes or null, optional | An explicit wall for hand `0`, replacing the shuffle. Later hands are shuffled from the seed as usual. Default `null` |

`createGame` throws on a config or catalog it cannot use. That is a host error, not something that happens in play.

---

## Shared types

### Seat

An integer `0` to `3`, fixed for the whole game, in turn order. In v1 seat `0` is the human player. A seat's wind is derived, never stored twice:

```
wind index = (seat - dealer + 4) mod 4      0 East, 1 South, 2 West, 3 North
```

Winds are written as `"E"`, `"S"`, `"W"`, `"N"`.

### Tile

```json
{ "id": 57, "kind": "B3" }
```

- `id`: integer `0` to `147`. It is the tile's position in the wall at the start of the hand, so it identifies one physical tile for the whole hand without revealing what it is. Ids start again with each hand.
- `kind`: one of the codes below, or `null` when the viewer is not allowed to see the face.

| Codes | Tiles | Copies |
| --- | --- | --- |
| `C1` to `C9` | Characters 萬 (the Myriads) | 4 each |
| `D1` to `D9` | Dots 筒 (the Wells) | 4 each |
| `B1` to `B9` | Bamboo 索 (the Fleets) | 4 each |
| `HE` `HS` `HW` `HN` | Winds 東 南 西 北 | 4 each |
| `HZ` `HF` `HB` | Dragons 中 發 白 | 4 each |
| `F1` to `F4` | Flowers 梅 蘭 菊 竹 | 1 each |
| `S1` to `S4` | Seasons 春 夏 秋 冬 | 1 each |
| `AC` `AM` `AR` `AP` | Animals: cat, mouse, rooster, centipede | 1 each |

That is 34 playing kinds × 4 = 136, plus 12 bonus tiles = 148. Flower and season numbers 1 to 4 belong to East, South, West and North. The order of this table, read top to bottom and left to right, is **table order**: every fixed ordering and tie-break in core is defined by it.

### Meld

```json
{ "type": "pong", "tiles": [ {"id": 12, "kind": "HZ"}, {"id": 40, "kind": "HZ"}, {"id": 91, "kind": "HZ"} ], "concealed": false, "from": 2 }
```

- `type`: `"chow"`, `"pong"` or `"kong"`.
- `tiles`: three tiles, or four for a kong, in table order and then by id. A chow is therefore low to high.
- `concealed`: `true` for a concealed kong. Also `true` for the sets in `won.sets` that were formed in the winner's hand (see `won`).
- `from`: the seat whose discard completed it, or `null`. An added kong keeps the `from` of the pong it grew out of.

### Envelope

Every event has:

```json
{ "seq": 41, "type": "discarded", ... }
```

`seq` is an integer that starts at `0` for a game and increases by one per event. Events are totally ordered by `seq`. In every event, `seq` and `type` come first and the other fields follow in the order of the tables below.

---

## Events

Every tile field is a Tile object as above.

### `gameStarted`

| Field | Type | Meaning |
| --- | --- | --- |
| `rules` | string | Rules id, `"sg-v1"` |
| `seed` | integer | Seed for the whole game |
| `seats` | array of 4 | `{ "seat", "controller", "profile" }`. `profile` is the AI profile id, or `null` for a seat core does not play |

### `handStarted`

| Field | Type | Meaning |
| --- | --- | --- |
| `hand` | integer | Hand number in this game, from 0 |
| `roundWind` | wind | Prevailing wind |
| `dealer` | seat | Who is East this hand |
| `dealerStreak` | integer | Consecutive hands this dealer has kept the deal, 0 on its first |
| `wallSize` | integer | 148 |
| `deadWall` | integer | Tiles that are never drawn, 15 |

### `dealt`

| Field | Type | Meaning |
| --- | --- | --- |
| `hands` | array of 4 arrays | Thirteen tiles per seat, indexed by seat, each in ascending `id` order |

The dealer's fourteenth tile arrives as the first front `drew`. In a seat's view, other seats' tiles have `kind: null`. Listing by id, not by face, means the order gives nothing away.

### `flower`

A bonus tile (flower, season or animal) is set aside, face up.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who revealed it |
| `tile` | tile | The bonus tile |

Followed at once by a `drew` with `from: "back"` and `reason: "flower"` for the same seat. The one exception: if no drawable tile is left, the hand is drawn and `handDrawn` follows instead.

### `drew`

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who drew |
| `tile` | tile | `kind: null` in other seats' views |
| `from` | `"front"` or `"back"` | Normal draw, or replacement from the back of the wall |
| `reason` | `"turn"`, `"flower"` or `"kong"` | Why |
| `wallLeft` | integer | Drawable tiles left after this draw |

When the drawn tile is itself a bonus tile, a `flower` for it follows at once, then another `drew` from the back.

### `intentRequested`

Core needs a decision from a seat it does not play. Nothing else happens until every open request is answered.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who must answer |
| `context` | `"turn"`, `"claim"` or `"handEnd"` | Own turn, a reaction to a discard, or waiting to continue |
| `tile` | tile or null | The discard being reacted to, when `context` is `"claim"` |
| `options` | array of intents | Every legal answer, fully formed |

- `"turn"`: options are `win` (if any), then `kong` options in table order, then one `discard` per tile in the hand, in table order and then by id.
- `"claim"`: only seats that can do something with the discard are asked. Options are `win`, `kong`, `pong`, `chow` options from the lowest run up, then `pass`, keeping only those that apply. When several seats core does not play can act on one discard, each gets its own request, in turn order from the discarder, and core waits for all of them.
- `"handEnd"`: the single option `nextHand`, sent to the lowest-numbered seat that core does not play. With four AI seats no request is sent and the game runs on.

### `discarded`

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who discarded |
| `tile` | tile | Always visible |
| `wallLeft` | integer | Drawable tiles left |

### `claimed`

A discard was taken to form an exposed meld.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who claimed |
| `from` | seat | Whose discard |
| `claim` | `"chow"`, `"pong"` or `"kong"` | What was called |
| `tile` | tile | The claimed discard |
| `meld` | meld | The resulting meld |

After a chow or pong the claimer must discard: on that turn it is offered discards only. A claimed kong is followed by a `drew` with `reason: "kong"`.

### `kongDeclared`

A kong made on the player's own turn, straight after a draw.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who declared |
| `kongType` | `"concealed"` or `"added"` | Four from the hand, or a fourth tile added to an exposed pong |
| `meld` | meld | The resulting meld. For a concealed kong, tiles have `kind: null` in other seats' views. The faces are shown by `won` (the winner's) and by `handEnded` (everyone's) |

Followed by a `drew` with `reason: "kong"`. A kong needs a replacement tile, so no kong of any type is offered when `wallLeft` is 0.

### `won`

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | The winner |
| `winType` | `"selfDraw"`, `"discard"` or `"replacement"` | Own draw from the front, someone's discard, or a replacement tile from the back after a flower or kong |
| `from` | seat or null | The shooter, when `winType` is `"discard"` |
| `tile` | tile | The winning tile |
| `concealed` | array of tiles | The winner's concealed tiles, including the winning tile, in table order and then by id |
| `melds` | array of melds | The winner's exposed melds and kongs, in the order they were made |
| `bonus` | array of tiles | The winner's flowers, seasons and animals, in the order they were set aside |
| `sets` | array of 4 melds | The decomposition that was scored. First the melds on the table, as in `melds`. Then the sets found in the concealed tiles, each with `concealed: true` and `from: null`, including the set the winning tile completed |
| `pair` | array of 2 tiles | The pair |
| `special` | string or null | Always `null` in v1. Reserved for `"heavenly"` and `"earthly"` |

### `scored`

Always follows `won`.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | The winner |
| `tai` | integer | Tai counted, after the cap |
| `taiUncapped` | integer | Tai before the cap |
| `items` | array | `{ "rule", "count", "tai" }`, one per rule that applied, in tai table order. `rule` is an id from the tai table, `count` is how many times it applied and `tai` is the total for that rule |
| `payments` | array | `{ "from", "to", "amount" }`. One entry for a discard win (the shooter). Three for a self-drawn or replacement win, in turn order after the winner |
| `scores` | array of 4 integers | Running totals after this hand, indexed by seat |

### `handDrawn`

The hand ended with no winner.

| Field | Type | Meaning |
| --- | --- | --- |
| `reason` | `"wallExhausted"` | The only reason in v1 |
| `wallLeft` | integer | 0 |

Emitted when a seat has to draw and no drawable tile is left. The last drawable tile is drawn and discarded, and may be claimed, before this happens.

### `handEnded`

| Field | Type | Meaning |
| --- | --- | --- |
| `result` | `"win"` or `"draw"` | |
| `hands` | array of 4 arrays | Every seat's concealed tiles, now visible to all. The winner's include the winning tile |
| `melds` | array of 4 arrays | Every seat's melds, with concealed kongs now shown |
| `dealerStays` | boolean | Whether the deal is kept |
| `nextDealer` | seat | Dealer of the next hand |

Followed by `intentRequested` with `context: "handEnd"` (unless all four seats are AI), then by `handStarted` or `gameEnded`.

### `gameEnded`

| Field | Type | Meaning |
| --- | --- | --- |
| `handsPlayed` | integer | |
| `scores` | array of 4 integers | Final totals |

### `intentRejected`

The intent could not be accepted. Apart from `seq`, which advances by one for the rejection itself like for any other event, state is unchanged and any open request stands. It is the only event `submit` returns in that case.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who sent it, or `-1` if the intent's `seat` is not a seat |
| `intent` | intent | What was sent |
| `reason` | string | `"notYourTurn"`: that seat is not being asked. `"notOffered"`: the seat is being asked, but this is not one of its options. `"gameOver"`: the game has ended |

---

## Intents

An intent is what a seat wants to do. **A client must send back one of the objects from the latest `intentRequested.options`.** It never builds an intent from its own reading of the table. Core compares by value, so a copy is as good as the original.

In every intent, `type` comes first and the other fields follow in the order below.

| Intent | Fields | Notes | Offered when |
| --- | --- | --- | --- |
| `discard` | `seat`, `tileId` | | Own turn. One option per tile in the hand |
| `chow` | `seat`, `tileIds` | The two tiles from the hand, low to high | The seat before in turn order discarded. One option per possible run, using the lowest-id tile of each kind |
| `pong` | `seat` | Core uses the two lowest-id tiles of the kind | Anyone else discarded a tile the seat holds two of |
| `kong` | `seat`, `kongType`, `kind` | `kongType` is `"exposed"`, `"concealed"` or `"added"`. `kind` is the kind code | A discard completes four (`"exposed"`), or on own turn straight after a draw: four in hand (`"concealed"`), or the fourth tile of an exposed pong (`"added"`). Never when `wallLeft` is 0 |
| `win` | `seat` | | Own draw or a discard completes four sets and a pair worth at least the minimum tai |
| `pass` | `seat` | | Any claim request |
| `nextHand` | `seat` | | After `handEnded` |

Example:

```json
{ "type": "chow", "seat": 0, "tileIds": [33, 61] }
```

On its own turn a seat declines a win or a kong simply by discarding.

**Claim priority is resolved by core**, not by who answers first: win beats pong and kong, which beat chow. If two seats can win on the same discard, the one nearest the discarder in turn order wins. A seat that asked for a pong and lost to a win simply sees the `won` event instead of its `claimed` event.

---

## Order of events

A hand always has this outline. Indented lines repeat.

```
handStarted
dealt
  flower, drew(back)            dealt bonus tiles: dealer first, each seat's in id order
drew(front)                     the dealer's fourteenth tile
  intentRequested(turn)         seats core does not play
  discarded | kongDeclared | won
  intentRequested(claim)        seats core does not play, if they can act
  claimed | drew(front)
won, scored   or   handDrawn
handEnded
intentRequested(handEnd)
```

A replacement tile that is itself a bonus tile is set aside and replaced at once, before anything else happens: `flower, drew(back), flower, drew(back)`. This holds during the deal and on a turn.

**The deal.** Tiles leave the front of the wall in the traditional pattern: three passes of four tiles to each seat starting with the dealer, then one tile each. So wall positions 0 to 3 go to the dealer, 4 to 7 to the next seat, and so on through position 47; positions 48 to 51 go one each, dealer first. Position 52 is the dealer's first draw. Replacement tiles come from position 147 downward.

**The end of the wall.** `wallLeft` is the tiles between the front and back positions, less `deadWall`. A hand is drawn when a seat must draw and `wallLeft` is 0.

**The deal passing.** East keeps the deal on an East win or a draw (`dealerStreak` goes up by one). Otherwise the next seat in turn order becomes East. The game ends when the deal has passed four times per round in the rules config.

---

## Hidden information

Core's own stream is complete: every `kind` is filled in. That full stream is what tests and the River Record use.

A client for one seat receives `viewFor(events, seat)`:

- `dealt` and `drew`: other seats' tiles have `kind: null`.
- `kongDeclared`: another seat's concealed kong has `kind: null` on all four tiles.
- `intentRequested` and `intentRejected` addressed to other seats are **left out**, because their options would give a hand away. `seq` therefore has gaps in a view; the values still match the full stream.
- An `intentRejected` with `seat: -1` (the intent named no real seat) is kept in **every** seat's view. It reveals nothing, and it means a client that sends a malformed intent always sees the rejection in its own view.
- Everything else is public and unchanged: flowers, discards, claimed melds, `won`, `scored` and `handEnded`, which reveals everything.

The v1 renderer must consume the seat-0 view, not the full stream, so that nothing on screen can leak a hidden tile by accident.

The AI is held to the same rule by a different route: every AI decision is made from an `AiView` built for its seat (own tiles, melds and bonus tiles on the table, the discards, the wall count), never from core's state.

---

## Determinism

These are part of the contract, because a C# port must reproduce them exactly. The reference implementation is `src/core/rng.ts` and `src/core/wall.ts`; values are pinned in `tests/wall.test.ts`.

- **Random numbers:** `mulberry32` on unsigned 32-bit integers. State `a` starts as the seed. Each call:

  ```
  a = (a + 0x6D2B79F5) mod 2^32
  t = a
  t = imul(t XOR (t >>> 15), t OR 1)
  t = t XOR (t + imul(t XOR (t >>> 7), t OR 61))      (32-bit)
  return (t XOR (t >>> 14)) as unsigned 32-bit
  ```

  `imul` is 32-bit multiplication keeping the low 32 bits, and `>>>` is an unsigned shift.
- **Each hand** has its own generator, so a hand can be replayed alone. Its seed is `mix32(gameSeed XOR mix32(imul(hand + 1, 0x9E3779B9)))`, where `mix32` is the murmur3 finaliser: `h ^= h >>> 16; h = imul(h, 0x85EBCA6B); h ^= h >>> 13; h = imul(h, 0xC2B2AE35); h ^= h >>> 16`.
- **Shuffle:** the 148 tiles start in table order (four copies of each playing kind, then the bonus tiles) and are shuffled by Fisher–Yates from the last index down: for `i` from 147 to 1, swap positions `i` and `next() mod (i + 1)`. The result is the wall; a tile's position is its `id`.
- **Integers only.** No floats in rules, scoring or AI choices. Division truncates toward zero.
- **Fixed tie-breaks.** Hands are kept in table order, then by id. When a hand can be read as a win in more than one way, the reading with the most tai is scored; between equal readings the first in this order wins: pair kind in table order, then sets taken from the lowest tile up, a pong before a run. AI choices are integers compared in a fixed order, with ties going to the earlier option or the lower kind in table order. Nothing depends on the iteration order of a map or set, or on a sort being stable.
- **No time, no locale, no environment** inside core.

---

## Golden scenarios

Language-neutral tests live in `tests/scenarios/` as JSON. Vitest runs them now (`tests/scenarios.test.ts`); a C# port can run the same files.

```json
{
  "schema": 1,
  "name": "priority-pong-beats-chow",
  "description": "East throws C3. South asks to chow and West asks to pong. South answers first. The pong takes the tile.",
  "config": {
    "rules": "sg-v1",
    "seed": 1,
    "seats": [
      { "controller": "scripted" },
      { "controller": "scripted" },
      { "controller": "scripted" },
      { "controller": "scripted" }
    ],
    "firstDealer": 0,
    "maxHands": 1
  },
  "wall": ["C1", "C4", "..."],
  "intents": [
    { "type": "discard", "seat": 0, "tileId": 52 }
  ],
  "expect": {
    "events": [],
    "scores": [0, 0, 0, 0]
  }
}
```

- `config` is a game config as above, without `wall`.
- `wall` is `null`, or an explicit list of 148 kind codes in wall order for hand 0. It lets a rules case be set up directly instead of hunted for by seed.
- `intents` are submitted in order, one `submit` each. Seats with controller `"ai"` are played by core and need none.
- `expect.events` is the full, unredacted stream: everything `createGame` returned, then everything each `submit` returned. `expect.scores` is the running totals after the last event.
- A scenario fails if any event differs in any field. A scenario need not finish its hand.

The files are written by `pnpm scenarios:record` (`scripts/record-scenarios.ts`), where each scenario is a short script with a check of what it is meant to prove. `pnpm scenarios:record --check` reports files that no longer match what the script produces.

---

## Reserved for later

Not in v1, named here so the schema does not need breaking to add them: instant payments during a hand (animal pairs, kongs), robbing a kong as a `winType`, the `special` wins, a committed wall hash in `handStarted` for the River Record, and region house rules as extra `rules` ids.
