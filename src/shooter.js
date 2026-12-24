// ─────────────────────────────────────────────────────────────────────────────
// shooter.js — the gun is bolted to a physical forearm, so the shot goes where the ARM points,
// not where the crosshair is. Recoil is a real impulse at the muzzle and travels through the body.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { SIZE } from './config.js';
import { hitTarget } from './level.js';

const HIT = (0xffff << 16) | 0x0035;        // world, props, bags, the other character — never the shooter
export class Shooter {
  constructor(RAPIER, world, body) {
    this.world = world; this.b = body; this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.cool = 0; this.muzzle = new Vector3(); this.dir = new Vector3(); this.hit = new Vector3(); this.shots = 0; this.hits = 0;
    this.recoil = 2.6; this.punch = 7;       // N·s
  }

  cast(origin, dir, far) {
    const r = this.ray; Object.assign(r.origin, { x: origin.x, y: origin.y, z: origin.z }); Object.assign(r.dir, { x: dir.x, y: dir.y, z: dir.z });
    return this.world.castRay(r, far, true, undefined, HIT);
  }

  // Where would a bullet go right now? (drives the red dot)
  update(dt) {
    this.cool -= dt;
    const F = this.b.rig.byName.forearmR;
    this.dir.set(0, -1, 0).applyQuaternion(F.q);
    this.muzzle.set(0, -0.335, 0.045).applyQuaternion(F.q).add(F.p);
    this.found = this.cast(this.muzzle, this.dir, 60);
    this.hit.copy(this.muzzle).addScaledVector(this.dir, this.found ? this.found.timeOfImpact : 60);
  }

  // is the arm up and roughly on target?
  get ready() { return !!this.b.aim && this.b.mode !== 'fall' && this.dir.dot(this.b.posture.aimDir) > 0.97; }

  fire() {
    if (this.cool > 0 || !this.ready) return null;
    this.cool = 0.19; this.shots++;
    const d = this.dir, F = this.b.rig.byName.forearmR.body, k = this.recoil;
    F.applyImpulseAtPoint({ x: -d.x * k, y: -d.y * k + k * 0.55, z: -d.z * k }, this.muzzle, true);
    const col = this.found?.collider, body = col?.parent();
    let target = null;
    if (body?.isDynamic()) {
      const j = Math.min(this.punch, body.mass() * 4);
      body.applyImpulseAtPoint({ x: d.x * j, y: d.y * j, z: d.z * j }, this.hit, true);
      target = body.userData?.target ?? null;
      if (target && target.down <= 0) { hitTarget(target); this.hits++; }
    }
    return { from: this.muzzle.clone(), to: this.hit.clone(), solid: !!col, target };
  }
}
