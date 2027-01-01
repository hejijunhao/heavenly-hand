# config/

Game data. Everything here is JSON with integer values only. Nothing in `src/core/` hardcodes these numbers, and a port loads the same files.

`src/data/catalog.ts` loads these files into the catalog that core is handed. Core validates the catalog when a game is created (`src/core/config.ts`) and refuses one with problems.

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
