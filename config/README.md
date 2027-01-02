# config/

Game data, as JSON. Two kinds live here:

- **What core reads**: `rules/` and `ai.json`. Integer values only. Nothing in `src/core/` hardcodes these numbers, and a port loads the same files. `src/data/catalog.ts` loads them into the catalog that core is handed. Core validates the catalog when a game is created (`src/core/config.ts`) and refuses one with problems.
- **What the client reads** (from M2): `feel.json`, `layout.json`, `themes/`, `tilesets/`, `opponents.json` and `scenes.json`. Pacing, motion, layout, looks and test scenes. These never reach core, and they use decimals where a length, a colour strength or a time needs one.

The client files are described after the core ones, below.

## rules/sg-v1.json

| Field | Meaning |
| --- | --- |
| `id` | The rules id a game config names |
| `deadWall` | Tiles at the back of the wall that are never drawn. A hand is drawn when only these remain |
| `rounds` | Rounds in a game. One round is four passes of the deal. v1 plays one |
| `minTai` | The least tai a hand needs to be declared |
| `taiCap` | The most tai a hand is paid for |
| `tai` | The tai table: a list of `{ "rule", "tai" }`. Order is the order of `scored.items`. Rule ids the scorer knows are in `src/core/tai.ts` (`TAI_RULE_IDS`). Leaving a rule out switches it off |
| `payments.pointsByTai` | Points for a hand of N tai, indexed by N. Needs `taiCap + 1` entries |
| `payments.discardShooterMultiplier` | A win on a discard: the shooter alone pays points times this |
| `payments.selfDrawMultiplier` | A self-drawn or replacement win: each of the other three pays points times this |

## ai.json

### profiles

One entry per AI character. Three knobs, each 0 to 100.

| Field | Meaning |
| --- | --- |
| `id` | What a seat config names as its `profile` |
| `name` | Display name |
| `defence` | How much the danger of a discard counts against it |
| `speedOverValue` | 100 takes the fastest hand. 0 leans hard toward flushes and all pongs |
| `claimAppetite` | How readily it calls a discard for a meld |

### weights

Tuning shared by every profile. Costs are in points where `shantenCost` is one step of shanten.

| Field | Meaning |
| --- | --- |
| `shantenCost` | Cost of being one tile-exchange further from ready |
| `hopePenalty` | Added to the standard route when the hand has no certain tai yet but a scoring bonus tile could still turn up |
| `hopelessPenalty` | The same, when every bonus tile that would score for this seat has been seen |
| `valuePerTai` | What each tai of a flush or all-pongs route is worth, at `speedOverValue` 0. Scales down to nothing at 100 |
| `flushMinTiles` | A flush route is only considered with at least this many tiles of the suit (and honours, for a half flush), counting melds |
| `ukeirePerTile` | Worth of each unseen tile that would improve the hand |
| `ukeireCap` | Ceiling on the tiles counted |
| `dangerScale` | Danger is multiplied by `defence` and divided by this. Smaller means every profile defends harder |
| `dangerByShanten` | Percent of danger that counts when the hand would be 0, 1, 2, 3 or more away from ready: a far hand has little to lose by folding, a ready hand may push |
| `threatStrong` | A seat whose threat reaches this is a strong threat: with the other weights as shipped, three melds down, or two melds and thirteen discards, with tai on show |
| `strongThreatPercent` | Against a strong threat at least this percent of the danger counts, however close to ready the hand is. This is what makes a high `defence` break a ready hand |
| `threatByMelds` | A seat's base threat (0 to 100) by the number of melds it has down, 0 to 4 |
| `threatPerDiscard`, `threatDiscardCap` | Threat added per discard the seat has made, and the most that can add |
| `threatNoTaiPercent` | Percent of threat kept for a seat that shows no tai and no flush |
| `riskSuitByRank` | Base risk of discarding a suit tile, by rank 1 to 9 |
| `riskHonourByUnseen` | Base risk of discarding an honour, by unseen copies 0 to 3 |
| `riskValueHonourBonus` | Added for an honour that would score for that seat |
| `riskPerVisibleCopy` | Taken off a suit tile's risk per copy known to be elsewhere |
| `riskFlushSuitPercent`, `riskOffFlushPercent` | Percent of risk kept against a seat whose melds point to a flush: in its suit, and in the others |
| `riskByPassAge` | Percent of risk left for a tile a seat let go 0, 1, 2, 3 of its own discards ago. 0 at age 0: it cannot win on it now |
| `riskOwnDiscardPercent` | Percent of risk left for a tile the seat itself threw away earlier |
| `claimMinGain` | A chow or pong must lower the hand's cost by at least this |
| `claimThreshold` | `claimAppetite` plus urgency must reach this to chow or pong |
| `kongThreshold` | The same, for an exposed kong (which only has to leave the hand no worse) |
| `urgencyLate` | Urgency added as the wall runs down, at its end |
| `urgencyTenpai` | Urgency added when the call makes the hand ready |
| `urgencySecuresTai` | Urgency added when the call makes the hand's one tai certain |

`pnpm ai:stats` plays seeded hands and prints win, deal-in, tai and claim rates per seat. `pnpm ai:stats --knobs` sweeps each knob.

---

## feel.json

How the game moves. Times are milliseconds at normal pace.

