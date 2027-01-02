# Art direction: Sunshower and Storm Lantern

The locked look of Heavenly Hand v1. Two directions from the stylized round, and only these two:

- **Sunshower** is the primary direction and the default theme.
- **Storm Lantern** (full name *Monsoon Black, Storm Lantern*) is the alternate theme.

The refined round, Inkwind and Wet Ink are not part of the build. The world is The Blank Edict ([lore/](lore/universe.md)).

Each section gives the rule, then an **In the 3D build** note that translates it into Three.js terms consistent with [v1-spec.md](v1-spec.md). Where the two conflict on cost, the spec's mobile budgets win and the look is faked.

---

## 0. Reference images

All in [`docs/art/`](art/). They are concept art, generated from the direction sheets. They set mood, colour and finish. They are not model sheets.

| Image | Sunshower | Storm Lantern |
| --- | --- | --- |
| Direction sheet | [sheet](art/sheet-stylized-dir1-sunshower.jpg) | [sheet](art/sheet-stylized-dir2-monsoon-black-storm-lantern.jpg) |
| 1. Key art, Lin Zhao and Bai Xiao | [key art](art/stylized-dir1-sunshower-1-key-art.jpg) | [key art](art/stylized-dir2-monsoon-black-storm-lantern-1-key-art.jpg) |
| 2. Lin Zhao, full body | [portrait](art/stylized-dir1-sunshower-2-zhao-portrait.jpg) | [portrait](art/stylized-dir2-monsoon-black-storm-lantern-2-zhao-portrait.jpg) |
| 3. Table mid-hand, player's view | [table](art/stylized-dir1-sunshower-3-table-mid-hand.jpg) | [table](art/stylized-dir2-monsoon-black-storm-lantern-3-table-mid-hand.jpg) |
| 4. Title screen | [title](art/stylized-dir1-sunshower-4-title-screen.jpg) | [title](art/stylized-dir2-monsoon-black-storm-lantern-4-title-screen.jpg) |

The **v1 build targets**, eight screen concepts Phil has seen, are in [`docs/art/targets/`](art/targets/) and described in section 9.

**Where an image and this document differ, this document wins.** Known differences in the images:

- Both key-art images show a whole jade disc on each character. The lore is half a disc each.
- Bai Xiao wears a small crown on his head. The lore is a small silver crown clasp holding the ponytail.
- Tiles have green backs in several images. The written rule for the default set is cream bone on a honey bamboo back. See the open question in section 3.
- The Sunshower table image has a hanging scroll in the background. The build shows no calligraphy or signage.
- Title-screen lettering is not the specified typeface in either image. Use section 6.
- Faces in the Sunshower table image drift toward film realism. The proportions in section 2 are the target.

---

## 1. Register, and what it will not do

**Register.** Premium stylized 3D in the manner of a first-party console game. The quality reference is the new 3D *Donkey Kong* on Switch 2: chunky, slightly caricatured proportions, glossy tactile materials, saturated joyful colour, soft global illumination with rim light, crisp ambient occlusion, squash-and-stretch energy even in stills, and environments that feel like miniatures you could pick up. It is a reference for the bar, not a look to copy.

**Sunshower** is daylight: one sun, one sky, blue open shadows, and light passing through jade, bone, leaves and thin cloth. Its signature is rain falling through full sun. The mood is warm, natural and emotional.

**Storm Lantern** is the squall as a playground: a deep teal-black storm noon, one fat amber lantern, jade as glossy as boiled sweets. Dark means *deep*, never drained: the frame is low in value and high in colour. The mood is the thrill of watching a squall arrive from somewhere dry.

**Neither direction will:**

- look like a casino or a cheap mobile cartoon. No gold, no coin showers, no sparkle bursts, no chrome bevels, no glow-edged frames.
- use cel outlines, flat anime eyes or chibi bodies.
- drift back to pores, strand hair and photographic skin.
- turn the cast into mascots.

