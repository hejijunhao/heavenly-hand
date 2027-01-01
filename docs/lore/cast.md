# The Blank Edict: cast

Fourteen sitters. Any four can be at a table, which means any of them can be on the other side of it. Each entry gives name, nickname, look, personality and play style. The play style *is* the personality: it is what the AI for that character should feel like.

Facts follow [universe.md](universe.md). Looks are the lore designs; how they are stylized (proportions, materials) is in [../art-direction.md](../art-direction.md).

---

## v1 opponents

v1 seats the player against three AI opponents. The default three are:

| Seat card | Character | Play style | Why |
| --- | --- | --- | --- |
| Across | **Su Wanqing, "Ah Ma"** | *Nothing for You*: perfect defence, small sure wins | The defensive aunty |
| Left | **Pak Rahim** | *The Whole Fleet*: flushes and kongs, all or nothing | The reckless uncle |
| Right | **Ong Kai Seng, "Kai"** | *Chicken Hand*: fast, cheap, constant | The street at the table |

Reasons for this choice:

- They are the Thursday game at the First Table, which is the v1 table.
- Their three styles are as far apart as styles get (defend, build big, win fast), so three AI profiles are clearly distinguishable from the first hand.
- All three appear together in the Sunshower table concept image (`docs/art/stylized-dir1-sunshower-3-table-mid-hand.jpg`), so seat portrait cards can be cut from it. Ah Ma and Pak Rahim also appear in the Storm Lantern table image.
- They match the three archetypes already named in `vision.md` (the defensive aunty, the reckless uncle; Kai stands in for the sharp student until Kavi has art).

The lore does not name a default trio. This is a build choice and can be changed without touching the rules engine: an opponent is a portrait card, a name and an AI profile.

**The player's seat.** The concept art frames the player's seat as Lin Zhao's (a sun-browned hand at the near edge of the table). v1 shows no portrait or name for the player.

**Suggested AI profiles.** The spec gives the AI three difficulty knobs. These presets express character on top of difficulty and belong in config, not code:

| Character | Defence | Speed over value | Claims |
| --- | --- | --- | --- |
| Ah Ma | Very high. Breaks her own hand before dealing in | Medium | Rarely. Prefers a concealed hand |
| Pak Rahim | Low. Keeps pushing a big hand | Low. Holds out for flushes and kongs | Pongs and kongs eagerly, seldom chows |
| Kai | Medium | Very high. Takes the first win available | Calls everything that shortens the hand |

**Next in line,** when art exists: Bai Xiao (*Open Ground*, already in the Storm Lantern table image) and Kavi (*Reading the River*, the sharp student).

---

## The core six

### Lin Zhao (麟昭), "Ah Kau"

- **Age, region:** 24. Tanjong Angin.
- **Role:** Protagonist. The Ninth Princess, struck from the rolls at nine. Exiled heir, nameless sitter.
- **Look:** Lean, squared shoulders, bare arms, sun-browned. Jaw-length black hair she cut herself, with one thin court braid behind the right ear, bound in red thread (until Season 3, loose after it). A sleeveless court outer robe in faded vermilion, the sleeves removed and the armholes re-hemmed by hand, over a washed indigo cotton tunic. Loose dark trousers, white canvas shoes gone grey at the toes. Half a pale jade disc, her broken name-seal, on a black cord at her throat. A healed scald on the left forearm from the kopi boiler. Palette: faded vermilion, indigo, teak, bone.
- **Personality:** Court-born stillness with a kopitiam mouth. Proud, and washes the cups anyway. Counts tiles the way a hawker counts change. She cannot be made to lose face because she has none to lose, and she has confused that with being free.
- **Play style:** *The Nameless Hand.* Fully concealed, patient, wins from the wall by her own draw (自摸). Reads people, not numbers. Her flaw is sentiment: she holds a dead 白 far too long.
- **Ties:** Granddaughter to Ah Ma, sworn sister to Kai, once betrothed to Bai Xiao. *Ah Kau* is "Nine" in Hokkien, and also "dog", which is how Ah Ma hid her.

### Bai Xiao (白霄), "Ah Pek"