| Field | Meaning |
| --- | --- |
| `pacing.<key>` | The hold after an event before the next one is played. Keys are event types; `drew` and `discarded` are split into `Self` and `Other`, and a replacement draw is `drewReplacement`. `beforeRequest` caps the hold when the next event asks the player for a decision |
| `speeds` | Pace factors offered in Settings |
| `motion.moveMs`, `drawMs`, `discardMs`, `railMs`, `selectMs` | How long a tile takes to move between two places, by the kind of move |
| `motion.dealMs`, `dealStaggerMs` | Time for a dealt tile to arrive, and the delay between one group of four and the next |
| `motion.arc` | How high a tile lifts in the middle of a long move, in tile widths |
| `input.tapSlopPx`, `tapMaxMs` | A touch that moves no further and lasts no longer than this is a tap |
| `input.flickMinPx`, `flickMaxMs`, `flickUpRatio` | An upward move of at least this many pixels, this quick, and this many times further up than sideways, is a flick |
| `input.hitPadPx`, `hitBelowPx` | Extra touch area around a hand tile, and below it |
| `resolution.maxDpr` | Device pixel ratio cap |
| `resolution.minScale`, `stepDown`, `stepUp`, `lowFps`, `highFps`, `windowMs`, `settleMs` | Adaptive resolution: the scale steps down when the frame rate over a window is under `lowFps`, and back up after `settleMs` at `highFps` |

## layout.json

Where things are, twice over: a `portrait` layout and a `landscape` layout of the same shape. A viewport narrower than `portraitBelowAspect` (width over height) gets the portrait one. The unit is one tile width; x runs to the player's right, z towards the player. There is no table: the layout is a river in the middle, a zone for each seat, and the hand on a rail.

| Field | Meaning |
| --- | --- |
| `camera.fov`, `pitch`, `near`, `far` | The play camera. `pitch` is degrees below the horizontal. The camera is pulled back until everything below fits |
| `camera.align` | `bottom` sits the play space just above the hand; `centre` centres it in the room there is |
| `camera.marginPx` | Room kept clear of tiles: under the top edge (the HUD line), at the sides, and at least this much between the play space and the hand |
| `camera.cardPx` | Room a portrait card and its label take around the card's anchor, so the fit keeps them on screen |
| `rail.distance` | How far in front of the camera the hand is, in world units. Nearer than anything in the play space |
| `rail.rows`, `rowGapPx` | Rows the hand is laid in, and the gap between them. Portrait uses 2 (seven tiles a row), landscape 1 |
| `rail.maxTilePx`, `maxHeightFraction`, `sidePx`, `bottomPx`, `tiltDeg`, `pitch`, `drawnGap` | The hand: the largest a tile may be on screen, the most of the safe height the whole hand may take, side and bottom margins in pixels, the tilt, the spacing, the gap before the drawn tile. A tile is as wide as a full row allows, within those two limits |
| `rail.selectScale`, `selectGapPx` | A selected tile is shown this many times larger, this far above the top row of the hand; room for it is kept clear above the hand. A negative gap overlaps the row: a lift in place |
| `pitch`, `rowPitch`, `meldGap` | Spacing of tiles in a row, of rows, and between two melds |
| `river` | The shared discard area: columns, rows, the x of its middle and the z of its first row. It must hold every discard a hand can leave |
| `seats[n].card` | Where seat n's portrait card is, as x and z. The card is drawn there by the UI and that seat's tiles appear from there. `null` for the player |
| `seats[n].flows` | Zones where seat n's melds and bonus tiles are set down. `kind` is `melds`, `bonus` or `both`; `x` is the left edge and `z` the first row; rows wrap within `width` and step towards the player by `rowPitch`; `scale` is the tile size there; `align` is `left`, `right` or `centre` |
| `centre` | The disc on the ground that the river lies in: its middle and a radius each way |

`tests/layout.test.ts` checks that the river and the zones of a layout do not overlap, that real games lay out with no tile on another, and that both layouts fit nine phone sizes with the whole hand on screen.

## themes/

One file per theme. A theme is data only: switching theme changes no code. Colours are sRGB hex. `tests/themes.test.ts` checks that both themes have the same shape.

| Field | Meaning |
| --- | --- |
| `tileset`, `tileBack`, `tileBackTint` | Which tile set, which of its backs, and a colour multiplied into the back |
| `scene.sun`, `fill`, `lamp`, `rim` | The light rig: one directional light, a sky-over-ground fill, one point light (intensity 0 is off) and the rim term. Described in `src/render/lighting.ts` |
| `scene.environment` | The numbers the gloss reflection is drawn from: a sky dome with one bright source |
| `scene.backdrop`, `clear` | The ground: a wash from an inner to an outer colour, with dapples of light |
| `scene.centre` | The disc where the discards lie: its colour, how much of it replaces the ground, and the colour and strength of its rim |
| `scene.shadow` | Tint and strength of the contact shadows. Never grey |
| `scene.rain` | Count, colour, size, speed and slant of the rain. It falls on the play space of the layout in use |
| `ui` | UI colours, font stacks, the bundled font files, the stroke style (`hairline` or `tally`), the portrait folder and any regrade filter per opponent |

## tilesets/

| Field | Meaning |
| --- | --- |
| `atlas`, `layout` | The face image and its layout file, under `assets/`. This pair is the atlas interface: new tile art replaces these two and nothing else |
| `placeholder` | `true` while the faces are the placeholder set |
| `geometry` | The rounded box: width, height, depth, corner radius, bevel segments |
| `material` | Edge colours of the face layer and the back layer, where they meet, the edge glow, and gloss per part |

## opponents.json

Who sits where (`seats`: right, across, left) and, per opponent, the name, the AI profile id in `ai.json` and the portrait file.

## scenes.json

The three named scenes (`?scene=deal`, `claim`, `win`). Each is a seed, the first dealer (the player, in all three), an explicit wall or `null`, and the intents that set it up, exactly like a golden scenario. Written by `pnpm scenes`; do not edit by hand.
