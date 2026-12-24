// ─────────────────────────────────────────────────────────────────────────────
// partner.js — a second character with a very small brain: stand on your spot, watch the player, walk back
// when you have been pushed away. Balance, stumbling, falling and getting up all come from Character.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { GROUPS } from './config.js';
import { Character } from './character.js';

const v = new Vector3();

export class Partner {
  constructor(RAPIER, world, [x, y, z], heading) {
    this.home = new Vector3(x, y, z); this.face = heading;
    this.body = new Character(RAPIER, world, new Vector3(x, y + 0.002, z), heading, GROUPS.partner);
    this.awake = true; this.away = false;
  }

  tick(player) {
    const { body: b, home } = this, near = v.copy(player.pelvis.p).sub(b.pelvis.p).setY(0).length();
    // nobody around and standing calmly: freeze him, it saves half the physics
    const wake = near < 12 || b.mode !== 'stand' || b.balance.vel.length() > 0.1;
    if (wake !== this.awake) { this.awake = wake; for (const p of b.rig.parts) p.body.setEnabled(wake); }
    if (!wake) return;

    const I = b.input, back = v.copy(home).sub(b.pelvis.p).setY(0), d = back.length();
    if (d > 0.9) this.away = true; else if (d < 0.3) this.away = false;
    I.move.set(0, 0, 0);
    if (this.away && b.standTime > 0.8 || this.going) { I.move.copy(back).setLength(d > 1.5 ? 1.2 : 0.7); this.going = this.away; }
    if (b.mode === 'fall') this.going = false;
    if (!this.going) { // turn to face the player when he comes close
      const a = near < 5 ? Math.atan2(player.pelvis.p.x - b.pelvis.p.x, player.pelvis.p.z - b.pelvis.p.z) : this.face;
      if (Math.abs(Math.atan2(Math.sin(a - b.heading), Math.cos(a - b.heading))) > (this.turning ? 0.1 : 0.7)) { this.turning = true; I.heading = a; } else this.turning = false;
    }
    b.gaze = near < 9 ? player.byHead ?? player.rig.byName.head.p : null;
    b.tick();
  }
}
