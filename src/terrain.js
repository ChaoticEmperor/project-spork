// terrain.js — small ray helpers so the brain can "see" the floor in front of it.
import { Vector3 } from 'three';
import { GROUPS } from './config.js';

export class Terrain {
  constructor(RAPIER, world) {
    this.world = world;
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.flags = undefined;
  }
  // Height of the first surface below `fromY`. Falls back to `fallback` when there is none.
  height(x, z, fromY, fallback = 0, normal = null) {
    const r = this.ray;
    r.origin.x = x; r.origin.y = fromY; r.origin.z = z;
    if (normal) {
      const hit = this.world.castRayAndGetNormal(r, 4, true, this.flags, GROUPS.onlyWorld);
      if (!hit) { normal.set(0, 1, 0); return fallback; }
      normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
      if (normal.y < 0.5) normal.set(0, 1, 0);
      return fromY - hit.timeOfImpact;
    }
    const hit = this.world.castRay(r, 4, true, this.flags, GROUPS.onlyWorld);
    return hit ? fromY - hit.timeOfImpact : fallback;
  }
}