- **Age, region:** 27. Cloudline.
- **Role:** Rival and love interest. Heir of the West Seat, until Season 3.
- **Look:** Tall and vertical. A high ponytail held by a small silver crown clasp. A charcoal officer's long coat cut like a modern greatcoat, with white lamellar plates at the shoulders and upper arms, and silver tiger-stripe embroidery on the lining only. Plain black gloves, removed to play. The other half of Zhao's jade disc tied at the inner left wrist. Palette: charcoal, bone white, rain silver.
- **Personality:** Disciplined, dry, sparing with words. The most feared sitter of his generation and constitutionally unable to lie. He feeds a one-eared stray cat tinned sardines behind the barracks and addresses it formally.
- **Play style:** *Open Ground.* Exposed pongs and kongs, nothing hidden, overwhelming tempo. He tells you what he is doing and does it. Opponents fold because he is exactly as strong as he looks.
- **Ties:** Son of the Marshal. At eleven he was handed the mallet and made to strike a nine-year-old's seal. Kai calls him *Ah Pek*, "old uncle", because 白 is *pek* in Hokkien and because he is twenty-seven and behaves like sixty.

### Su Wanqing (蘇晚晴), "Ah Ma"

- **Age, region:** 78. Born in the Vermilion Isles, lives at Tanjong Angin.
- **Role:** Mentor. The Dowager in hiding. Keeper of the First Table.
- **Look:** Tiny, very upright, a low tight silver bun with one worn silver phoenix hairpin. Reads as a full stop. Pale-green floral cotton blouse with a mandarin collar, dark trousers, rubber slippers, a jade bangle worn smooth. Palette: celadon, pewter, bottle green.
- **Personality:** Immaculate, unhurried. Merciful to people, merciless to hands. She will never feed you a tile and never feed you fewer than three dishes.
- **Play style:** *Nothing for You.* Perfect defence, safe discards, small sure wins. She never deals in, and breaks her own hand before she will. Beating her means out-waiting her.
- **Ties:** Mother of the Empress, grandmother of Zhao. At eighteen she fed one tile to save Shen Wuque's life and caused the Dry Year. Sixty years of defence are her penance.

### Laksamana Rahim bin Awang, "Pak Rahim"

- **Age, region:** 61. The Kelong Roads.
- **Role:** Fallen Admiral of the Fleets. The party's boat and its conscience.
- **Look:** Broad, barrel-chested, grey-bearded, a wide stance learned on decks. A flat dark velvet cap. A sun-faded navy admiral's coat with tarnished brass buttons, rank braid removed, worn open over a collarless white shirt and a checked sarong. Leather sandals. A small bamboo cage with one zebra dove. Palette: faded navy, salt white, sarong green and maroon.
- **Personality:** Warm, courtly, patient with everything except a hand of tiles. A gentle man who plays like a squall.
- **Play style:** *The Whole Fleet.* Flushes, kongs, all or nothing. When it lands it is the biggest moment at the table. When it fails, he pays for everyone.
- **Ties:** Lost seven of nine fleet warrants chasing one limit hand. Now runs a bumboat and the bird-singing corner under Block 9. Father of Captain Laila.

### Kavitha Sundaram, "Kavi" or "Cher"

- **Age, region:** 22. Low Water.
- **Role:** Junior Reckoner of the River Record. The one who can prove it.
- **Look:** Slight, quick, forward-leaning. A long thick braid and round steel spectacles. An ink-black, high-collared archivist's jacket with a tortoiseshell-pattern lining, sleeves pushed to the elbow, over a dark cotton skirt cut for walking. A satchel of ledgers. Ink on the right hand. Palette: ink black, tortoiseshell amber, paper white.
- **Personality:** Precise, blunt, very funny, hates being wrong more than she fears dying. Gets seasick in harbours.
- **Play style:** *Reading the River.* Counts the wall, throws the safest tile, wins on narrow, exact waits.
- **Ties:** Found the pattern in three stacked walls and was laughed out of court. Kai calls her *Cher*, because she lectures. The argument with Kai is the slowest romance in the series.

### Ong Kai Seng, "Kai" or "Kaypoh Kai"

- **Age, region:** 20. Tanjong Angin, Block 9.
- **Role:** Dawn-runner of the Rooster trade. The street at the table.
- **Look:** Wiry, restless, weight on one hip. Swept-up hair with a copper streak. An open short-sleeved shirt printed with roosters over a white singlet, grey work trousers rolled at the ankle, slides. A scooter helmet hung from the elbow, a brass whistle on a chain, a plaster on a different knuckle every chapter. Palette: copper, tarp blue, singlet white.
- **Personality:** Loud, vain about his hair, generous to a fault, first into any argument. The brashest person in the party is the only one who always walks Ah Ma home.
- **Play style:** *Chicken Hand* (雞胡). The fastest, cheapest wins in the game. Calls everything, finishes before large hands mature, and scores extra with the animal tiles.
- **Line:** *"Small hand also hand."*
- **Ties:** Son of Chye Png Aunty. Swore siblinghood with "Ah Kau" at ten. *Kaypoh* is a busybody and, literally, a chicken.