**Sunshower will not** go dark, smoky or monumental, or use neon, gilt or jewel tones.

**Storm Lantern will not** use grime realism, neutral grey, horror or gloom. Dark frames are cosy or exciting, never bleak, and faces are always readable. Its only warm light is a flame.

> **In the 3D build.** The register is carried by four things the renderer must get right before anything else: rounded, thick geometry; a clean soft highlight on every glossy surface; saturated colour that survives tone mapping; and tight contact shadows. Prefer a tone mapper that keeps saturation (check what the installed three.js version offers; ACES filmic desaturates brights) and set the output colour space to sRGB. A theme is a data object (palette, light rig, environment map, particle set, fonts), so switching direction changes no code.

---

## 2. Proportions

v1 has no 3D characters. Opponents appear as **seat portrait cards** cut from the concept art. These rules govern how the cards are cropped now, and how characters are modelled later through the Blender to glTF pipeline.

### House rules (both directions)

- **Height:** adults stand between 4 and 5.5 heads tall. Nobody goes below 3 or above 6. Heads are slightly large, necks short and sturdy, feet big enough to plant a stance. This sits between real (about 7.5) and chibi (2 to 3) and never crosses into either.
- **Hands:** about 1.4 times real scale, with thick fingers, soft pads and squared tips. This is a game about hands, so they are the second face.
- **Tiles scale with hands:** one tile is two fingers wide and as thick as a bar of soap.
- **Eyes:** about 1.4 times real size with real upper lids, a dark glassy iris and one large soft catchlight (from the sky in Sunshower, from the lantern in Storm Lantern). No star highlights, no gradient irises, no lash spikes. Thick sculpted brows do half the acting.
- **Faces:** simple wedge noses, wide elastic mouths, ears a little large. Age is shown through shape and three or four soft folds, never through skin texture.
- **Hair:** sculpted in chunky glossy clumps. No strands.
- **Silhouette:** each character reads as one simple shape in solid black at 64 pixels, plus one identifying spike.
- **Pose:** one clear attitude held with the whole body. Squash on impact, stretch on reach. Hair, coats and sleeves overlap and settle.
- **Costume:** every garment in the lore stays. Hems, collars and straps are thickened to about a finger's width.
- **Skin tones** stay true to the cast. Sun-browned stays sun-browned.

The Storm Lantern sheet adds one line that applies to both: **everyone is built like a mahjong tile.** Thick, rounded at the corners, heavy in the hand, impossible to knock over by accident.

### The cast, as shapes

| Character | Heads | Shape | Spike | Tell |
| --- | --- | --- | --- | --- |
| Lin Zhao, 24 | 4.5 to 5 | Lean upright wedge, squared shoulders, bare arms | The thin red-bound braid, which swings a beat late | Watchful half-lidded eyes, guarded half-smile |
| Bai Xiao, 27 | 5.5 | A tall narrow tile. The greatcoat is one long block, the white plates sit on it like tiles | High ponytail and silver clasp | Level brows that barely move. He moves in straight lines |
| Su Wanqing, "Ah Ma", 78 | 3 to 3.75 | A full stop. Tiny, upright, symmetrical | Low silver bun and phoenix pin | Tiny hands that move the least and win the most |
| Pak Rahim, 61 | 4 to 4.5 | A barrel on a wide deck stance | Flat velvet cap, dove cage | The biggest hands in the cast, gentle with a tile |
| Kavitha, 22 | 4.5 | A forward-leaning comma | Long thick braid | Round spectacles that enlarge already large eyes |
| Ong Kai Seng, 20 | 4.5 to 4.75 | A springy zigzag, weight on one hip | Copper-streaked quiff | Eyebrows that arrive before he does |
| Shen Wuque, 80 | 6 to 5.5 | A straight line. The only adult who is not chunky | None | **He never squashes or stretches.** |

