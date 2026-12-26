# Places

Small worlds of 30 × 30 m, each made by code from a seed and opened alone. A development page beside the game: it imports the character, the view and the input from `../src` and changes nothing there.

`npm start`, then http://localhost:8080/places/ . An address such as `#forest/7/60/30` opens one place with seed 7, 60% rich and 30% difficult. A fifth word is the time of day: `#forest/7/60/30/evening`.

| File | What it does |
|---|---|
| `worlds/<id>.js` | one place: a recipe that returns data. `forest.js` = height ground, `house.js` = pieces |
| `kit.js` | the toolbox for those files: numbers by name, noise, lines, cutting, walls, stairs, colours |
| `place.js` | recipe → ground, paint, things → hand edits on top. Undo, save, load. No drawing |
| `model.js` | shapes for the kinds of things, and their colliders |
| `scene.js` | draws a place, redoes what changed, grows it, clears it away. Holds the lists and the simple look |
| `real.js` | the new look: light, shadows, ground, water, levels of quality. Uses the six files below |
| `air.js` | sky worked out from the height of the sun, clouds, light of the sky, haze, film-like brightness |
| `looks-2.js` | more materials (weathered and corrugated steel, glazed tiles, floors) and shapes several places use: container, drum, pallet, wheel, rope, pipes, letters, soft cushions, blocks of flats, hanging cloth, parasol |
| `stuff.js` | 26 material pictures drawn by the graphics chip when the first place opens, 10 more from `looks-2.js` and `looks-3.js` when a place first needs them, and the list of materials by name |
| `looks-3.js` | more materials and shapes for cave, dungeon, islands, moon, volcano (section 5) |
| `shape.js` | the seen shapes: same words as `model.js`, but round, with normals, edges and real sizes |
| `leaves.js` | 12 leaf pictures, and trees, palms, ferns, bushes, tufts built from them |
| `looks-1.js` | more seen shapes for `real.make`: skins over rings, animals, cactus, roofs, windows, wheels, bamboo, creepers, ice, heaps; `wild` = the common rock, grass and bush as real ones |
| `shade.js` | the shaders: things, leaves, ground, water, grass |
| `wind.js` | the one wind of a place: `gust(time, place)` 0 to 1.5, for the picture and for the sound |
| `trace.js` | footprints, bent plants, rings on water. Only while he walks |
| `bake.js`, `glow.js` | the dark of corners, once per place · bloom, only at High |
| `walk.js` | physics and the crash dummy, only while he walks |
| `look.js` | camera by finger, and the finger rules an editor needs |
| `sound.js`, `tones.js` | what one hears, and the single sounds as numbers (section "Sound") |
| `plain.js` | what makes the simple look stand on the ground: sky, haze, dark corners, soft spots, grain, water |
| `hours.js` | the time of day: other numbers for `air.js` |
| `climb.js` | when Auto may try a better picture again |
| `editor.js` | the editor: brushes, single things, undo, saving. Owns no data, everything goes through `place.js` |
| `main.js`, `index.html`, `list.js` | page and menu |
| `publish.mjs` | copies what the page needs into a folder for any web server: `node places/publish.mjs <folder>` |
| `test/` | `look.cjs` pictures of the new look from chosen distances, `stuff.cjs` a sheet of all materials, `trace.cjs` footprints, wind and what they leave behind, `check.mjs` rules, `walk.mjs` can he get through, `shots.cjs` pictures of one place, `menu.cjs` the menu pictures, `page.cjs` the page by touch, `edit.cjs` every tool of the editor by touch, `visit.cjs` all places from simple to rich, `hands.cjs` the editor and a walk in all places. `sound.cjs` measures all sounds (a folder as third argument gets them as .wav), `auto.mjs` Auto on made-up phones, `steps.mjs` which ground he hears under each step, `cost.cjs` how long a picture takes against an older version. `SITE=http://localhost:8099/` in front of the last four tests a published folder, `LOOK=phone` (high, simple) fixes the look |

