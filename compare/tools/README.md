# Trace: where do the feet go?

Our character next to the baked clip, a point on every joint, 120 pictures a second. The clips are only a yardstick: the game never uses them.

- Look: `npm start`, then http://localhost:8080/compare/ and press **Trace**. Pick any joints. White = the baked path, the biggest dot = the joint now, thick feet dots = on the ground. **Normals** = where head (dark), chest (yellow) and hips (green) point, **Leg norm.** = knees and feet.
- **Everything at once**: `node compare/tools/all.cjs [out.json] [run,jump,…]` measures every joint in every move. gap = average distance between our path and the baked one in cm. Start, stop and crouch clips are only faded in, so their timing is no yardstick.
- Walk, run, sprint: `node compare/tools/steady.cjs out.json run` and `python3 compare/tools/steady.py out.json` (needs numpy)
- One-off moves: `node compare/tools/moves.cjs dir/m1.json start:4,stop:3.8`, `node compare/tools/moves.cjs dir/m2.json turn:3.8,jump:3.8,crouch:5`, then `python3 compare/tools/moves.py dir`
- Head: `node compare/tools/head.cjs`

`PAGE_ROOT=<other checkout>` measures another version. Clips and mannequin: Mesh2Motion, CC0 (`clips/CREDIT.txt`).
