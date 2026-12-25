# Places

Small worlds of 30 × 30 m, each made by code from a seed and opened alone. A development page beside the game: it imports the character, the view and the input from `../src` and changes nothing there.

`npm start`, then http://localhost:8080/places/ . An address such as `#forest/7/60/30` opens one place with seed 7, 60% rich and 30% difficult.

| File | What it does |
|---|---|
| `worlds/<id>.js` | one place: a recipe that returns data. `forest.js` = height ground, `house.js` = pieces |
| `kit.js` | the toolbox for those files: numbers by name, noise, lines, cutting, walls, stairs, colours |
| `place.js` | recipe → ground, paint, things → hand edits on top. Undo, save, load. No drawing |
| `model.js` | shapes for the kinds of things, and their colliders |
| `scene.js` | draws a place, redoes what changed, grows it, clears it away |
| `walk.js` | physics and the crash dummy, only while he walks |
| `look.js` | camera by finger, and the finger rules an editor needs |
| `editor.js` | the editor: brushes, single things, undo, saving. Owns no data, everything goes through `place.js` |
| `main.js`, `index.html`, `list.js` | page and menu |
| `publish.mjs` | copies what the page needs into a folder for any web server: `node places/publish.mjs <folder>` |
| `test/` | `check.mjs` rules, `walk.mjs` can he get through, `shots.cjs` pictures of one place, `menu.cjs` the menu pictures, `page.cjs` the page by touch, `edit.cjs` every tool of the editor by touch, `visit.cjs` all places from simple to rich, `hands.cjs` the editor and a walk in all places. `SITE=http://localhost:8099/` in front of the last four tests a published folder |

## The rules for a place file
1. No `Math.random()`, and no counter shared between things. `p.dice('name', id)` gives numbers that belong to one thing. Ids must stay the same when a slider moves, or the hand edits of the owner lose their things.
2. `rich` only adds (use `need`, `min`, `most`), `hard` only changes the ground and what lies in the way. At 0 the place must still be recognised at once.
3. There is always one way through that he can walk. Tell it to the test with `route(p)`.
4. At most 95,000 triangles and about 120 draw calls in `check.mjs`. Every kind and variant is one call, two with a shadow.
5. A changed generator gives other results: raise `version`, then old removals by hand turn into small empty circles instead of hitting the wrong things.

He copes with: slopes up to 0.30 (rise per metre), long ones up to 0.20; stairs with 0.16 m rise on treads of 0.42 m; ledges of 0.25 m; bumps of 0.18 m; stones at least 1.2 m wide with gaps up to 0.20 m; planks at least 0.8 m wide (0.5 m on difficult ground); doors at least 1 m. Over 0.42 m is a wall to him, and 0.45 to 1.25 m he can vault if the top is flat. Grip 0.4 is ice he can still walk on if it is level.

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
