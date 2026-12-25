// Headless harness: runs the exact same modules as the browser game, without rendering.
import RAPIER from '@dimforge/rapier3d-compat';
import { writeFileSync } from 'node:fs';
import { Vector3, Quaternion } from 'three';
import { PHYSICS, GROUPS } from '../src/config.js';
import { Character } from '../src/character.js';
await RAPIER.init();
export { RAPIER, Vector3, Quaternion, PHYSICS, GROUPS };
export function makeSim({ boxes = [], pos = [0, 0.002, 0], heading = 0 } = {}) {
  const world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 });
  world.timestep = PHYSICS.dt; world.numSolverIterations = PHYSICS.solverIterations;
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(1).setCollisionGroups(GROUPS.world));
  for (const b of boxes) {
    const d = RAPIER.ColliderDesc.cuboid(b.s[0] / 2, b.s[1] / 2, b.s[2] / 2).setFriction(b.mu ?? 1).setCollisionGroups(b.m ? GROUPS.prop : GROUPS.world);
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), b.rx ?? 0);
    if (b.m) { b.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...b.p).setRotation(q)); world.createCollider(d.setMass(b.m), b.body); }
    else world.createCollider(d.setTranslation(...b.p).setRotation(q));
  }
  world.step(); // build the query structures so rays can see the floor
  const brain = new Character(RAPIER, world, new Vector3(...pos), heading);
  return { world, rig: brain.rig, muscles: brain.muscles, brain, frames: [], boxes };
}
export function snapshot(sim) {
  const b = sim.brain;
  return { t: b.time, heading: b.heading, label: b.mode + ' ' + b.gait.legs.map((L) => (L.state === 'swing' ? '-' : L.state === 'toeoff' ? 'o' : 'S')).join('') + ' ' + b.balance.vel.length().toFixed(1) + (b.gait.running ? 'R' : ''), parts: sim.rig.parts.map((p) => [...p.p.toArray(), p.q.x, p.q.y, p.q.z, p.q.w]) };
}
export function run(sim, seconds, { onTick, record = 0 } = {}) {
  const N = Math.round(seconds / PHYSICS.dt), every = record ? Math.round(1 / record / PHYSICS.dt) : 0;
  for (let i = 0; i < N; i++) {
    onTick?.(sim.brain.time, sim, i);
    sim.brain.tick();
    sim.world.step();
    if (every && i % every === 0) sim.frames.push(snapshot(sim));
  }
}
// frozen = the numbers broke (NaN) and Rapier switched the body off. He then stands still for ever, which must never count as "did not fall"
export const frozen = (sim) => sim.brain.rig.parts.some((p) => !Number.isFinite(p.p.x + p.p.y + p.p.z + p.torque.x + p.torque.y + p.torque.z) || !p.body.isEnabled());
export const fallen = (sim) => sim.brain.mode === 'fall' || frozen(sim);
export function saveFilm(sim, file, frames = sim.frames, boxes = sim.boxes) {
  writeFileSync(file, JSON.stringify({ names: sim.rig.parts.map((p) => p.name), half: sim.rig.parts.map((p) => p.half), frames, boxes: boxes.map((b) => ({ p: b.p, s: b.s, q: [Math.sin((b.rx ?? 0) / 2), 0, 0, Math.cos((b.rx ?? 0) / 2)] })) }));
}
