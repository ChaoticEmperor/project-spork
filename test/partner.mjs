// two characters: walk up to the partner and shove him (or run into him)
import { RAPIER, Vector3, PHYSICS, snapshot, saveFilm } from './harness.mjs'; import { Character } from '../src/character.js'; import { Partner } from '../src/partner.js'; import { GROUPS } from '../src/config.js'; import { execSync } from 'node:child_process';
const OUT = new URL('../out/', import.meta.url).pathname;
const [,, what = 'shove', from, dur, n] = process.argv; const res = [];
for (let k = 0; k < (from ? 1 : 8); k++) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = PHYSICS.dt; world.numSolverIterations = PHYSICS.solverIterations;
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(1).setCollisionGroups(GROUPS.world)); world.step();
  const b = new Character(RAPIER, world, new Vector3(0, 0.002, 0), 0), P = new Partner(RAPIER, world, [0.05 * (k % 3), 0, 3], Math.PI); let shoved = 0, me = 0, him = 0, frames = [], last = -1, modes = new Set();
  for (let i = 0; i < 9 * 240; i++) { const t = b.time, d = P.body.pelvis.p.z - b.pelvis.p.z;
    b.input.move.set(0, 0, what === 'run' ? (t > 0.3 && t < 2.2 ? 3.3 : 0) : t > 0.4 && !shoved ? 1.1 : 0); if (what === 'shove' && !shoved && b.skills.shove.canReach(P.body) && d < 0.95) { shoved = t; b.skills.shove.start(P.body); }
    b.tick(); P.tick(b); world.step(); if (b.mode === 'fall') me = 1; if (P.body.mode === 'fall') him = 1; b.events.length = P.body.events.length = 0;
    if (from && t > +from && t < +from + +dur && t - last > dur / n) { last = t; const s = snapshot({ brain: b, rig: b.rig }), q = snapshot({ brain: P.body, rig: P.body.rig }); s.parts.push(...q.parts); frames.push(s); } }
  res.push(`${shoved ? 'shoved@' + shoved.toFixed(1) : ''} me ${me ? 'FELL' : 'up'} him ${him ? 'FELL' : 'stayed up'} his end ${P.body.mode} ${P.body.pelvis.p.clone().sub(P.home).setY(0).length().toFixed(2)} m from home`);
  if (from) { const two = { parts: [...b.rig.parts, ...P.body.rig.parts] }; saveFilm({ rig: two, frames, boxes: [] }, OUT + 'f.json'); execSync(`python3 test/film.py ${OUT}f.json ${OUT}film.png 10 side`); } world.free();
}
console.log(res.join('\n'));
