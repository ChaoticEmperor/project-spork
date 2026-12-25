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
| `main.js`, `index.html`, `list.js` | page and menu |
| `test/` | `check.mjs` rules, `walk.mjs` can he get through, `shots.cjs` pictures, `page.cjs` the page by touch |

## The rules for a place file
1. No `Math.random()`, and no counter shared between things. `p.dice('name', id)` gives numbers that belong to one thing. Ids must stay the same when a slider moves, or the hand edits of the owner lose their things.
2. `rich` only adds (use `need`, `min`, `most`), `hard` only changes the ground and what lies in the way. At 0 the place must still be recognised at once.
3. There is always one way through that he can walk. Tell it to the test with `route(p)`.
4. At most 95,000 triangles and about 120 draw calls in `check.mjs`. Every kind and variant is one call, two with a shadow.
5. A changed generator gives other results: raise `version`, then old removals by hand turn into small empty circles instead of hitting the wrong things.

He copes with: slopes up to 0.30 (rise per metre), long ones up to 0.20; stairs with 0.16 m rise on treads of 0.42 m; ledges of 0.25 m; bumps of 0.18 m; stones at least 1.2 m wide with gaps up to 0.20 m; planks at least 0.8 m wide (0.5 m on difficult ground); doors at least 1 m. Over 0.42 m is a wall to him, and 0.45 to 1.25 m he can vault if the top is flat. Grip 0.4 is ice he can still walk on if it is level.

## Edited by hand
`place.save()` gives a text with the three numbers and the edits, never the generated land. Brushes: `begin`, `dab`, `end`. Things: `add`, `change`, `remove`, `restore`. `back()` and `again()` undo and redo. A generated thing that is changed becomes a hand-placed one with a new id.

Layers and ids follow well-known ideas: non-destructive edit layers (Unreal landscapes), density maps with a fixed threshold per plant (Horizon Zero Dawn, GDC 2017), dart throwing in a fixed order (compare Bridson 2007), space cut in halves (BSP). All code here was written for this project. Three.js and Rapier come from the CDN as in the game.
