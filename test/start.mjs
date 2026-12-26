// Setting off out of a stand: how quickly is he on his way, where do his feet land, and does he fall?
//   node test/start.mjs [runs] [first seed] [kinds|all] [tree] '{"START.back":0.2}'
// Prints the middle run: speed after 0.4 and 0.8 s, seconds to 90% of the speed he wants, and the first footfalls as time@metres ahead of his weight.
import { random } from './situations.mjs';
const [, , n = '24', first = '1', which = 'all', tree = new URL('..', import.meta.url).pathname, patch = '{}'] = process.argv;
const { makeSim, run, fallen } = await import(tree + '/test/harness.mjs'), { go } = await import(tree + '/test/scen.mjs'), { SteadyHand } = await import(tree + '/src/input.js'), C = await import(tree + '/src/config.js');
for (const [k, x] of Object.entries(JSON.parse(patch))) { const [g, m, i] = k.split('.'); if (i === undefined) C[g][m] = x; else C[g][m][i] = x; }
// What the touch stick asks for, pushed out this far (0 to 1): the same numbers as Input.read in src/input.js
const STICK = (l) => l <= 0.12 ? 0 : l < 0.62 ? 0.4 + l * 1.6 : 2.6 + Math.min(1, (l - 0.62) / 0.3) * 0.7;
// slide: a thumb takes so long to push the stick out to `rim` (s). Full stick from the first tick, as with a key, hid 13 falls in 550
// aim: Aim pressed after so long, looking this way (rad)
// v: speed, wait: he stands so long, off: stick this far to the side (rad), let go after so long, before: what he did first
const KINDS = {
  walk: (R) => ({ v: 1.35, wait: 0.3 + R() * 0.4 }), 'walk, one foot ahead': (R) => ({ v: 1.35, wait: 2 + R() * 2.5 }),
  run: (R) => ({ v: 3.3, wait: 0.3 + R() * 0.4 }), 'run, one foot ahead': (R) => ({ v: 3.3, wait: 2 + R() * 2.5 }),
  sprint: (R) => ({ v: 4.8, wait: 0.3 + R() * 3 }), slant: (R) => ({ v: R() < 0.4 ? 1.35 : 3.3, wait: 0.3 + R() * 3, off: (R() - 0.5) * 1.6 }),
  'any way': (R) => ({ v: R() < 0.4 ? 1.35 : 3.3, wait: 0.3 + R() * 3, off: (R() - 0.5) * 6.28 }), 'let go': (R) => ({ v: R() < 0.4 ? 1.35 : R() < 0.7 ? 3.3 : 4.8, wait: 0.3 + R() * 3, off: (R() - 0.5) * 0.8, till: 0.1 + R() * 1.1 }),
  'after a stop': (R) => ({ v: R() < 0.4 ? 1.35 : 3.3, wait: 0.2 + R() * 2.6, before: R() < 0.5 ? 1.35 : 3.3, off: (R() - 0.5) * 0.8 }), 'out of a crouch': (R) => ({ v: R() < 0.4 ? 1.35 : 3.3, wait: 0.8 + R() * 1.5, crouch: true }),
  'thumb slides out': (R) => ({ v: 3.3, wait: 0.3 + R() * 3, slide: 0.03 + R() * 0.12, rim: 1 }), 'slow thumb': (R) => ({ v: 3.3, wait: 0.3 + R() * 3, slide: 0.15 + R() * 0.3, rim: 1 }),
  'thumb, walk': (R) => ({ v: 1.33, wait: 0.3 + R() * 3, slide: 0.03 + R() * 0.25, rim: 0.58 }), 'Aim on the way': (R) => ({ v: 3.3, wait: 0.3 + R() * 3, aim: 0.05 + R(), to: (R() - 0.5) * 6 }),
  'turn at once': (R) => ({ v: 3.3, wait: 0.3 + R() * 3, turn: 0.2 + R() * 1.2, to: (R() < 0.5 ? -1 : 1) * (0.5 + R() * 2.6) }), shoved: (R) => ({ v: 3.3, wait: 0.3 + R() * 3, push: 0.1 + R() * 1.2, to: 0 }),
};
const mid = (a) => { a = a.filter((x) => x !== null).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }, f = (x, d = 2) => x.toFixed(d);
let all = 0, down = 0;
for (const name of which === 'all' ? Object.keys(KINDS) : which.split(';')) {
  const at4 = [], at8 = [], t90 = [], steps = [], bad = [], hand = [];
  for (let k = +first; k < +first + +n; k++) {
    const R = random(k * 6151 + name.length * 977), K = KINDS[name](R), s = makeSim(), b = s.brain, off = K.off ?? 0; let fell = null;
    run(s, 0.3); if (K.before) { run(s, 2.5 + R(), { onTick: () => go(b.input, K.before, 0) }); run(s, 0.6, { onTick: () => go(b.input, 0, 0) }); }
    if (K.crouch) run(s, K.wait, { onTick: () => { b.input.crouch = true; } }); else run(s, K.wait, { onTick: () => go(b.input, 0, 0) });
    b.input.crouch = false; const t0 = b.time, was = b.gait.legs.map((L) => L.touch), feet = []; let v4 = null, v8 = null, v9 = null, most = 0;
    const push = K.push && { x: (R() - 0.5) * 60, y: 0, z: (R() - 0.5) * 60 }; let pushed = false, tick = 0; const thumb = new SteadyHand();
    run(s, K.till ? K.till + 2.5 : 4, { onTick: () => {
      const t = b.time - t0, v = b.balance.vel.x * Math.sin(off) + b.balance.vel.z * Math.cos(off); if (K.slide && tick++ % 4 === 0) thumb.follow(0, STICK(K.rim * Math.min(1, 0.1 + 0.9 * t / K.slide)), 1 / 60);
      if (K.aim && t > K.aim) b.input.aim = { x: b.pelvis.p.x + 3 * Math.sin(K.to), y: 1.4, z: b.pelvis.p.z + 3 * Math.cos(K.to) };
      go(b.input, K.slide ? thumb.speed : K.till && t > K.till ? 0 : K.v, K.turn && t > K.turn ? K.to : off);
      if (push && !pushed && t > K.push) { pushed = true; b.push(push); }
      if (t >= 0.4) v4 ??= v; if (t >= 0.8) v8 ??= v; if (v > 0.9 * K.v) v9 ??= t; if (fell === null && fallen(s)) fell = t; most = Math.max(most, b.support.help ?? 0);
      b.gait.legs.forEach((L, i) => { const last = feet.at(-1); if (L.touch && !was[i] && !(last?.i === i && t - last.t < 0.12)) feet.push({ i, t, a: (L.ankle.x - b.balance.com.x) * Math.sin(off) + (L.ankle.z - b.balance.com.z) * Math.cos(off) }); was[i] = L.touch; });
    } });
    s.world.free(); all++; if (fell !== null) { down++; bad.push(`${k}@${f(fell, 1)}`); continue; }
    at4.push(v4); at8.push(v8); t90.push(v9); steps.push(feet); hand.push(most);
  }
  const typical = [0, 1, 2, 3].map((i) => { const F = steps.map((x) => x[i]).filter(Boolean); return F.length ? `${f(mid(F.map((x) => x.t)))}@${f(mid(F.map((x) => x.a)))}` : ''; }).join(' ');
  console.log(`${name.padEnd(21)} fell ${bad.length}/${n}  0.4 s ${f(mid(at4))}  0.8 s ${f(mid(at8))} m/s  90% ${K90(t90)} s  feet ${typical}  hand ${f(Math.max(0, ...hand))}  ${bad.join(' ')}`);
}
function K90(a) { const m = mid(a); return Number.isFinite(m) ? f(m) : '  - '; }
console.log(`fell ${down}/${all}`);
