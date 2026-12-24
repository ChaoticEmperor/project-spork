// film one station run: node test/lfilm.mjs "climb" <k> <from> <dur> <n> [cols] [view]   → /tmp/film.png
import { execSync } from 'node:child_process'; import { saveFilm } from './harness.mjs'; import { S, makeYard, play } from './level.mjs';
const OUT = new URL('../out/', import.meta.url).pathname;
const [,, name, k, from, dur, n, cols = 10, view = 'side'] = process.argv; const [x, z, h, sec, mk, until] = S[name];
const s = makeYard(x, z, h); if (process.env.SUP) s.brain.support.amount = +process.env.SUP;
const r = play(s, +from + +dur + 0.1, mk(+k), { film: [+from, +dur, +n] }); console.log(r, s.log.join(' '), s.frames.length);
const near = [...s.level.solids].filter((b) => b.s[0] < 20 && b.s[2] < 20 && Math.hypot(b.p[0] - s.frames[0].parts[0][0], b.p[2] - s.frames[0].parts[0][2]) < 9);
saveFilm(s, OUT + 'f.json', s.frames, near); const d = JSON.parse((await import('node:fs')).readFileSync(OUT + 'f.json')); d.boxes.forEach((b, i) => { if (near[i].q) b.q = near[i].q; }); (await import('node:fs')).writeFileSync(OUT + 'f.json', JSON.stringify(d));
execSync(`python3 ${new URL('./film.py', import.meta.url).pathname} ${OUT}f.json ${OUT}film.png ${cols} ${view}`);