Where two figures are given, the first is the Storm Lantern sheet and the second the Sunshower sheet. Use the lower, chunkier figure when in doubt. Designs for the rest of the cast are in [lore/cast.md](lore/cast.md).

### Seat portrait cards (v1)

- One card per opponent seat: head and shoulders, with the identifying spike inside the crop (Ah Ma's bun, Rahim's cap, Kai's quiff).
- Crop so the eyes sit in the upper third. Keep one hand in frame if the source allows; hands are the second face.
- Card shape is a tile: a 3:4 upright rounded rectangle with the same corner radius as the tiles, a thin rim and a soft contact shadow. No ornate frame, no rarity border.
- Source crops: the two table mid-hand images. Kai appears only in the Sunshower image; in the Storm Lantern theme his card is the Sunshower crop regraded toward teal until there is Storm Lantern art for him.
- A card reacts: it dips on that seat's discard, bounces on a claim and leans toward the table on a win.

> **In the 3D build.** Cards live in `src/ui/` as plain images (WebP or PNG, each well under 60 KB) so they stay crisp and cost no draw calls in the scene. Card reactions are CSS transforms driven by core events. When glTF characters arrive they replace the cards seat by seat; nothing in `src/core/` knows which is on screen.

---

## 3. Materials

Everything is physically based and slightly thickened, as if the world were made by a very good toymaker out of the real materials. Rain is a gift to both directions: a wet world is a glossy world.

| Thing | Sunshower | Storm Lantern |
| --- | --- | --- |
| **Tiles** | Pillowed, round-cornered, heavy. Semi-matt cream bone on a glossy honey bamboo back, glowing amber at the edges. Faces are simple engraved shapes filled with enamel | Cream bone on a tea-dark bamboo back, chunky, with a bright edge highlight. They click like good toys |
| **Table** | Chunky, bevelled, polished teak with simplified grain and ring stains as clean shapes | A thick teak slab with rounded edges and a few deep, designed scars. Wet lacquer shine. Grain modelled in broad sweeps |
| **Jade** | Like sea glass or a boiled sweet, cloudy and lit from within | Polished like a boiled sweet. Deep green in shadow, glowing milky mint at the edges where the lantern is behind it |
| **Cloth** | Thick washed cotton and canvas, a few big folds, fat visible stitches | Soft-touch felt and heavy cotton. Vermilion is matte and slightly fuzzy so it holds colour in low light |
| **Skin** | Smooth soft-touch with a warm glow in ears, noses and fingertips. No pores | The same, lit amber from below by the lantern |
| **Metal and armour** | Lamellar plates like white glazed ceramic keys. Silver is satin, never chrome | White enamel plates with a toy-armour gloss and one painted chip each |
| **Rain and water** | Raindrops are fat glass beads. Puddles sit like poured resin | Fat beads and little crown splashes, each drop a modelled shape. Puddles are mirrors |
| **Cloud and smoke** | Sculpted and soft | Plump, soft-edged volumes that curl like cream. Never a noisy fog |
| **Environment** | Built like dioramas: squat buildings with bevelled corners, foliage as clustered rounded leaves, a slightly curved horizon | Rounded miniatures, wet and teal, with tiny warm windows |
| **Brass** | Not used | Shen's alone. Mirror-polished, sharp-edged, the only hard corners in the game |

**The play space (no table).** The first build had a teak table with a felt inset. After the M2 screen review Phil asked for it to be more abstract: "it could just be a space in the centre". The build now has no table, rails or felt. The tiles lie on open ground in a soft-edged disc of deep colour (a deepened Meadow toward Crater Teal in Sunshower, Deep Indigo in Storm Lantern) with a faint lit rim, so cream tiles still pop against it. The table rows in the materials table above describe the world and the concept art, not a mesh in v1.

**Open question: tile backs.** The written direction and the lore both say honey bamboo backs for the default set. Several concept images that Phil approved show green backs. The back colour is theme data, so either is cheap. Build honey bamboo first and show both at the first tile screen review.

> **In the 3D build.**
> - **Tile geometry:** one rounded-box mesh (three's `RoundedBoxGeometry` or a hand-built equivalent) with a low segment count, roughly 100 to 200 triangles. (M2 ships two bevel segments, 300 triangles: one segment showed facets on the large tiles of the player's hand. Segments are tileset data.) All 148 tiles are one `InstancedMesh`. Face artwork comes from one texture atlas; each instance carries its atlas cell as an instanced attribute, so a tile changes face without a new material. Front, back and edge are UV regions of the same mesh.
> - **Gloss without clearcoat:** do not use `MeshPhysicalMaterial` clearcoat on mobile. Use a standard material (or a small custom shader) with a prefiltered environment map for the soft highlight, plus a fresnel rim term. The environment map is a small baked image per theme: a bright sky with one sun for Sunshower, a teal dome with one amber source for Storm Lantern.
> - **Light through things:** the amber glow at a tile's thin edge and the inner light of jade are faked with a fresnel-weighted emissive tint or wrapped diffuse. No real subsurface scattering.
> - **Squash and stretch** is a per-instance scale on the instance matrix, driven by the animation system.
> - **Ground and centre:** one unlit plane in one draw call: a wash from the theme's inner colour to its outer colour, slow dapples of light, and the centre disc with its rim. Colours and strengths are theme data; the disc's place and size come from the layout in use.
> - **Material parameters** (colours, roughness, rim strength, emissive tint) live in theme data, not in shader code, so a later Unity port can reproduce them.
> - **Textures** are authored as PNG (tile faces as SVG source with exported atlas PNGs) and may be delivered as KTX2 or WebP. Nothing is stored in a three.js-specific format.

---

## 4. Palette

Use the named colours. If a surface needs a colour that is not in the table, it is probably wrong.

### Sunshower

| Name | Hex | Use |
| --- | --- | --- |
| Sunlit Bone | `#F7ECCD` | Tiles in light, the wordmark, cloud highlights |
| Morning Gold | `#FFC24D` | Key light, rim light, sun-shower rain |
| Lalang | `#F2B327` | Wildflowers, dry grass, the one active UI colour |
| Meadow | `#6DB647` | Grass, leaves in transmission, the Hill's forest |
| Rinsed Sky | `#62C3EC` | Sky after rain, the fill in every shadow |
| Crater Teal | `#1C9AA2` | Lake, strait, deep shade |
| River Jade | `#5ECBA3` | Seals, steles, the half-discs |
| Faded Vermilion | `#D4492F` | Zhao's robe, 天胡 in the logo, seal ink |
| Washed Indigo | `#2E4E94` | Cotton, batik, the darkest cloth value |
| Teak | `#7C4421` | The table, timber, the darkest value in a daytime frame |

Rule: **shadows are blue and open, never black.** Teak is as dark as a daytime frame gets.

Build addition: **Table Felt** `#2F6B45`, a deepened Meadow sampled from the key art, for the felt inset only. Confirm at the first table screen review.

### Storm Lantern

| Name | Hex | Use |
| --- | --- | --- |
| Storm Black | `#0E1B26` | Deepest shadow and UI ground. A blue-teal black |
| Squall Teal | `#1E6E78` | The lit underside of the cloud. The colour of all ambient light |
| Wet Slate | `#2D4C5E` | Rain-dark stone and concrete |
| Haze Ash | `#9DB0AE` | Smoke puffs, mist, distance |
| Old Bone | `#F0E4C6` | Tiles, lamellar, type |
| Stele Jade | `#2E9E7B` | Jade. Edge glow goes to `#A8E6CB` |
| Ember Vermilion | `#D9422B` | Zhao's robe, the red thread, seal ink |
| Lamp Tallow | `#F5A53A` | The lantern and everything it touches |
| Haze Copper | `#DB7740` | The sun through haze. Low Water only |
| Deep Indigo | `#2A3F8C` | Cotton, batik, far shadow |
| Tiger Steel | `#BCCBD6` | Rain, rim light, House Bai |

Rules: **one warm source per frame.** Vermilion is cloth, thread or ink and never a light. Jade glows only when something shines through it. Shadows are tinted Squall Teal or Deep Indigo and are never neutral. If a surface reads as neutral grey, push it to teal, indigo or warm bone.

Build addition: the felt inset in this theme is Deep Indigo.

> **In the 3D build.** Palettes are constants in theme data, authored in sRGB. The "shadows are never black" rules are enforced by the light rig, not by post-processing: the hemisphere light's ground and sky colours are Rinsed Sky over a warm bounce in Sunshower, and Squall Teal over Deep Indigo in Storm Lantern. Contact-shadow textures are tinted (blue in Sunshower, indigo in Storm Lantern), never grey.

---

## 5. Lighting

| | Sunshower | Storm Lantern |
| --- | --- | --- |
| **Key** | One sun. Warm, directional, three-quarter back on faces | One lantern. A big soft amber pool that bounces off the table up under chins and into the nearest jade |
| **Fill** | The sky. Saturated bounce from grass, teak and cloth colours the underside of everything | The storm. Soft teal light from the cloud keeps every face readable. Nothing falls to black |
| **Rim** | A warm rim on every character | A cool Tiger Steel rim from sky and wet ground. Lightning turns it white for one frame |
| **Occlusion** | Crisp and tight exactly where things touch: tile on table, finger on tile | The same, tinted indigo, so objects sit like toys on a table |
| **Translucency** | The house effect. Ears, fingers, jade, tile edges and leaves all pass light | Jade only, and only with the lantern behind it |
| **Depth of field** | Shallow enough to make rooms feel hand-sized, never a lens trick | Tilt-shift on wide shots so places read as models |
| **Hero weather** | The sun-shower. Rain never arrives without sun | The squall. Light shafts are fat and soft and appear where smoke crosses the lantern |

> **In the 3D build.**
> - **Light rig:** one `DirectionalLight` (sun or a cool sky rim), one `HemisphereLight` for fill, and the environment map for highlights. Storm Lantern adds one `PointLight` for the lantern, or bakes its pool into the table texture and keeps the point light for tiles only.
> - **No realtime shadow maps.** The one permitted shadow is a cheap contact shadow: a soft blob under each tile (an instanced quad or a second instanced mesh) plus ambient occlusion baked into the table. Long soft shadows from the spec's game-feel list are baked or faked with stretched blobs aligned to the sun.
> - **God-rays and rain glints** are additive quads or part of the single particle system, never volumetric.
> - **Depth of field** is used only in the win cinematic and title, as a cheap half-resolution blur. The playable table view is fully sharp.
> - **Bloom** is cheap: a thresholded half-resolution blur, or additive sprites on the few highlights that need it. It is the first effect dropped on a low-end device.

---

## 6. Logo and typography

The lockup is **HEAVENLY HAND** plus **天胡**, and nothing else.

### Sunshower

- **Wordmark:** HEAVENLY HAND in **Fraunces** SemiBold with the Soft axis at maximum (variable, open licence), all capitals, one line, tracked about +60. Commercial alternative: **Recoleta** SemiBold. The letters are treated as objects made the way the tiles are made: thick pillowed Sunlit Bone with a honey edge and a soft real shadow. No outline, no chrome, no gold, no gradient.
- **天胡:** **Noto Serif TC** Bold (Source Han Serif TC), corners softened slightly, about 70 percent of the cap height, set after the Latin on the same baseline and tilted four degrees. Glossy Faded Vermilion, like a seal chip set down beside the word. Commercial alternative: **jf Jinxuan (金萱)** Bold.
- The logo always sits on sky, water or soft foliage. It is never boxed.

### Storm Lantern

- **Wordmark:** HEAVENLY HAND on one line in chunky flared capitals, tracked wide (+120), in Old Bone, modelled as a rounded V-cut into wet stone, lit by the lantern from the left. **Albertus Nova** Bold (commercial). Free stand-in: **Marcellus SC**, emboldened.
- **天胡** stands to the right, stacked vertically at twice the cap height, in Wei-stele script, filled with glossy Ember Vermilion like fresh seal paste. **方正魏碑 FZWeiBei** or **華康魏碑 DFWeiBei** (commercial). Free stand-in: **Noto Serif TC** Black.
- One-colour version: Old Bone on Storm Black.

### Type roles

| Role | Sunshower Latin | Sunshower CJK | Storm Lantern Latin | Storm Lantern CJK |
| --- | --- | --- | --- | --- |
| Logo, callouts | Fraunces SemiBold (Soft max) | Noto Serif TC Bold | Albertus Nova Bold, or Marcellus SC | FZWeiBei, or Noto Serif TC Black |
| Display, names | Fraunces Medium | Noto Serif TC SemiBold | Marcellus SC | Noto Serif TC Bold |
| UI and body | Jost Regular and Medium | Noto Sans TC Medium | Alegreya Sans Medium and Bold | Noto Sans TC Medium |

Tile engravings are always Traditional (萬, 東, 發).

> **In the 3D build.**
> - v1 ships the free faces only (Fraunces, Jost, Marcellus SC, Alegreya Sans, Noto Serif TC, Noto Sans TC). Commercial faces wait for a licence decision.
> - All type is DOM text in `src/ui/`, above the canvas. It stays crisp at any DPR and costs no draw calls.
> - CJK fonts are large. Subset them to the exact glyphs the UI shows (callouts, seat winds, 天胡) and ship as WOFF2, bundled locally so the game works offline. The initial payload budget is 1.5 MB gzipped for everything.
> - The logo's material treatment (pillowed bone, carved stone) is a prerendered image or a CSS treatment in v1, not live 3D text.
> - UI type is never smaller than 14 CSS px on a phone in landscape.

---

## 7. UI language

The interface is a caption, not a cockpit. It is minimal and hairline at rest, and loud only for a beat when something happens.

**Shared rules**

- **No panels.** Text sits on the picture. Where legibility needs help, the image is dipped locally behind the text with no visible edge.
- **One accent per theme.** Sunshower: Lalang, as a small dot shaped like a tile seen end-on. Storm Lantern: one Ember Vermilion seal dot. The dot squashes once when pressed.
- **The HUD rests.** When nothing needs a decision it recedes. When something changes it reacts: the tai counter ticks, a tally stroke draws itself.
- **Seat winds** are single characters in thin circles. **Tai** is five short marks, the five steps of the Jade Stair.
- **Still no** glows, gradients, gold, ornament borders, badges, ribbons or starbursts.

**Sunshower** uses thin Sunlit Bone hairlines with a soft ink shadow so they hold against a bright sky. Prompts are small bone-coloured chips with a real shadow that pop in with one bounce and leave within a second.

**Storm Lantern** uses the scored-tally idea: thicker, round-ended strokes in Old Bone on the dark, like marks scratched into stone.

**Touch targets.** The HUD is hairline; the controls are not. Claim buttons (chow, pong, kong, win, pass) are big bone chips sized for thumbs, at least 48 CSS px on the short side, placed within reach of the right thumb in landscape, inside the safe area.

**Callouts.** On a claim or a win, a big word slams in and leaves: **碰 PONG**, **槓 KONG**, **食胡 WIN** (and a smaller **吃 CHOW**). Set in the logo face of the active theme, in Sunlit Bone or Old Bone with the CJK character in vermilion. It scales down into place, lands with a small screen shake and is gone in under a second.

> **In the 3D build.** The whole UI is DOM in `src/ui/`, isolated from `src/render/`, so that a UI specialist can restyle it without touching the scene. It reads core events and sends player intents; it never reads or writes game state directly. Layout uses CSS safe-area insets. The local dip behind text is a soft radial gradient, not a box.

---

## 8. Motion and VFX

The rule from the lore: **weather answers the table.** Effects are physical things (air, water, dust, cloth, light) and they bounce.

| Event | Sunshower | Storm Lantern |
| --- | --- | --- |
| **Deal** | Hands wash tiles in a patch of sun; dust lifts and hangs | Tiles clatter under the lantern; rain beyond |
| **Draw** | The tile arcs up from the wall and settles with a small squash | The same |
| **Discard** | Tossed with a slight tumble. Lands with a small squash and a clean clack | Lands with a squash and a ring of round dust puffs |
| **Chow** | A cat's-paw of wind: one ripple | The lantern flame shivers |
| **Pong** | One gust bends every braid, sleeve and stalk on the same arc and lets them spring back | The lantern flame flattens sideways, then springs back |
| **Kong** | A cloud shadow slides over the table for a second | The whole table hops |
| **Win** | The cloud opens and the tiles light up one by one like struck keys | Every flame leans east, holds, and snaps upright |
| **Heavenly Hand** | The sun-shower stops in mid-air and every bead of rain holds the sun | Rain hangs. Sound drops out |

Where the stylized sheets are silent (Sunshower: deal, draw, chow and kong; Storm Lantern: deal, draw, chow and the Heavenly Hand), the cell is a proposal in the spirit of that sheet.

**Allowed particles.** Sunshower: raindrops, dust, pollen and petals, splashes. Storm Lantern: rain, splashes, smoke puffs, dust, embers. **Never:** sparkles, coins, confetti, glyphs, runes or energy trails.

### Game feel

The spec lists eleven techniques (see [v1-spec.md](v1-spec.md), Game feel). How each is done in this art direction:

| # | Technique | In this look |
| --- | --- | --- |
| 1 | Hit-stop on a discard | 2 to 3 frames, with a crisp snap and the squash above |
| 2 | Camera jolts | Low frequency, only on pong, kong and wins |
| 3 | Slow-motion on the winning tile | Time ramps down as the tile falls and snaps back for the tally. In Sunshower the rain slows with it |
| 4 | Win camera | Swoops to table level with depth of field and frames the winning hand |
| 5 | Callouts | Section 7 |
| 6 | Particles on melds | The allowed particles above, lit by the theme's key light, with cheap bloom on jade and bone |
| 7 | Squash and stretch | Selected tiles lift and warm slightly; dropped tiles bounce |
| 8 | Directional light | Sunshower: strong sun, rain glints, long soft blue shadows. Storm Lantern: the lantern pool and a cool rim |
| 9 | Tossed discards | A slight tumble, never a slide |
| 10 | A reactive HUD | Tai marks tick in; tally strokes draw with a bright leading edge |
| 11 | Seamless outro | The win camera moves from play to tally with no screen cut |

Two reconciliations between the spec and the direction sheets:

- The spec asks for lit particle bursts. The direction sheets forbid sparkles. The bursts are made of the allowed particles only.
- The spec asks for glowing HUD trails. Storm Lantern forbids energy trails in the world. Trails are a UI stroke with a bright leading edge, and they stay in the HUD.

**Accessibility.** A reduced-motion setting turns off camera jolts, screen shake and time ramps and shortens the win cinematic.

> **In the 3D build.**
> - All timings, easing curves, camera shots, shake amplitudes and particle parameters are data in config files, not constants in code.
> - Particles are one system: a single `Points` object or one instanced quad mesh, a few hundred particles at most, one draw call.
> - Hit-stop and slow-motion scale the render clock only. The rules engine has no clock.
> - Camera jolts are a low-frequency offset on a camera rig node, so they stack cleanly with the win camera move.
> - Haptics and sound are hooks with placeholder effects in v1. They go through a small interface so a native wrapper can replace the web implementation.
> - Everything in this section must fit the mobile budgets: under 100 draw calls, DPR capped at 2, 60 fps on a mid-range Android phone.

---

## 9. v1 build targets (screen concepts)

Eight screen concepts, called the FF screens, in [`docs/art/targets/`](art/targets/). Phil saw them on 2 Jan 2027 and OK'd them ("not bad"). **They are the targets the v1 screens are polished toward.**

| Screen | Image | Build page today |
| --- | --- | --- |
| 1. Loading | [screens-ff-01-loading.jpg](art/targets/screens-ff-01-loading.jpg) | `/?screen=loading` |
| 2. Menu | [screens-ff-02-menu.jpg](art/targets/screens-ff-02-menu.jpg) | `/?screen=menu` |
| 3. Deal, portrait | [screens-ff-03-deal.jpg](art/targets/screens-ff-03-deal.jpg) | `/?scene=deal` |
| 4. Claim prompt | [screens-ff-04-claim.jpg](art/targets/screens-ff-04-claim.jpg) | `/?scene=claim` |
| 5. Win | [screens-ff-05-win.jpg](art/targets/screens-ff-05-win.jpg) | `/?screen=results` |
| 6. Settings | [screens-ff-06-settings.jpg](art/targets/screens-ff-06-settings.jpg) | `/?screen=settings` |
| 7. Tile sets | [screens-ff-07-tilesets.jpg](art/targets/screens-ff-07-tilesets.jpg) | None. v1 has one tile set and no such page |
| 8. Deal, landscape | [screens-ff-08-deal-landscape.jpg](art/targets/screens-ff-08-deal-landscape.jpg) | `/?scene=deal` at 844 × 390 |

What they set:

- **An abstract jade-gold centre pool.** No table. A soft-edged pool of pale jade lit gold at its rim, where the discards land.
- **A hairline HUD.** Round and hand at the top left, the wall count and the menu at the top right, on one thin rule.
- **Portrait opponent cards** at the top, the left and the right, each with its seat wind, name and score.
- **Lacquer and gold-hairline buttons.** Dark lacquer pills with a thin gold edge; the one that matters is filled.

**The visual polish pass toward these targets comes later. It is not part of the change that added these images, and it has not been started.** The build today is the layout from M2 with its first-pass look: the Sunshower ground, the placeholder tile faces, bone chips for buttons. Nothing in the scene or the UI was restyled when the targets were added.

### Where the targets and this document differ

These need Phil's ruling before the polish pass, because sections 1 to 8 were written first and say otherwise in places. They are listed, not resolved.

| Target | This document |
| --- | --- |
| Gold hairlines, gold-cornered frames on the cards, a gold-lit pool | Section 1: "No gold ... no glow-edged frames". Section 7: "Still no glows, gradients, gold, ornament borders" |
| A dark ground, near black, with warm light | Section 1: Sunshower "will not go dark, smoky or monumental". The targets sit nearer Storm Lantern's values, or are a third look |
| A bordered panel for the tai list on the win screen, bordered cards on the tile sets screen | Section 7: "No panels. Text sits on the picture" |
| Each opponent has a rack of tile backs under its card | The M2 direction was "walls minimal or implied"; the build shows a tile count on each card and no racks |
| Discards lie loosely in the pool | The build lays them in rows, in the order thrown, so that all of them can be read |
| The portrait hand is one row of thirteen or fourteen small tiles | The build now uses two rows of seven, about twice the width, after the follow-up that asked for the largest tiles the width allows |
| The win callout is 胡 WIN | Section 7 and the spec: 食胡 WIN |
| A tile sets page with locked sets | v1 has Play, Settings and Theme only, one tile set, and no collection (spec, section 1) |
| Claim and win callouts, petals and light on a win | These are M3 (juice and the win cinematic), not M2 |