---

## The court and the Hill

### Shen Wuque (沈無缺), "Uncle Auto"

- **Age, region:** 80. The Jade Court. Born on the North Shelf.
- **Role:** Antagonist. Lord Regent (攝政), hereditary Keeper of the Wall (築牆令).
- **Look:** Tall, narrow, exact. A straight line that has not bent in sixty years. A long Treasury-grey silk robe with a plain stand collar, closed by a row of small brass studs. Wire spectacles. White hair cropped close. A ring of small brass table-keys at the waist. A joiner's hands, scarred and square, on a statesman. Palette: monsoon grey, brass, bone.
- **Personality:** Not greedy and not mad. Certain. He lost his family to the Dry Year and concluded that chance is a cruelty no state should permit. In an inner pocket he carries one clumsy bone tile he carved at nineteen.
- **Play style:** *Without Flaw.* The shortest road to a ready hand, every time, and the cheapest sure win at the end of it. He never reaches. With the machine he also knows the wall. Without it he is still the second-best sitter alive, and brittle the moment luck touches him.
- **Ties:** Su Wanqing is the whole of it. He writes to her once a year. The Quay calls him *Uncle Auto*, after the automatic table, and he has never found out.

### Marshal Bai Lanying (白蘭英), "Lau Hor"

- **Age, region:** 58. Cloudline and the West March.
- **Role:** The warlord. Grand Marshal (大都督), head of House Bai, holder of the Dispatch.
- **Look:** Compact, heavy-shouldered, planted. Cropped iron-grey hair, a scar through the left eyebrow. A white lamellar cuirass over a charcoal field coat. A half-cape of charcoal wool over the left shoulder, its twill woven so that a stripe shows only at arm's length or when rain darkens it. Riding boots. A marshal's baton that doubles as a tile rule. Palette: charcoal, bone white, tin, one line of green jade.
- **Personality:** A soldier at sixteen, Marshal at forty after ending a mutiny without a single execution. She judged a quiet lie cheaper than a war. Her soldiers call her *Lau Hor*, the old tiger, and say it with love.
- **Play style:** *Occupation.* She does not build, she denies. She works out which tile you need, takes three of them, and sets them face up in front of her like a roadblock. She never chows, on principle: *"House Bai does not eat what it is fed."*
- **Ties:** Mother of Bai Xiao, whom she loves and has used since he was eleven.

### Lady Hu Jiuniang (胡九娘), "Kau Buay"

- **Age, region:** 47. Born in Block 9, Tanjong Angin. Lives in the Jade Court.
- **Role:** The scheming consort. Widow of the First Prince, Mistress of the Eight Flowers (八花掌事), the Regent's voice. Her surname is the word you say when you win.
- **Look:** A column, very upright, hair lacquered and built high with nine pins. A high-collared court gown in deep plum silk damask whose small scale pattern is invisible until she moves. One long pleated panel falls from the back of the waist and opens when she turns. A folding fan held the way a singer holds a microphone. Palette: plum, smoke, antique rose, pearl. Nothing on her glitters.
- **Personality:** A getai child star from the blocks who married a prince. A singer's posture; she breathes from the diaphragm before every discard. She has been counting chairs since Season 2, and she turns out to be good at ruling, which is the problem.
- **Play style:** *Encore.* Performance and bluff, every tell rehearsed. She never wins from the wall. She wins on your discard, so that it is your jade that cracks.
- **Ties:** She taught Zhao to sing and voted to strike her name. The Quay calls her *Kau Buay*, Nine Tails, half in pride.

### Zhu Yanzhi (朱硯之), "Ang Pai"

- **Age, region:** 26. The Vermilion Isles.
- **Role:** The second lead. Love interest, envoy, the best-mannered sitter in the realm.
- **Look:** Slender, long-limbed, at ease. Long hair half tied with a porcelain hair stick. A long white voile tunic with a cloud collar embroidered in cobalt, a narrow cobalt sash, batik trousers cut wide, leather sandals. A fine brush tucked behind one ear, cobalt stain on his fingertips. Palette: porcelain white, cobalt, clove green.
- **Personality:** Raised from six to be a sovereign's consort: languages, accounts, tea, and how to lose gracefully to a host. In secret he paints porcelain, well. He pours tea for whoever is losing.
- **Play style:** *Courtesy.* Chows, sequences, beautiful hands. He reads what everyone at the table needs and decides whether to give it. His flaw is that he plays to be liked.
- **Ties:** Offered to Zhao by his house. The Isles call him *Ang Pai*, the star attraction, and he has heard it as a price tag since he was fifteen.