## The rules for a place file
1. No `Math.random()`, and no counter shared between things. `p.dice('name', id)` gives numbers that belong to one thing. Ids must stay the same when a slider moves, or the hand edits of the owner lose their things.
2. `rich` only adds (use `need`, `min`, `most`), `hard` only changes the ground and what lies in the way. At 0 the place must still be recognised at once.
3. There is always one way through that he can walk. Tell it to the test with `route(p)`.
4. At most 95,000 triangles and about 120 draw calls in `check.mjs`. Every kind and variant is one call, two with a shadow.
5. A changed generator gives other results: raise `version`, then old removals by hand turn into small empty circles instead of hitting the wrong things.

He copes with: slopes up to 0.30 (rise per metre), long ones up to 0.20; stairs with 0.16 m rise on treads of 0.42 m; ledges of 0.25 m; bumps of 0.18 m; stones at least 1.2 m wide with gaps up to 0.20 m; planks at least 0.8 m wide (0.5 m on difficult ground); doors at least 1 m. Over 0.42 m is a wall to him, and 0.45 to 1.25 m he can vault if the top is flat. Grip 0.4 is ice he can still walk on if it is level.

## The new look
A place that has a `real: { … }` block is drawn the new way at the levels **Phone** and **High**. **Simple** has flat faces and plain colours (section 7). The button at the top right goes Auto, High, Phone, Simple. Auto begins at Phone on a touch screen and at High on a computer. If pictures take longer than 26 ms it first draws fewer dots, then goes one level down and remembers that. Before Simple comes a lighter Phone with cheaper shadows and less grass. After 45 s without a slow picture, and only while nobody plays, it tries one level higher; a failed try doubles the waiting time, and a level that failed twice in a place is not tried there again until the button is pressed (`climb.js`, `test/auto.mjs`). The corner at the top right shows how long the place took to open, and after 12 seconds the level and how many dots per point are drawn: **these are the numbers to read off on a real phone.** `?look=phone` in the address fixes a level.

Everything in `real` is about what is SEEN. `make` stays as it is: it gives the colliders, the simple look and the numbers for the editor. Never change `make`, `r`, `tints`, `variants`, ids, `height` or `scatter` for the look, or saved edits and routes break.

**While he walks** walls are not cut open. The eye comes inside, as in most games (`inside` in `main.js`, `wallBehind` in `walk.js`): any solid box wider than 1.2 m and higher than 1.1 m counts as a wall for it. A doorway hung with a picture of the outside needs `screen: [wide, high]` on its kind. Smaller things that hide him become see-through, branches lose their leaves one after the other; what reaches only to his knees stays.

### 1. The place
```js
real: {
  air: { sun: [235, 38], haze: 2.2, clouds: 0.45, fog: [6, 70, 9], ground: '#5a5a38' },   // all options: top of air.js
  grass: { tall: 0.13 },                                                                   // short grass, metres
  water: { deep: '#132a24', shallow: '#4a5f45', murk: 3, dark: 2.5, waves: 1.8, foam: 0, flow: [0.12, 0.02] },
  wet: 0.8, rain: 1, mirror: true,                                                         // only for wet nights: things shine, rings in puddles, the street is mirrored
  stuff: { '#8a5a44': 'boards' }, colours: { '#8a5a44': '#6f5540' },                       // what a colour in the make() functions is made of, and the quieter colour it gets
},
```
`air`: brightness follows by itself, level white ground always gets the brightness `light` (1 day, 0.5 dusk, 0.17 the market). Night, caves, space, volcano: `own: 1` takes the four colours of `light.sky` as the sky and nothing else, `sunColour` and `sunlight` give moonlight, `sunlight: 0` none. `glow` is how bright shining things are, `spill` how much light they throw around them, `rooms` the rooms behind windows, `lamp` the strength of `light.lamps` (1 = as strong as their `power` says). `fog: [starts, metres one sees, how high it lies]`. `exposure` last, only for taste. `sky: [4 colours, horizon first]` replaces `light.sky` for `own`. `skylight` (1.5) lifts the shade: 2.1 under trees.

`below: 60`: a sea of cloud that many metres below, for places without ground (`islands.js`).

`water`: `murk` per metre until one cannot see the bottom, `dark` per metre until the deep colour is reached, `waves` strength of the small waves, `foam` 1 for the sea, `drink: [r, g, b]` how much of red, green and blue it swallows per metre (left out: taken from `shallow` and `dark`), `sky` how much open sky it mirrors: 1 for the sea, about 0.35 for a brook under trees, or it is a white strip from low down. Sand near the water gets wet by itself, the net of light on the bottom comes by itself.

