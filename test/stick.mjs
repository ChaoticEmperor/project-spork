// A player who really works the stick: circles, zigzags, jumps in a turn, a thumb that never holds still.
//   node test/stick.mjs [part of a name | gate | all] [runs] [first seed]
// `gate` (the default) is the set the gate judges. The others are there to look at.
// SECRET=<file.mjs> adds patterns from a file outside the repo (export const PATTERNS = { name: [walk or run speed for the lag, fn] }).
import { makeSim, run, fallen, frozen } from './harness.mjs'; import { random } from './situations.mjs'; import { go } from './scen.mjs';
const PI = Math.PI, SECONDS = 8, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const facing = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));

// (t, input, R, side, memo): t seconds since the thumb went down, R = dice, side = +1 or −1 (turns left or right), memo = a place to remember things
const flip = (t, every) => (Math.floor(t / every) % 2 ? 1 : -1);
export const PATTERNS = {
  'run circle 5 s': (t, i, R, s) => go(i, 3.3, t * 2 * PI / 5 * s),
  'run circle 2.5 s': (t, i, R, s) => go(i, 3.3, t * 2 * PI / 2.5 * s),
  'run zigzag 0.7 s': (t, i, R, s) => go(i, 3.3, flip(t, 0.7) * 0.87 * s),
  'jump while turning': (t, i, R, s, m) => { go(i, 3.3, t * 0.6 * s); const n = Math.floor(t / 1.5); if (n > (m.n ?? 0)) { m.n = n; i.jump = true; } },
  'thumb wobble': (t, i, R, s, m) => {
    if (t >= (m.next ?? 0)) { m.next = t + 0.25; m.out = 0.4 + R() * 0.6; m.h = (m.h ?? 0) + (R() - 0.5) * 1.2; }
    const l = m.out; go(i, l < 0.62 ? 0.4 + l * 1.6 : 2.6 + Math.min(1, (l - 0.62) / 0.3) * 0.7, m.h);   // same stick → speed rule as src/input.js
  },
  // lets go at a random moment, stands, runs again: 3 stops in 8 s
  'stop at a run': (t, i, R, s, m) => { if (t >= (m.next ?? 0)) { m.on = !m.on; m.next = t + (m.on ? 1.5 + R() * 0.8 : 1.4); } go(i, m.on ? 3.3 : 0, 0); },
  // …and changes his mind 0.15 to 1 s after letting go: straight on, at a walk, to the side or back
  'stop, stick back': (t, i, R, s, m) => {
    if (t >= (m.next ?? 0)) { m.on = !m.on; m.next = t + (m.on ? 2.2 + R() * 0.8 : 0.15 + R() * 0.9); if (m.on) { const k = m.v ? Math.floor(R() * 4) : 0; m.v = k === 1 ? 1.35 : 3.3; m.h = (m.h ?? 0) + [0, 0, PI / 2, PI * 0.98][k] * s; } }
    go(i, m.on ? m.v : 0, m.h);
  },
  'walk circle 3.5 s': (t, i, R, s) => go(i, 1.35, t * 2 * PI / 3.5 * s),
  'walk zigzag 1 s': (t, i, R, s) => go(i, 1.35, flip(t, 1) * 0.79 * s),
};
export const GATE = Object.keys(PATTERNS);
Object.assign(PATTERNS, {
  'walk circle 5 s': (t, i, R, s) => go(i, 1.35, t * 2 * PI / 5 * s),
  'tap, run': (t, i) => go(i, t % 0.8 < 0.3 ? 3.3 : 0, 0),
  'reverse 1.2 s, run': (t, i, R, s) => go(i, 3.3, Math.floor(t / 1.2) % 2 ? PI * 0.98 * s : 0),
  'reverse 1.2 s, walk': (t, i, R, s) => go(i, 1.35, Math.floor(t / 1.2) % 2 ? PI * 0.98 * s : 0),
  'sprint, then 90': (t, i, R, s) => go(i, t < 1.4 ? 3.3 : 4.8, t < 4.5 ? 0 : PI / 2 * s),
  'sprint, then back': (t, i, R, s) => go(i, t < 1.4 ? 3.3 : 4.8, t < 4.5 ? 0 : PI * 0.98 * s),
});
if (process.env.SECRET) { const more = (await import(process.env.SECRET)).PATTERNS; Object.assign(PATTERNS, more); GATE.push(...Object.keys(more)); }

// one run → when he fell (s, or null), mean speed (m/s) and how far his hips point away from the stick (rad)
export function playStick(name, seed) {
  const R = random(seed * 31), sim = makeSim(), b = sim.brain; run(sim, 0.35 + R() * 0.2);
  const side = R() < 0.5 ? -1 : 1, memo = {}, t0 = b.time; let fell = null, speed = 0, lag = 0, n = 0;
  b.push({ x: R() * 6 - 3, y: 0, z: R() * 6 - 3 }); b.alert = 0;     // a tiny nudge, so that no two runs are alike
  for (let i = 0; i < 240 * SECONDS; i++) {
    const t = b.time - t0; PATTERNS[name](t, b.input, R, side, memo); b.tick(); sim.world.step(); b.events.length = 0;
    if (fallen(sim)) { fell = t; break; }
    if (t > 1) { speed += b.balance.vel.length(); lag += Math.abs(wrap(b.input.heading - facing(b.pelvis.q))); n++; }
  }
  const froze = frozen(sim); sim.world.free();
  return { fell, froze, speed: n ? speed / n : 0, lag: n ? lag / n : 0 };
}

if (process.argv[1].endsWith('stick.mjs')) {
  const [,, which = 'gate', runs = 16, from = 1] = process.argv, all = Object.keys(PATTERNS), list = which === 'all' ? all : which === 'gate' ? GATE : all.filter((k) => k.includes(which));
  for (const name of list) {
    const r = Array.from({ length: +runs }, (_, k) => playStick(name, +from + k)), falls = r.filter((x) => x.fell !== null), mean = (k) => r.reduce((s, x) => s + x[k], 0) / r.length;
    console.log(name.padEnd(20), `fell ${falls.length}/${runs}`.padEnd(12), `speed ${mean('speed').toFixed(2)} m/s, hips ${(mean('lag') * 57.3).toFixed(0)}° off the stick `, falls.slice(0, 8).map((x) => (x.froze ? 'FROZE ' : '') + x.fell.toFixed(1)).join(' '));
  }
}
