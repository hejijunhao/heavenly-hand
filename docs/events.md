# Core events and intents (v1 schema draft)

The contract between the rules engine (`src/core/`) and everything that shows it (`src/render/`, `src/ui/`, tests, and later a Unity client).

**Status: draft.** Written before any code. M1 may refine it. When the code and this file disagree, fix one of them in the same PR: this file is kept in sync.

---

## The rules of the contract

1. **Core emits events. Clients send intents.** There is no other channel.
2. **The renderer never mutates core state.** It does not hold a writable reference to it, does not compute legal moves, and does not decide outcomes. It plays events and sends back intents.
3. **Core has no clock.** One intent in, a list of events out, synchronously. Pacing, animation time, AI "thinking" pauses, hit-stop and slow-motion all belong to the client and are driven by config.
4. **Core is deterministic.** The same config, seed and intents always produce the same events, in TypeScript today and in C# later.
5. **Everything is plain data.** Events and intents are JSON-serialisable objects made of strings, integers, booleans, arrays and nulls. No classes, functions, dates, floats or undefined values cross the boundary.
6. **Core decides what is legal.** When it needs a decision it lists the legal intents. A client answers with one of them.

The shape of the API (names may change in M1, the shape should not):

```
createGame(config)          -> { events }     start a game
submit(intent)              -> { events }     apply one intent
viewFor(events, seat)       -> events         hide what that seat may not see
```

AI seats are played inside core. Their decisions appear in the stream as ordinary events; a client is never asked for them.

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

- `id`: integer `0` to `147`. It is the tile's position in the shuffled wall at the start of the hand, so it identifies one physical tile for the whole hand without revealing what it is.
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

That is 34 playing kinds × 4 = 136, plus 12 bonus tiles = 148. Flower and season numbers 1 to 4 belong to East, South, West and North.

### Meld

```json
{ "type": "pong", "tiles": [ {"id": 12, "kind": "HZ"}, {"id": 40, "kind": "HZ"}, {"id": 91, "kind": "HZ"} ], "concealed": false, "from": 2 }
```

- `type`: `"chow"`, `"pong"` or `"kong"`.
- `tiles`: three tiles, or four for a kong. A chow is listed low to high.
- `concealed`: `true` only for a concealed kong.
- `from`: the seat whose discard completed it, or `null`.

### Envelope

Every event has:

```json
{ "seq": 41, "type": "discarded", ... }
```

`seq` is an integer that starts at `0` for a game and increases by one per event. Events are totally ordered by `seq`.

---

## Events

Field names are final unless marked *draft*. Every tile field is a Tile object as above.

### `gameStarted`

| Field | Type | Meaning |
| --- | --- | --- |
| `rules` | string | Rules id, `"sg-v1"` |
| `seed` | integer | Seed for the whole game |
| `seats` | array of 4 | `{ "seat", "controller": "human" or "ai", "profile": string or null }` |

### `handStarted`

| Field | Type | Meaning |
| --- | --- | --- |
| `hand` | integer | Hand number in this game, from 0 |
| `roundWind` | wind | Prevailing wind |
| `dealer` | seat | Who is East this hand |
| `dealerStreak` | integer | Consecutive hands this dealer has kept the deal |
| `wallSize` | integer | 148 |
| `deadWall` | integer | Tiles that are never drawn, 15 |

### `dealt`

| Field | Type | Meaning |
| --- | --- | --- |
| `hands` | array of 4 arrays | Thirteen tiles per seat, indexed by seat |

The dealer's fourteenth tile arrives as the first `drew`. In a seat's view, other seats' tiles have `kind: null`.

### `flower`

A bonus tile (flower, season or animal) is set aside, face up.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who revealed it |
| `tile` | tile | The bonus tile |

Always followed by a `drew` with `from: "back"` and `reason: "flower"` for the same seat.

### `drew`

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who drew |
| `tile` | tile | `kind: null` in other seats' views |
| `from` | `"front"` or `"back"` | Normal draw, or replacement from the back of the wall |
| `reason` | `"turn"`, `"flower"` or `"kong"` | Why |
| `wallLeft` | integer | Drawable tiles left after this draw |

### `intentRequested`

Core needs a decision from a human seat. Nothing else happens until it is answered.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who must answer |
| `context` | `"turn"`, `"claim"` or `"handEnd"` | Own turn, a reaction to a discard, or waiting to continue |
| `tile` | tile or null | The discard being reacted to, when `context` is `"claim"` |
| `options` | array of intents | Every legal answer, fully formed |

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

A claimed kong is followed by a `drew` with `reason: "kong"`.

### `kongDeclared`

A kong made on the player's own turn.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who declared |
| `kongType` | `"concealed"` or `"added"` | Four from the hand, or a fourth tile added to an exposed pong |
| `meld` | meld | The resulting meld. For a concealed kong, tiles have `kind: null` in other seats' views until the hand ends (*draft*) |

Followed by a `drew` with `reason: "kong"`.

### `won`

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | The winner |
| `winType` | `"selfDraw"`, `"discard"` or `"replacement"` | Own draw, someone's discard, or a replacement tile after a flower or kong |
| `from` | seat or null | The shooter, when `winType` is `"discard"` |
| `tile` | tile | The winning tile |
| `concealed` | array of tiles | The winner's concealed tiles, including the winning tile |
| `melds` | array of melds | The winner's exposed melds and kongs |
| `bonus` | array of tiles | The winner's flowers, seasons and animals |
| `sets` | array of melds | The decomposition that was scored: four sets |
| `pair` | array of 2 tiles | The pair |
| `special` | `null`, `"heavenly"` or `"earthly"` | Won on the dealer's opening hand, or on the dealer's first discard (*draft*; reserved, not required for M1) |

### `scored`

