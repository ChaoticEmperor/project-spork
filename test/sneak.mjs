// Sneaking and walking quietly: rhythm, how softly the feet come down, turning, stopping, shoves.
//   node test/sneak.mjs [runs] [first seed] [sneak|creep|fast|quiet|all]        SPEED=0.57      ROOT=other copy of the game
// Exit code 1 if a limit is broken. `long steps` = share of the time he goes on long slow steps (stalk.js) and not on the quick ones that catch him.
import { fileURLToPath } from 'node:url';
const ROOT = process.env.ROOT ?? fileURLToPath(new URL('..', import.meta.url)), { makeSim, run, fallen, Vector3 } = await import(ROOT + '/test/harness.mjs'), { random } = await import(ROOT + '/test/situations.mjs');
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), span = (a) => (a.length ? Math.max(...a) - Math.min(...a) : 0), DEG = 180 / Math.PI;
const go = (i, v, h) => { i.heading = h; i.move.set(Math.sin(h) * v, 0, Math.cos(h) * v); };
// name: [speed, quiet, most steps a minute, shortest step (m)]
const KINDS = { creep: [0.3, false, 80, 0.2], sneak: [0.57, false, 80, 0.4], fast: [0.95, false, 95, 0.55], quiet: [0.98, true, 90, 0.6] };
// what the stick does after 3 s
const WAYS = { straight: (t, i, v) => go(i, v, 0), 'turn 60': (t, i, v, s) => go(i, v, t > 0 ? s * 1.05 : 0), bend: (t, i, v, s) => go(i, v, Math.max(0, t) * 0.3 * s), 'let go': (t, i, v) => go(i, t < 0 ? v : 0, 0), shoved: (t, i, v) => go(i, v, 0),
  'turn 90': (t, i, v, s) => go(i, v, t > 0 ? s * 1.57 : 0), 'come up': (t, i, v) => { go(i, t < 0 ? v : 1.35, 0); i.crouch = t < 0; if (t > 0) i.quiet = false; }, jump: (t, i, v, s, o) => { go(i, v, 0); if (t > 0 && !o.asked) { o.asked = true; i.jump = true; } },
  'jump at rest': (t, i, v, s, o) => { go(i, t < 0 ? v : 0, 0); if (t > 2 && !o.asked) { o.asked = true; i.jump = true; } }, 'let go, jump': (t, i, v, s, o) => { o.slip ??= (o.luck - 0.5) * 0.6; go(i, t < o.slip ? v : 0, 0); if (t > 0 && !o.asked) { o.asked = true; i.jump = true; } }, 'other way': (t, i, v) => { go(i, t < 0 ? v : v < 0.97 ? 0.98 : 0.57, 0); if (t > 0) i.quiet = v < 0.97; } };       // (let go, jump: the stick goes back up to 0.3 s before or after the button. other way: sneak to quiet, and back)

export function sneak(kind, way, k) {
  const [v0, quiet] = KINDS[kind], v = +(process.env.SPEED ?? v0), R = random(k), s = makeSim(), b = s.brain, start = 1 + R(), side = R() < 0.5 ? 1 : -1, wait = 3 + R() * 2, a = R() * 6.28, o = { luck: R(), fell: false, steps: [], down: [], chest: [], tip: [], hips: [], long: 0, all: 0, rest: 0 }, u = new Vector3(), was = [0, 0]; let from = null, hit = false;
  run(s, start, { onTick: () => { b.input.crouch = true; b.events.length = 0; } });
  run(s, wait + 7, { onTick: () => {
    const t = b.time - start - wait; b.input.crouch = true; b.input.quiet = quiet; WAYS[way](t, b.input, v, side, o); if (way === 'shoved' && !hit && t > 0) { hit = true; b.push(new Vector3(Math.sin(a) * 25, 0, Math.cos(a) * 25)); }
    if (fallen(s)) o.fell = true; o.all++; if (b.gait.ways.stalk?.on) o.long++;
    if (t > 0 && b.balance.vel.length() > 0.12) o.rest = t;
    for (const e of b.events) if (e.type === 'step' && t > -1) { o.steps.push([t, e.p.clone()]); o.down.push(-was[e.side > 0 ? 0 : 1]); } b.events.length = 0; b.gait.legs.forEach((L, i) => (was[i] = L.foot.v.y));
    if (t > 0) { from ??= [t, b.balance.com.clone()]; o.to = [t, b.balance.com.clone()]; u.set(0, 0, 1).applyQuaternion(b.chest.q); o.chest.push((Math.atan2(u.x, u.z)) * DEG); o.hips.push(b.pelvis.p.y); }
  } });
  o.v = from[1].distanceTo(o.to[1]) / (o.to[0] - from[0]); o.rate = (o.steps.length - 1) / (o.steps.at(-1)?.[0] - o.steps[0]?.[0]) * 60; o.length = o.v / o.rate * 60;      // (along the way he goes)
  s.world.free(); return o;
}

if (process.argv[1].endsWith('sneak.mjs')) {
  const [, , runs = '8', first = '1', which = 'all'] = process.argv; let bad = 0;
  for (const kind of Object.keys(KINDS)) if (which === 'all' || which === kind) for (const way of Object.keys(WAYS)) {
    const O = Array.from({ length: +runs }, (_, i) => sneak(kind, way, +first + i * 7)), fine = O.filter((o) => !o.fell), [, , most, least] = KINDS[kind], m = (f) => mean(fine.map(f)), falls = O.length - fine.length;
    const broken = []; if (falls > O.length * (way === 'shoved' || way.includes('jump') ? 0.13 : 0)) broken.push('falls');
    if (way === 'straight') { if (m((o) => o.rate) > most) broken.push('too many steps'); if (m((o) => o.length) < least) broken.push('short steps'); if (m((o) => span(o.chest)) > (kind === 'creep' ? 26 : 20)) broken.push('chest turns'); if (m((o) => mean(o.down)) > 0.15) broken.push('loud feet'); }
    if (way === 'let go' && m((o) => o.rest) > 2.5) broken.push('slow to rest'); bad += broken.length;
    console.log((broken.length ? 'FAIL ' : 'ok   ') + kind.padEnd(6), way.padEnd(12), `falls ${falls}/${runs}`, way === 'let go' ? `at rest after ${m((o) => o.rest).toFixed(2)} s, worst ${Math.max(...fine.map((o) => o.rest)).toFixed(2)}` : `${m((o) => o.v).toFixed(2)} m/s  ${m((o) => o.rate).toFixed(0)} steps/min of ${(m((o) => o.length) * 100).toFixed(0)} cm  soles land at ${m((o) => mean(o.down)).toFixed(2)} m/s` + (way === 'straight' ? `  chest turns ${m((o) => span(o.chest)).toFixed(0)}°  hips up and down ${(m((o) => span(o.hips)) * 100).toFixed(1)} cm` : ''), ` long steps ${(m((o) => o.long / o.all) * 100).toFixed(0)}%`, broken.join(', '));
  }
  process.exitCode = bad ? 1 : 0;
}
