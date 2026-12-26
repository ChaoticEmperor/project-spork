// Does he climb like a person: one foot on every stair, none skipped, no step back?
//   node test/stairs.mjs up|down|both [runs per stair shape] [first seed] [set]
// set = shapes (default: rises 10-22 cm, treads 25-45 cm) | slant (up to 30° across) | stop (lets go half-way, then goes on) | turn (turns round half-way)
//     | run (comes at a run) | kerb (one step) | yard (15 x 40 cm)          V=1 lists every run, HAND=0.4 sets the steady hand, FILM=k,from,seconds,frames draws run k
import { makeSim, run, fallen, snapshot, saveFilm, Vector3 } from './harness.mjs';
import { execSync } from 'node:child_process';
import { rng } from './situations.mjs';
const [,, which = 'both', runs = 4, from = 1, set = 'shapes'] = process.argv, { V, HAND, FILM, T } = process.env, D = 57.3;
const SHAPES = { shapes: [[.10, .30], [.10, .45], [.14, .30], [.15, .40], [.17, .25], [.17, .30], [.17, .35], [.20, .27], [.22, .25], [.22, .30]], kerb: [[.08, 4], [.12, 4], [.17, 4], [.22, 4]], yard: [[.15, .40]], one: [[.17, .30]] };
const film = FILM?.split(',').map(Number); let all = null;
export function climbRun(up, r, d, k, set) {
  const R = rng(k, Math.round(r * 1000 + d * 100)), n = set === 'kerb' ? 1 : 6, z0 = 3, B = [];
  for (let i = 0; i < n; i++) B.push({ p: [0, r * (i + 1) / 2, z0 + (i + .5) * d], s: [14, r * (i + 1), d] });
  B.push({ p: [0, r * n / 2, z0 + n * d + 5], s: [14, r * n, 10] });
  const L0 = n * d, slant = set === 'slant' ? (R() - .5) * 60 / D : 0, h = (up ? 0 : Math.PI) + slant, gap = (set === 'run' ? 4 : .5) + R() * 1.2, z = up ? z0 - gap : z0 + L0 + gap, speed = set === 'run' ? 3.3 + 1.5 * R() : [1.2, 1.4, .8, 1.2][k % 4], wait = .5 + R() * .4;
  const s = makeSim({ boxes: B, pos: [0, up ? .002 : r * n + .002, z], heading: h }), b = s.brain; if (HAND) b.support.roughHand = +HAND;
  run(s, wait); const t0 = b.time, o = { list: [], hand: 0, side: 0, c: 0, thigh: 0, lean: 0, tin: null, tout: null, back: 0, skip: 0, twice: 0, fell: null, done: false, dv: 0 }; let last = b.gait.legs.map((l) => l.state), first = -1, half = null, turned = false;
  const lim = 6 + L0 / .3 + (set === 'run' ? 2 : 0) + (set === 'stop' || set === 'turn' ? 5 : 0), v = new Vector3(), mg = b.rig.totalMass * 9.81;
  run(s, lim, { onTick: (t) => { t -= t0; if (o.done || o.fell !== null) return; const c = b.balance.com, mid = (c.z - z0) / L0;
    let go = speed, dir = h; if (set === 'stop' || set === 'turn') { if (half === null && (up ? mid > .5 : mid < .5)) half = t; if (half !== null && t < half + 2) go = 0; if (set === 'turn' && half !== null && t >= half + 2) { dir = h + Math.PI; turned = true; } }
    b.input.heading = dir; b.input.move.set(Math.sin(dir) * go, 0, Math.cos(dir) * go);
    const on = mid > -.1 / L0 && mid < 1; if (on) { o.tin ??= t; o.tout = t; o.c++; o.hand += Math.max(0, b.support.force.y) / mg; o.side += Math.hypot(b.support.force.x, b.support.force.z) / mg; if (!b.support.active) o.hand += 0; v.set(0, 1, 0).applyQuaternion(b.chest.q); o.lean += Math.atan2(v.dot(b.fwd), v.y) * D; for (const q of 'LR') { v.set(0, -1, 0).applyQuaternion(b.rig.byName['thigh' + q].q); o.thigh = Math.max(o.thigh, Math.atan2(v.dot(b.fwd), -v.y) * D); } }
    b.gait.legs.forEach((l, i) => { if (last[i] === 'swing' && l.state === 'stance') o.list.push([i, Math.round(b.terrain.height(l.ankle.x, l.ankle.z, l.ankle.y, 0) / r), t]); last[i] = l.state; });
    if (film && t >= film[1] && t < film[1] + film[2] && t - first >= film[2] / film[3] - 1e-6) { first = t; s.frames.push({ ...snapshot(s), t }); }
    if (fallen(s)) o.fell = t; b.events.length = 0;
    const fwd = turned ? !up : up; if (fwd ? c.z > z0 + L0 + .9 : c.z < z0 - .9) o.done = true; } });
  // the pattern: from the first stair on, every landing should be one stair further than the other foot
  let at = up ? 0 : n; for (const [, y] of o.list) { const g = (up ? 1 : -1) * (y - at); if (set !== 'turn') { if (g > 1) o.skip += g - 1; if (g < 0) o.back++; } at = y; } const inside = o.list.filter(([, y]) => y > 0 && y < n).length; o.twice = Math.max(0, inside - (n - 1));
  if (film) { const O = new URL('../out/', import.meta.url).pathname; execSync(`mkdir -p ${O}`); saveFilm(s, O + 'f.json'); execSync(`python3 ${new URL('./film.py', import.meta.url).pathname} ${O}f.json ${O}film.png 10 side`); }
  s.world.free(); o.hand /= o.c || 1; o.side /= o.c || 1; o.lean /= o.c || 1; o.time = o.tout - o.tin; return o;
}
for (const up of which === 'both' ? [true, false] : [which === 'up']) { all = [];
  for (const [r, d] of SHAPES[set] ?? (set === 'slant' || set === 'stop' || set === 'turn' ? [[.12, .30], [.17, .30], [.15, .40]] : [[.17, .30], [.15, .40]])) { const S = [];
    for (let k = +from; k < +from + +runs; k++) { if (film && k !== film[0]) continue; const o = climbRun(up, r, d, k, set); S.push(o); all.push(o); if (V) console.log(`   ${k} ${o.fell !== null ? 'FELL@' + o.fell.toFixed(2) : o.done ? 'ok' : 'STUCK'} ${o.time?.toFixed(1)}s hand ${(o.hand * 100).toFixed(0)}% ${o.list.map(([i, y]) => (i ? 'R' : 'L') + y).join(' ')}`); }
    say(`${up ? 'up  ' : 'down'} ${(r * 100).toFixed(0)}x${(d * 100).toFixed(0)} cm`, S); }
  say(up ? 'UP  ' + set : 'DOWN ' + set, all); }
function say(name, S) { const n = (f) => S.filter(f).length, m = (f) => S.reduce((a, o) => a + f(o), 0) / S.length;
  console.log(name.padEnd(14), `fell ${n((o) => o.fell !== null)}/${S.length} stuck ${n((o) => o.fell === null && !o.done)} | perfect ${n((o) => o.fell === null && o.done && !o.skip && !o.back && !o.twice)} | per run: skipped ${m((o) => o.skip).toFixed(2)} back ${m((o) => o.back).toFixed(2)} extra ${m((o) => o.twice).toFixed(2)} | ${m((o) => o.time || 0).toFixed(1)} s on them, thigh ${m((o) => o.thigh).toFixed(0)}°, lean ${m((o) => o.lean).toFixed(0)}°, hand lifts ${(100 * m((o) => o.hand)).toFixed(1)}% steers ${(100 * m((o) => o.side)).toFixed(1)}%`); }
