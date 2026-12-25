# Trace: where do the feet go?

Our character next to the baked clip, a point on every joint, 120 pictures a second. The clips are only a yardstick: the game never uses them.

- Look: `npm start`, then http://localhost:8080/compare/ and press **Trace**. Big dots = the foot is on the ground, white = the baked path.
- Walk, run, sprint: `node compare/tools/steady.cjs out.json run` and `python3 compare/tools/steady.py out.json` (needs numpy)
- One-off moves: `node compare/tools/moves.cjs dir/m1.json start:4,stop:3.8`, `node compare/tools/moves.cjs dir/m2.json turn:3.8,jump:3.8,crouch:5`, then `python3 compare/tools/moves.py dir`
- Head: `node compare/tools/head.cjs`

`PAGE_ROOT=<other checkout>` measures another version. Clips and mannequin: Mesh2Motion, CC0 (`clips/CREDIT.txt`).