### The Blank, "Pek Pan" (白板)

- **Region:** None. Appears wherever a fourth chair is empty.
- **Role:** The mysterious masked player.
- **Look:** Tall, straight, unhurried. A hooded figure that reads as an upright tile. A faceless oval mask of matt white bisque porcelain, no visible eyeholes, one hairline crack mended. A hooded travelling cloak of undyed ramie over a plain white mourning robe. White cotton gloves. A name-seal blank on both faces. Palette: bisque white, undyed ramie, rain grey. No accent at all.
- **Personality:** Silent. Every discard takes the same time to the half-second.
- **Play style:** *Echo.* She makes no claims, ever. When it is safe she discards the tile you just discarded. She wins only on a single-tile wait, and it is usually a 白.
- **The truth (Season 4):** Empress Lin Yuheng, fifty-eight, alive. Daughter of Su Wanqing, mother of Zhao. She struck her own daughter's name and then her own, because a struck sitter is the one person the Flawless Table cannot deal to.

---

## The Quay and the Roads

### Madam Tan Siew Hong, "Chye Png Aunty"

- **Age, region:** 47. Lantern Quay, Tanjong Angin.
- **Role:** The one the lane quotes. Matron of the Cat trade, keeper of the rice, Kai's mother.
- **Look:** Sturdy, square, forearms of a wok cook. Permed hair held back by a plastic claw clip. A short-sleeved floral blouse under a deep-pocketed indigo apron, cotton arm sleeves, rubber clogs. Steel serving tongs holstered at the hip like a sidearm. Palette: steamed-rice white, curry ochre, pandan green, apron indigo.
- **Personality:** She raised Kai, and half the lane, on credit and economy rice. She knew who the kopi girl upstairs was within a week and kept it to herself for fifteen years. The tongs click twice before every decision.
- **Play style:** *One Meat, Two Veg.* Mixed, practical, never greedy. She orders tiles the way customers order from her: by pointing. She cannot be bluffed, having heard every excuse there is for not paying.
- **Lines:** *"Play mahjong like order chye png. One meat, two veg. Greedy, you pay."* / *"I never say I know. I also never say I don't know."* / *"Eat first. Lose later."*

### Captain Laila binti Rahim, "Kak Laila"

- **Age, region:** 31. The Kelong Roads.
- **Role:** Captain of the Regent's cutter squadron on the Roads. From Season 4, the party's second boat.
- **Look:** Compact, straight-backed, feet set apart for a moving deck. An officer's peaked cap over a plain slate headscarf tucked into the collar. A short weatherproof cutter jacket in Regent grey-blue, its buttons let go dull. Dark trousers, sea boots, binoculars on a strap. Palette: slate, grey-blue, salt white, dulled brass. Dress to be settled with the same consultants as the Tide People.
- **Personality:** When the colours changed overnight she stayed with her ship and her crew, because somebody had to. She looks at the horizon before every discard. Her crew call her *Kak Laila*, big sister, to her face.
- **Play style:** *Holding Station.* She plays for the wall to run out. Nobody wins, nothing changes hands, everyone goes home. Her arc is learning to declare.
- **Ties:** Daughter of Pak Rahim. She has not spoken to him in six years.

### Teo Jia Ling (張佳玲), "Ah Girl"

- **Age, region:** 23. Tanjong Angin, Block 9, two floors above Kai.
- **Role:** Night captain of the Mouse trade. She knows everybody's business and nobody knows hers.
- **Look:** Small, quick, weight on one hip. Long ash-brown hair with dark roots, half up in a claw clip. An oversized short-sleeved shirt in mouse grey, worn open over a cropped white tee. Wide dark jeans, platform slides. Long gel nails, each one painted as a tiny tile back. A phone on a beaded strap and a scooter key on a lanyard. Palette: ash, tube-light white, lilac, one line of mint.
- **Personality:** Left school at sixteen to do nails at the pasar malam. Forty scooters move when she picks up her phone. She laughs just before she wins, which is the only tell she has and she has never fixed it.
- **Play style:** *Pong Pong* (碰碰胡). All triplets. She takes tiles out of turn all night and the table's rhythm becomes hers. She never chows. She reads people by what they flinch at.
- **Line:** *"Pong. Paiseh."* Said with no embarrassment whatsoever.

---

**Supporting figures:** Matriarch Zhu Shouzhen (House Zhu), Abbot Jingxu, "Sifu Diam" (the Unspoken Gate), Reckoner Xuan Ji (Kavi's mentor), the late First Prince Lin Che.
