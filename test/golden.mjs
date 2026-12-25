// Fingerprint of the motion: did a change that should change nothing really change nothing?
//   node test/golden.mjs [old] [new]        folders or git versions; default: HEAD against the files on disk
// Same code gives the same motion to the last digit, so one different digit shows. It does NOT say whether a change is good or bad: that is the gate's job.
import { createHash } from 'node:crypto';
import { copyOf, ROOT } from './copies.mjs';
const EVERY = 24;   // look at the body ten times a second

async function scenes(root) {
  const { makeSim, RAPIER, Vector3 } = await import(root + '/test/harness.mjs'), { SITUATIONS, rng } = await import(root + '/test/situations.mjs');
  const { go } = await import(root + '/test/scen.mjs'), { Partner } = await import(root + '/src/partner.js'), { Shooter } = await import(root + '/src/shooter.js');
  // one of the random situations of compare.mjs, always with the same seed
  const situation = (mode, si) => () => { const [T,, make] = SITUATIONS[mode][si], sc = make(rng(901, si)), s = makeSim({ boxes: sc.boxes ?? [], pos: sc.pos ?? [0, 0.002, 0] }); return [T, s, (t, b) => sc.act(t, b)]; };
  const once = (from, act) => { let done = false; return (t) => { if (!done && t >= from) { done = true; act(); } }; };
  return {
    'walk, shoved': situation('walk', 0), 'stairs': situation('walk', 1), 'bars': situation('walk', 2), 'strafe': situation('walk', 7), 'crouch': situation('walk', 8),
    'run, turns': situation('run', 0), 'run, jumps': situation('run', 4), 'vault': situation('run', 6), 'sprint, vault': situation('run', 7),
    'walk, vault': () => { const s = makeSim({ boxes: [{ p: [0, 0.4, 3], s: [5, 0.8, 0.34] }] }); let sent = false; return [7, s, (t, b) => { go(b.input, 1.35, 0); if (!sent && t > 1 && b.skills.vault.wants()) { sent = true; b.input.jump = true; } }]; },
    'jump on the spot': () => { const s = makeSim(), jump = once(0.8, () => { s.brain.input.jump = true; }); return [3, s, (t, b) => { go(b.input, 0, 0); jump(t); }]; },
    'aim and fire': () => { const s = makeSim(), gun = new Shooter(RAPIER, s.world, s.brain), at = new Vector3(); return [5, s, (t, b) => { go(b.input, 0, 0); b.input.aim = t > 0.4 ? at.set(Math.sin(t) * 3, 1.3, 7) : null; gun.update(1 / 240); if (t % 0.7 < 0.004) gun.fire(); }]; },
    'shove him': () => { const s = makeSim(), P = new Partner(RAPIER, s.world, [0.05, 0, 2], Math.PI); s.also = P.body.rig.parts; let sent = false; return [5, s, (t, b) => { go(b.input, sent ? 0 : 1.1, 0); if (!sent && t > 0.4 && b.skills.shove.canReach(P.body)) { sent = true; b.skills.shove.start(P.body); } P.tick(b); P.body.events.length = 0; }]; },
    'fall, get up': () => { const s = makeSim(), hit = once(1.6, () => s.brain.push({ x: 60, y: 0, z: 150 })); return [8, s, (t, b) => { go(b.input, t < 1.6 ? 1.35 : 0, 0); hit(t); }]; },
    'fall at a run': () => { const s = makeSim(), hit = once(2.5, () => s.brain.push({ x: 150, y: 0, z: -60 })); return [9, s, (t, b) => { go(b.input, t < 2.5 ? 3.3 : 0, 0); hit(t); }]; },
    'mid-air fall': () => { const s = makeSim(), drop = once(2.6, () => s.brain.skills.fall.start()); return [7, s, (t, b) => { go(b.input, t < 2.6 ? 3.3 : 0, 0); drop(t); }]; },
  };
}
// → { scene: { print, frames, modes } }
async function fingerprint(root) {
  const out = {};
  for (const [name, make] of Object.entries(await scenes(root))) {
    const [seconds, s, act] = make(), b = s.brain, h = createHash('sha1'), frames = [], modes = new Set();
    for (let k = 0; k < seconds * 240; k++) {
      act(b.time, b); b.tick(); s.world.step(); b.events.length = 0; modes.add(b.mode);
      if (k % EVERY === 0) { const f = Float64Array.from([...s.rig.parts, ...(s.also ?? [])].flatMap((p) => [p.p.x, p.p.y, p.p.z, p.q.x, p.q.y, p.q.z, p.q.w])); h.update(f); frames.push(f); }
    }
    s.world.free(); out[name] = { print: h.digest('hex').slice(0, 10), frames, modes: [...modes].join(' ') };
  }
  return out;
}
// where do two runs part, and how far (m) is the worst body part off within the next half second?
function parting(a, b) {
  if (a.frames[0].length !== b.frames[0].length) return 'different body parts';
  const i = a.frames.findIndex((f, k) => f.some((x, j) => x !== b.frames[k][j])); let far = 0;
  for (let k = i; k < Math.min(i + 6, a.frames.length); k++) a.frames[k].forEach((x, j) => { if (j % 7 < 3) far = Math.max(far, Math.abs(x - b.frames[k][j])); });
  return `same until ${(i * EVERY / 240).toFixed(1)} s, then up to ${far < 0.001 ? far.toExponential(0) + ' m' : (far * 100).toFixed(1) + ' cm'} apart half a second later`;
}
export async function compareGolden(rootA, rootB) {
  const A = await fingerprint(rootA), B = await fingerprint(rootB);
  return Object.keys(B).map((name) => ({ name, same: A[name].print === B[name].print, print: B[name].print, modes: B[name].modes, note: A[name].print === B[name].print ? '' : parting(A[name], B[name]) }));
}
if (process.argv[1].endsWith('golden.mjs')) {
  const [,, old = 'HEAD', now = ROOT] = process.argv, r = await compareGolden(copyOf(old, 'golden-old'), copyOf(now, 'golden-new')), other = r.filter((x) => !x.same);
  for (const x of r) console.log((x.same ? 'same     ' : 'DIFFERENT') + ' ' + x.name.padEnd(17), x.print, ' ' + (x.note || x.modes));
  console.log(other.length ? `\nThe motion changed in ${other.length} of ${r.length} scenes. Meant to? Then let the gate judge it: node test/gate.mjs ${old}` : `\nSame motion in all ${r.length} scenes.`);
  process.exitCode = other.length ? 1 : 0;
}
