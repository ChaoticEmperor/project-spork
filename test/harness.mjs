// Headless harness: runs the exact same modules as the browser game, without rendering.
import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion } from 'three';
import { PHYSICS, GROUPS } from '../src/config.js';
import { Rig } from '../src/rig.js';
import { Muscles } from '../src/muscles.js';
import { Terrain } from '../src/terrain.js';
import { Brain } from '../src/brain.js';
await RAPIER.init();
export { RAPIER, Vector3, Quaternion, PHYSICS, GROUPS };
export function makeSim({ boxes = [], tone = 1.0, pos = [0, 0.002, 0], heading = 0 } = {}) {
  const world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 });
  world.timestep = PHYSICS.dt; world.numSolverIterations = PHYSICS.solverIterations;
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(1).setCollisionGroups(GROUPS.world));
  for (const b of boxes) {
    const d = RAPIER.ColliderDesc.cuboid(b.s[0] / 2, b.s[1] / 2, b.s[2] / 2).setTranslation(...b.p).setFriction(1).setCollisionGroups(GROUPS.world);
    if (b.rx) d.setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), b.rx));
    world.createCollider(d);
  }
  world.step(); // build the query structures so rays can see the floor
  const rig = new Rig(RAPIER, world, new Vector3(...pos), heading);
  const muscles = new Muscles(rig);
  for (const p of rig.parts) rig.setTone(p, 0, tone);
  const terrain = new Terrain(RAPIER, world);
  const brain = new Brain(rig, muscles, terrain);
  brain.heading = brain.input.heading = heading;
  return { world, rig, muscles, terrain, brain, frames: [] };
}
export function snapshot(sim) {
  return { t: sim.brain.time, heading: sim.brain.heading, label: sim.brain.mode + ' ' + sim.brain.legs.map((L) => L.state[1] === 't' ? 'S' : '-').join(''), parts: sim.rig.parts.map((p) => [...p.p.toArray(), p.q.x, p.q.y, p.q.z, p.q.w]) };
}
export function run(sim, seconds, { onTick, record = 0 } = {}) {
  const N = Math.round(seconds / PHYSICS.dt), every = record ? Math.round(1 / record / PHYSICS.dt) : 0;
  for (let i = 0; i < N; i++) {
    onTick?.(sim.brain.time, sim);
    sim.brain.tick();
    sim.world.step();
    if (every && i % every === 0) sim.frames.push(snapshot(sim));
  }
}
export const fallen = (sim) => sim.brain.pelvis.p.y - sim.brain.groundY < 0.5 || new Vector3(0, 1, 0).applyQuaternion(sim.brain.chest.q).y < 0.4;
import { writeFileSync } from 'node:fs';
export function saveFilm(sim, file, frames = sim.frames, boxes = []) {
  writeFileSync(file, JSON.stringify({ names: sim.rig.parts.map((p) => p.name), half: sim.rig.parts.map((p) => p.half), frames, boxes: boxes.map((b) => ({ ...b, q: b.rx ? [Math.sin(b.rx / 2), 0, 0, Math.cos(b.rx / 2)] : [0, 0, 0, 1] })) }));
}