### 2. The ground
Each paint may have `real: { stuff, colour, blades, wet, steep, high }`. Colours here are the true ones, darker than one thinks: grass `#55602f`, soil `#6b5642`, dry sand `#c4aa82`, asphalt `#4a4b4e`, snow `#cfd5da`, never whiter: brighter snow burns out in the sun and loses its shape.
- `bladeColour`: short grass in another colour than the ground, for example dune grass on sand. A grown patch then has no hard outline.
- `stuff: 'lava'` with `glow: 3` (or `hot: true` on the paint): dark crust, glowing cracks.
- The paints every place offers to the owner's hand (snow, ice, lava, stones, meadow, the plain colours) have their materials in one list, `EARTH_REAL` in `real.js`. Do not repeat them in a place.
- `blades` 0..1 share of short grass that grows on it. `wet` 0..1: over 0.35 puddles form in the low spots of the picture, 1 is a puddle, 1.2 muddy water that throws light back (rice fields). `steep: 'bank'` = name of the paint that shows where it is too steep. `high` -0.3..0.3: which one lies on top at a border.
- Borders between paints are made by the shader from nine corners of the ground, so they no longer go in steps of 25 cm: torn by noise, the higher spot of the two pictures wins. No need for paint speckles or lines in between.
- `layers: true`: rock laid down in thin bands by height (canyon walls, a cliff). Walls of earth and rock get their picture from the side by themselves.
- A paint without `real` gets a material by its name (`GUESS` in `real.js`).
- `real.earth: { snow: { … } }` in a place: how one of the paints for the owner's hand looks there, when the common one does not fit (`market.js`: melting snow, wet tar).

### 3. A kind of thing
```js
barrel: { …, make: …, real: { stuff: { tint: 'metal', '#b07a52': 'boards' }, tints: ['#77736b', …], colours: { … }, top: 'moss' } }
```
- `stuff`: one name for all of it, or colour → name; `tint` is the part with the thing's own colour, `all` the rest. `tints`: the true colours, in the same order as the old `tints`. A colour chosen by the owner's hand stays.
- `top`: 'moss' | 'patchy' (moss on about half of it: steps, paving) | 'snow' | 'sand' | 'litter' | 'soil' settles on what looks upward.
- `mirror: false`: not drawn in the wet street (far houses).
- `one: [i, n]` on a shape in `real.make`: each thing shows only one of n such shapes, counted along its row, so neighbours differ. No extra call, only corners. The shop signs in `market.js` use it.
- `spin: true`: every other one is drawn turned by half, so four variants look like eight (only for shapes that are the same from both sides). `split: true`: each slab becomes one, two or three stones with their own joints. Both change only the picture (`dungeon.js`).
- The foot of everything takes the colour of the ground it stands on by itself. Materials with `wear: 0` (plastic, cloth, steel) stay clean.
- `hide: true` leaves out what the new look does better (painted foam, fake reflections). `far: true` + `make(b, d, v, far)`: outside the 30 m the far version is drawn. `shadow`, `dark: false` (throws no darkness on the ground), `spill: false`, `pure: true` (colours as they are).
- `real.make(b, d, v, far)`: its own seen shape, when the old one does not hold up. Keep the size and place of the solid parts of `make`, use the same dice numbers. Plants: `hue: [r, g, b]` (factors up to 1) and `foot0` (light left at the lower end of a card) keep twigs from looking alike; use many small cards at the tips, not one large one. Extra shapes: `limb`, `lathe`, `slab`, `stone`, `card` (top of `shape.js`); ready plants in `leaves.js`: `spruce`, `broadleaf`, `palmTop`, `rosette`, `tuft`, `bush`.
- On single shapes in `make` one may write `stuff: 'room'` (a window with a room behind it; needs a `box`, and `glow` for the light in it), any other material, `shade: 0.5`, `top`, `crisp: true`. The simple look ignores them.
- Stretched kinds (`box`, `post`, `wall`, `plank` …) get their material from their colour, or from `stuff: 'concrete'` in `put(…)`.

