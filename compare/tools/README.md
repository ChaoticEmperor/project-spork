# Trace: where do the feet go?

Our character next to the baked clip, a point on every joint, 120 pictures a second. The clips are only a yardstick: the game never uses them.

- Look: `npm start`, then http://localhost:8080/compare/ and press **Trace**. Pick any joints. White = the baked path, the biggest dot = the joint now, thick feet dots = on the ground. **Normals** = where head (dark), chest (yellow) and hips (green) point, **Leg norm.** = knees and feet.
- **Everything at once**: `node compare/tools/all.cjs [out.json] [run,jump,…]` measures every joint in every move. gap = average distance between our path and the baked one in cm. Start, stop and crouch clips are only faded in, so their timing is no yardstick.
- **Every stride, frame by frame**: `node compare/tools/steps.cjs [out.json|-] [back,sneak,…|all] [runs]` plays each move several times. For a walk: where and when each foot lands and lifts, steps a minute, step length and width, hips, head, chest, and at which part of the stride a joint is furthest from the baked one, and which way. For starts and turns: the list of steps with time and place (cm ahead, cm left), and when head, chest, hips and feet have turned.
- Walk, run, sprint: `node compare/tools/steady.cjs out.json run` and `python3 compare/tools/steady.py out.json` (needs numpy)
- One-off moves: `node compare/tools/moves.cjs dir/m1.json start:4,stop:3.8`, `node compare/tools/moves.cjs dir/m2.json turn:3.8,jump:3.8,crouch:5`, then `python3 compare/tools/moves.py dir`
- **Actions** (wave, punch, throw, kick …): `node compare/tools/actions.mjs out/actions.json`, then `actions.py` (its head shows the whole command) gives reach, peak speed, order of the joints and the distance between our path and the clip's.
- Head: `node compare/tools/head.cjs`

## All 250 clips

- [../CATALOGUE.md](../CATALOGUE.md): one row per clip. Have we got it, could physics do it, what is its goal, which laws of physics does it break.
- `moves.json`: a page of facts for greeting, clapping, cheer-two-arms, punch-jab, punch-cross, kick-front, throw-ball, pick-up and kneel. `clips.json`: all numbers of all clips.
- Make them again (python3 with numpy, a few minutes; the head of `catalogue.py` shows the three commands): `unpack.mjs`, `catalogue.py`, `yardstick.py`. Opinions are in `catalogue.txt`, the measuring is in `measure.py`.
- `measure.py` checks a clip against the laws of physics: free fall, push of the floor, grip, balance point, spin in the air, strength of our muscles. On recordings of our own man it finds nothing wrong when he stands, walks, turns or jumps. At a run it can be 17 cm off, so small numbers there mean nothing. Clips that walk on the spot glide at a perfectly even speed, which alone costs them some centimetres of balance.

`PAGE_ROOT=<other checkout>` measures another version. Clips and mannequin: Mesh2Motion, CC0 (`clips/CREDIT.txt`).


## Adding a move

1. Copy its clip, unchanged, from Mesh2Motion into `compare/clips/`.
2. One line in `CLIPS` in `compare/main.js`: the file, and for a walk its speed and when its left foot lands. `measure()` in `clip.js` reads both off the clip.
3. One line in `ACTS`: the group of buttons, the name, and what we ask him to do. The comment above it explains each word.

Button, trace, `all.cjs` and `steps.cjs` find it there by themselves. The group Actions shows up as soon as a move is in it.