Always follows `won`.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | The winner |
| `tai` | integer | Tai counted, after the cap |
| `taiUncapped` | integer | Tai before the cap |
| `items` | array | `{ "rule": string, "tai": integer }`, one per scoring rule that applied. `rule` is an id from the tai table config |
| `payments` | array | `{ "from": seat, "to": seat, "amount": integer }` |
| `scores` | array of 4 integers | Running totals after this hand, indexed by seat |

### `handDrawn`

The hand ended with no winner.

| Field | Type | Meaning |
| --- | --- | --- |
| `reason` | `"wallExhausted"` | The only reason in v1 |
| `wallLeft` | integer | 0 |

### `handEnded`

| Field | Type | Meaning |
| --- | --- | --- |
| `result` | `"win"` or `"draw"` | |
| `hands` | array of 4 arrays | Every seat's concealed tiles, now visible to all |
| `dealerStays` | boolean | Whether the deal is kept |
| `nextDealer` | seat | Dealer of the next hand |

Followed by `intentRequested` with `context: "handEnd"`, then by `handStarted` or `gameEnded`.

### `gameEnded`

| Field | Type | Meaning |
| --- | --- | --- |
| `handsPlayed` | integer | |
| `scores` | array of 4 integers | Final totals |

### `intentRejected`

The intent was not one of the offered options. State is unchanged and the request stands.

| Field | Type | Meaning |
| --- | --- | --- |
| `seat` | seat | Who sent it |
| `intent` | intent | What was sent |
| `reason` | string | A short machine-readable id, such as `"notOffered"` or `"notYourTurn"` |

---

## Intents

An intent is what a seat wants to do. **A client must send back one of the objects from the latest `intentRequested.options`, unchanged.** It never builds an intent from its own reading of the table.

| Intent | Fields | Offered when |
| --- | --- | --- |
| `discard` | `seat`, `tileId` | Own turn. One option per tile that may be discarded |
| `chow` | `seat`, `tileIds` (the two tiles from hand, low to high) | The seat to the left discarded. One option per possible run |
| `pong` | `seat` | Anyone discarded a tile the seat holds two of |
| `kong` | `seat`, `kongType` (`"exposed"`, `"concealed"`, `"added"`), `kind` | A discard completes four, or on own turn |
| `win` | `seat` | Own draw or a discard completes a scoring hand of at least the minimum tai |
| `pass` | `seat` | Any claim request |
| `nextHand` | `seat` | After `handEnded` |

Example:

```json
{ "type": "chow", "seat": 0, "tileIds": [33, 61] }
```

**Claim priority is resolved by core**, not by who answers first: win beats pong and kong, which beat chow. If two seats can win on the same discard, the one nearest the discarder in turn order wins. A seat that asked for a pong and lost to a win simply sees the `won` event instead of its `claimed` event.

---

## Order of events

A hand always has this outline. Indented lines repeat.

```
handStarted
dealt
  flower, drew(back)            for each bonus tile dealt, dealer first
drew(front)                     the dealer's fourteenth tile
  intentRequested(turn)         human seats only
  discarded | kongDeclared | won
  intentRequested(claim)        human seats that can act
  claimed | drew(front)
won, scored   or   handDrawn
handEnded
intentRequested(handEnd)
```

---

## Hidden information

Core's own stream is complete: every `kind` is filled in. That full stream is what tests and the River Record use.

A client for one seat receives `viewFor(events, seat)`, in which tiles that seat may not see have `kind: null`: other seats' dealt and drawn tiles, and concealed kongs. Discards, exposed melds and bonus tiles are always visible. `handEnded` reveals everything.

The v1 renderer must consume the seat-0 view, not the full stream, so that nothing on screen can leak a hidden tile by accident.

---

## Determinism

These are part of the contract, because a C# port must reproduce them exactly.

- **Random numbers:** one seeded generator using unsigned 32-bit integer arithmetic only. The reference implementation lives in `src/core/` and is the specification (*draft*: `mulberry32`).
- **Shuffle:** the 148 tiles start in table order (the order of the kind table above, four copies of each playing kind, then the bonus tiles) and are shuffled by Fisher–Yates from the last index down, taking `next() mod (i + 1)`.
- **Each hand** derives its own generator state from the game seed and the hand number, so a hand can be replayed alone.
- **No floats in rules, scoring or AI choices.** AI evaluations are integers, and ties are broken by a fixed rule (lowest tile in table order), never by iteration order of a map or set.
- **No time, no locale, no environment** inside core.

---

## Golden scenarios

Language-neutral tests live in `tests/scenarios/` as JSON. Vitest runs them now; a C# port can run the same files.

```json
{
  "schema": 1,
  "name": "pong-beats-chow",
  "config": {
    "rules": "sg-v1",
    "seed": 12345,
    "seats": [
      { "controller": "scripted" },
      { "controller": "scripted" },
      { "controller": "scripted" },
      { "controller": "scripted" }
    ]
  },
  "wall": null,
  "intents": [
    { "type": "discard", "seat": 0, "tileId": 57 }
  ],
  "expect": {
    "events": [],
    "scores": [0, 0, 0, 0]
  }
}
```

- `controller` is `"scripted"` (answers come from `intents`, in order) or `"ai"` with a `profile`.
- `wall`, when not `null`, is an explicit list of 148 kind codes in draw order. It replaces the shuffle so a rules case can be set up directly instead of hunted for by seed.
- `expect.events` is the full, unredacted stream. `expect.scores` is the final totals.
- A scenario fails if any event differs in any field.

---

## Reserved for later

Not in v1, named here so the schema does not need breaking to add them: instant payments during a hand (animal pairs, kongs), robbing a kong as a `winType`, a committed wall hash in `handStarted` for the River Record, and region house rules as extra `rules` ids.