A kind every place has (`glass`, `box` …) can be given another seen shape in one place: `glass: { ...BASIC.glass, real: { make … } }` in its `kinds` (see `house.js`). In a stretched kind a bar that must work whichever way the pane stands is drawn at all four corners.
- `letters(b, 'TEXT', height, colour, { at, turn, bold })` writes with strokes, capitals and digits only: two triangles per stroke, so keep it short on things that stand there fifty times.
- Rooms without a sky: `air.own: 1` with a dark horizon and a bright top. If the lowest colour is black, every upright wall is black too, because it gets its light from the side (`metro.js`).

Materials: `plain grass soil sand rock gravel snow bark wood lacquer painted boards brick plaster concrete metal steel plastic rust cloth tiles asphalt litter moss patchy straw roof ice lava palmtrunk skin room`. From `looks-2.js`: `weathered corrugated glazed floorboards smalltiles terrazzo oldconcrete finegravel wallpaint canvas wetstreet slush`; one with `from` borrows the picture of another material at another size and gloss and costs no memory. Leaves: `needles twig fern palm blades herb ivy wheat banana bamboo bare snowy`.

### 4. Weather
`weather: { …, real: { … } }`: other numbers for the new look only. `thin: true` makes streaks that turn to the eye (rain: `size: [0.006, 0.4]`, `opacity: 0.3`, up to 1600). `flat: true` are pointed leaves, each a little different. Whatever comes close to the eye fades out.

### 5. More for special places (`looks-3.js`)
- Materials: `flowstone` (dripstone, cave walls), `regolith` (moon dust), `clinker` (cooled lava), `foil`, `hull`, `cells` (spacecraft), `crystal` (one looks into it; give it `glow` 0.3 to 0.55). A file of its own may bring more: an entry in `MATERIALS` there is all it takes, each costs about 1.6 MB at Phone. They are drawn when a place first uses them, so they do not slow down the others.
- Shapes: `lumpy` (turned, but not round), `drip`, `quartz`, `rockbar`, `stones` (old wall), `flame`, `roundtree`, `rope`, `puff`, `chip` (a stone of 25 triangles), `lamp`, `print`, `planet`, `volcano`.
- `real: { soft: 0.3, clear: 0.4 }` on a kind: smoke, cloud, flame, spray. The outline fades and is torn by noise (`soft` = how fine it is torn, per metre; `flow` = metres per second it runs down). `clear` = how much one sees through. Such things lie over each other and every layer costs, so use few and never fill the screen with them.
- `water: { …, real: { lava: 1.7, flow: [x, z], throws: 0.35 } }`: the sheet is lava, and it lights the land.
- Cliffs get their picture from the side by themselves. Leaves are read one step finer than usual, so twigs stay twigs from afar and do not melt into lobes. Trees outside the 30 m (`far`) let their branches hang, or one sees only trunks. A thin `mat` (under 3 cm) of soil, sand, gravel, leaves, moss, snow, straw or grass has a torn edge by itself.
- Unlit sky colours are lifted to the brightness of a day sky before `light` counts. For a black sky with a little light in the shade make only the fourth colour (the zenith) grey, as on the moon.

### 6. Wind and traces
- **Wind** (`wind.js`): `gust(scene.t, place)` says how hard it blows, 0 to 1.5; with `x, z` at a spot. The shaders use the same formula, so a sound that follows it fits what one sees. A gust runs over the place down the wind and carries short waves over wheat, rice and grass. How windy each place is stands in `STRONG` there (moon 0, cave 0.1, islands 1.15). `real: { wind: { strong, from, fast } }` in a place overrules it. A sway that is worked out by `move` gets the wind as its fourth argument: `move: (t, o, m, w) => …`.
- Whatever has `sway` leans the way the wind blows. Trees bend with trunk and crown: any shape of nothing but bark (or fruit) and leaves, taller than 2 m. Their colliders stay where they are; at 2 m height a gust moves a trunk about 3 cm.
- Cloth: `swing: (x, y) => 0..1` beside `sway` says how free each corner is (0 = tied). `hanging` in `looks-2.js` does it by itself.
- **Footprints** (`trace.js`): soil 50 s, mud 45 s, sand 130 s, snow 260 s, slush 120 s, moon dust 20 minutes, chosen by the material of the paint. On grass and moss a soft dark mark for 22 s, where the blades lie flat. Nothing on stone, wood, ice, gravel and leaves, but wet soles for up to 24 s after he stood in water. A dot of the picture stores where under the sole it lies, not how deep it is, so the outline is sharp although a dot is 12 cm wide. A new print replaces whole dots of an older one under it.
- **Plants** give way round him, swing back and stay flat for about 18 s where he trod. The picture is flat: a plant on a roof over his head would bend too, so only what is within 1.7 m of his feet does.
- **Rings** on water sheets and on ground that is wet enough to hold puddles, five at a time.
- Simple has the same wind, and plants are pushed away from the one point where he stands. No prints, no picture.
- Cost: no extra pass, no extra draw call, no triangle. Memory while he walks 0.5 MB at Phone, 2 MB at High (and as much on the processor), 64 KB for the plants. Reads: ground 1 more, things 1 more only while a wet sole is about, plants and blades of grass 1 more per corner. The processor needs about 0.1 to 0.2 ms per picture here; drawn without a graphics card a picture takes no longer with prints and bent grass than before (see "What it costs"). Not measured on a phone. Shadows of swaying things stand still.

