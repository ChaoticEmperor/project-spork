// Every action (src/actions.js) in every situation: does he fall, does he finish it, how fast and how far does the hand or foot get?
//   node test/actions.mjs [runs] [actions, comma|all|none] [situations, comma|all]      FROM=1 first seed, ROOT=other copy of the game
// none = he does nothing: how often does he fall in the same situations without any action?
// "gave way" is no fault when he is shoved or the stick is pushed: that is what he should do. "never began" = he was busy with something else for 3 s.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const ROOT = resolve(process.env.ROOT ?? new URL('..', import.meta.url).pathname), load = (f) => import(pathToFileURL(ROOT + f));
const { makeSim, run, fallen, Vector3 } = await load('/test/harness.mjs'), { ACTIONS } = await load('/src/config.js');
const { random } = await import('./situations.mjs');
// (where he stands decides how he stands about, see rest.js. Never far out: 2 km from the middle the engine counts in tenths of millimetres, and he slides about)
const [,, N = 48, which = 'all', where = 'all'] = process.argv, FROM = +(process.env.FROM ?? 1);
const go = (b, v, h) => { b.input.heading = h; b.input.move.set(Math.sin(h) * v, 0, Math.cos(h) * v); };
const shove = (b, R, size) => { const a = R() * 6.283, k = size * (0.6 + 0.4 * R()); b.push({ x: Math.sin(a) * k, y: 0, z: Math.cos(a) * k }); };
// before(s, b, R): what comes before the action · after(t, b, R, mem): what the player does while it runs (t from the start of the action)
const PLACES = {
  'from a stand': { before: (s, b, R) => { shove(b, R, 14); run(s, 1.2 + 4 * R()); } },
  'after a stop': { before: (s, b, R) => { const v = [0.9, 1.35, 3.3][Math.floor(R() * 3)], h = (R() - 0.5) * 2; go(b, v, h); run(s, 1 + 1.5 * R()); go(b, 0, h); run(s, 0.6 + 1.2 * R()); } },
  'shoved': { before: (s, b, R) => run(s, 1.5 + 2 * R()), after: (t, b, R, m) => { m.at ??= 0.1 + 2 * R(); if (!m.done && t > m.at) { m.done = true; shove(b, R, 46); } } },
  'stick pushed': { before: (s, b, R) => run(s, 1.5 + 2 * R()), after: (t, b, R, m) => { m.at ??= 0.1 + 2 * R(); m.v ??= [0.6, 1.35, 3.3][Math.floor(R() * 3)]; m.h ??= (R() - 0.5) * 5; if (t > m.at) go(b, t < m.at + 2 ? m.v : 0, m.h); } },
  'two in a row': { before: (s, b, R) => run(s, 1.5 + 2 * R()), again: true },
  'walking': { only: (a) => ACTIONS[a].walking, before: (s, b, R) => { const m = b.go = { v: 0.6 + 0.9 * R(), h: 0, turn: (R() - 0.5) * 0.8 }; go(b, m.v, 0); run(s, 2 + R()); }, after: (t, b) => { go(b, b.go.v, b.go.turn * Math.max(0, t)); } },
};
const H = new Vector3(0, -0.12, 0), f1 = (x) => x.toFixed(1), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
let bad = 0;
for (const name of which === 'all' ? Object.keys(ACTIONS) : which.split(',')) for (const [place, P] of Object.entries(PLACES)) {
  if (where !== 'all' && !where.split(',').some((w) => place.includes(w)) || P.only && name !== 'none' && !P.only(name)) continue;
  const fell = [], gave = [], never = [], hand = [], foot = [], ball = []; let froze = 0;
  for (let k = FROM; k < FROM + +N; k++) {
    const R = random(k * 977 + name.length * 31), s = makeSim({ pos: [(k % 40) * 0.37, 0.002, (k % 40) * 0.21] }), b = s.brain, F = ['forearmL', 'forearmR'].map((n) => b.rig.byName[n]), was = [null, null], v = new Vector3(), m = {}; let down = false, left = false, h = 0, f = 0, out = 0;
    run(s, 0.4); P.before(s, b, R);
    const watch = () => {
      const A = b.actions; if (fallen(s)) down = true; if (A.on && A.leaving) left = true; b.events.length = 0;
      F.forEach((p, i) => { v.copy(H).applyQuaternion(p.q).add(p.p); if (was[i] && A.on && !A.leaving) h = Math.max(h, v.distanceTo(was[i]) * 240); (was[i] ??= new Vector3()).copy(v); });
      if (A.on && !A.leaving) for (const L of b.gait.legs) f = Math.max(f, L.foot.v.length()); if (A.ball?.left) out = Math.max(out, A.ball.left.v);
    };
    // he may be in the middle of his easy step: ask again until he starts, as a player would
    let began = false; for (let i = 0; i < 720 && !began && !down; i++) { if (i % 24 === 0) b.input.act = name; run(s, 1 / 240, { onTick: watch }); began = b.actions.count > 0 || name === 'none'; }
    if (!began) { never.push(k); if (down) fell.push(k); s.world.free(); continue; }
    const T = b.time; let more = P.again;
    let calm = 0; for (let i = 0; i < 30 * (P.again ? 2 : 1) && calm < 1.6; i++) { if (b.actions.on || more) calm = 0; else calm += 0.25; run(s, 0.25, { onTick: () => { if (more && !b.actions.on) { more = false; b.input.act = name; } P.after?.(b.time - T, b, R, m); watch(); } }); if (!m.done && place === 'shoved' || place === 'stick pushed' && b.time - T < 4.5) calm = 0; }
    if (down) fell.push(k); if (left) gave.push(k); hand.push(h); foot.push(f); if (out) ball.push(out); if (b.rig.parts.some((p) => !Number.isFinite(p.p.x))) froze++;
    s.world.free();
  }
  bad += fell.length;
  console.log(`${name.padEnd(7)} ${place.padEnd(13)} fell ${String(fell.length).padStart(2)}/${N}  gave way ${String(gave.length).padStart(2)}  never began ${String(never.length).padStart(2)}  hand ${f1(mean(hand))} foot ${f1(mean(foot))} m/s${ball.length ? `  ball ${f1(mean(ball))}` : ''}${froze ? `  FROZE ${froze}` : ''}  ${fell.length ? 'fell: ' + fell.slice(0, 6).join(' ') : ''}${gave.length && !/shoved|stick/.test(place) ? ' gave way: ' + gave.slice(0, 6).join(' ') : ''}`);
}
console.log(bad ? `${bad} falls` : 'no falls'); process.exitCode = bad ? 1 : 0;