### 7. Simple, the hours, brightness
- **Simple** (`plain.js`): the same sky and sun as above, but each place keeps the brightness its plain colours were chosen for (`light.hemi`, `light.sun`). The dark of corners is worked out once on the processor and painted into the colours of the corners: per kind, and on the ground from what stands around. Soft dark spots lie under things on floors and islands and under his soles. The haze is worked out per corner, and the grain (one read of a 128 × 128 picture) only within 14 m of the eye; further away there are soft blots in the colours of the corners. The ground has smooth slopes: with flat faces a low sun drew stripes on the hills outside, where the triangles are long and thin. Against the simple look before, drawn here without a graphics card, a picture takes 5% longer from above (−7 to +9% over the 18 places) and 12% longer while he walks (6 to 19%, most on bare open ground: harbour and beach); nearly all of it is the read of the grain. 1 to 3 draw calls more, no pass, about 0.1 MB, and 5 to 45 ms more when a place opens.
- **Hours** (`hours.js`): As made, Morning, Noon, Evening, Night, for all places with a sky (not house, cave, metro, dungeon, moon, volcano). They change sun, haze and brightness, and everything follows: also dust, snow and paper in the air, and lamps. Lanterns and windows (`glow` over 0.52) are nearly out at noon, dim in the morning, and on in the evening and at night. `light: { lit: 0.12 }` says that they are nearly out in a place as it was made too (`site.js`; for the new look that is `air.glow`). `real: { day: true }` on a kind: it does not shine like a lamp but by the light of day (clouds). The sky is worked out once per change: 5 to 30 ms here, plus the corners and the big shadow drawn once.
- **Air as a thing** (simple look): `glow: 2` on a shape = nothing but the colour of the sky behind it (the dark side of the Earth on the moon), `clear` with `mist: true` on a kind = a sheet of haze in the colour of the hour that fades out before its edge (the streets under `roofs.js`). Never give haze a fixed colour, it stays pink at night.
- **Brightness**: `BRIGHT` in `air.js`. ACES was compared with AgX in six places and stayed: AgX is milky as it comes, and pink on sand when it is made stronger.
- **Shadows**: from above the big shadow covers 48 m (2.3 cm per dot). While he walks it covers only the 30 m and is turned to fit: 1.5 to 1.9 cm per dot, still drawn once. His own shadow has 0.7 cm.
- **Water**: the light's way through the water counts, bent at the surface. Whatever lies in it is darkened colour by colour (`uDrink`), a rock near the surface makes the water thin over it, his legs too.

### What it costs
`check.mjs` counts the new look too: at most 185,000 triangles and 135 calls at Phone with everything rich, he comes on top (25,000 to 30,000 and 11). The big shadow is drawn once, and again only after a change or while something loose rolls. One dot of the ground reads 20 to 35 pictures, a thing about 20, a leaf about 18, water about 25; 13 of these are the two soft shadows, which are cheap reads. Memory at Phone about 120 MB, at High about 190 MB (worked out, not measured) and more with the size of the screen. After ten places in a row, and after the same ten again, nothing stays behind: 5 shapes, 15 pictures, 12 MB of script memory. With everything rich, him walking and the big shadow redrawn in the same picture, the heaviest places (site, canyon, forest) reach 200,000 to 211,000 triangles; standing, forest reaches 270,000. **None of this has been measured on a phone.**

At Phone, wind, footprints, bent plants, rings, the new water and the hours together cost next to nothing against the version before them (071e6e9), drawn without a graphics card, with the same number of dots: over the 18 places 0 to 2% from above and −1 to +4% while he walks; the market 4 to 5% in both, because its shops and signs have 12,000 triangles more. An earlier measurement said 22 to 33%: there the older page had already gone over to fewer dots by itself (306 × 544 instead of 360 × 640) and the newer one had not. `test/cost.cjs` compares two versions with the same dots; use it, do not time two open pages by hand.

Look at a place with `node places/test/look.cjs <id> phone <folder> over,near,low,close,walk`, and ask each time what gives it away. `test/stuff.cjs` and `test/leaf.cjs` draw all materials and all leaves on a sheet.

## Sound
No files: noise through filters, and 41 short sounds that are worked out as numbers when they are first needed. It starts with the first touch, sleeps in the menu, when the page is hidden and when it is switched off with the button under the look button (remembered).
- One place = one entry in `PLACES` at the end of `sound.js`. `B.wind` follows the same gusts as the leaves (it asks `wind.js`, how loud it is stands in the recipe). `B.spots('torch', …)` = things with a spot, the nearest ones sound, also those placed or removed by hand. `B.shore` = wide things such as a stream. `B.around` = now and then. `echo` = the room.
- Steps: `walk.js` reports each foot in the tick in which it touches something (`onland`). `Bed.floor` looks up what is under it: water, rug, thing, paint. The lists from material to sound are at the end of `tones.js`: a new material belongs there, or it sounds like stone.
- Whatever goes wrong in `sound.js` ends the sound and nothing else (`#safe`): pictures and steps go on, and the button starts it anew. The volume begins at 0.5, and a limit behind the compressor lets nothing past -3 dB, not even a mistake. `test/sound.cjs` makes it throw in five places and sends something forty times too loud through it.
- Never more than 40 audio nodes. On the moon nothing is heard but breath and dull steps.
- Phones play hardly anything under 300 Hz, so a rumble needs a part above that. `test/sound.cjs` measures it.
- **Nobody has listened to it yet.** Loudness, pitch and timing are measured, whether it sounds right is for an ear to say.

## Edited by hand
Open a place and press **Edit**. One finger works, two fingers always move the camera; the yellow frame says that a finger changes something.

| Tool | What it does |
|---|---|
| Look | one finger turns the camera. From above, whole place |
| Ground | raise, lower, smooth, flatten (to the height where you start, and locks it), lock, unlock, original |
| Paint | the place's own ground, then colours every place has. Ice is slippery, lava sends him back to the start. A weak brush leaves speckles |
| Grow | brush things on, rub them out (also what was placed by hand, unless locked; never walls and floors), original |
| Things | tap one to choose it: drag, turn, size, copy, delete, height, drop, colour, lock, original. Or pick a kind and tap where it should stand |
| Drop in | tap a spot and the crash dummy starts there. Stop walking leads back to the editor |

Edits are kept in the browser by themselves, per place. **Save** keeps versions under a name, gives and takes them as text, and leads back to generated, layer by layer. The text holds the three numbers and the edits, never the generated land. If the browser keeps nothing, it says so and the text is the way.

What a new seed or slider does: raised ground rides along, locked ground keeps its height, paint, density and hand-placed things stay. A removed thing leaves a small empty circle under another seed.

What a kind can say to the editor (all optional): `label: 'pillar'` its name there, `hand: false` keeps it out of the editor, `fresh: [w, h, d]` the size a stretched (`unit`) kind has when it is placed.

In code: brushes `begin`, `dab`, `end`; things `add`, `change`, `nudge` + `settle` while dragging, `remove`, `restore`; `floor(x, z, from)` what is under a spot; `back`, `again`; `save`, `load`. A generated thing that is changed becomes a hand-placed one with a new id.

Layers and ids follow well-known ideas: non-destructive edit layers (Unreal landscapes), density maps with a fixed threshold per plant (Horizon Zero Dawn, GDC 2017), dart throwing in a fixed order (compare Bridson 2007), space cut in halves (BSP). All code here was written for this project. Three.js and Rapier come from the CDN as in the game.
