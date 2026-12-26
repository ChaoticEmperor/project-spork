// ─────────────────────────────────────────────────────────────────────────────
// trace.js — what he leaves behind and what gives way to him: footprints, grass that bends and comes back, rings on water. Only while he walks, given back afterwards.
//
// Nothing is drawn into a picture here, so there is no extra pass. The processor writes a few dots into two small pictures that lie flat over the 30 m:
//   prints   256 × 256 (High: 512). A dot does not say how deep the ground is there, or a sole of 27 cm would be a smear of two dots. It says WHERE UNDER THE SOLE this dot lies and which way
//            the foot points. From that the ground works out the true outline of the sole, sharp from any distance, with one single read.
//            red, green: metres from the ankle, along the foot and across · blue: what kind of ground + the direction · alpha: when it is gone (seconds on the clock of this walk; below 0: on a thing, not on the ground)
//            So nothing has to be redrawn to let prints fade: the shader looks at the clock.
//   brush    128 × 128, soft between the dots: which way plants are pushed (red, green) and how flat they are trodden (blue). Every dot is a small spring, only those near him are worked out.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SIZE, HALF, clamp, hypot } from './kit.js';
import { NAMES } from './stuff.js';

const { abs, min, max, floor, ceil, sin, cos, atan2, PI } = Math, half = THREE.DataUtils.toHalfFloat, NB = 128, RINGS = 5;
// the sole he is drawn with: from the ankle back to the heel, forward to the toes, half its width (metres)
const HEEL = 0.07, TOE = 0.2, WIDE = 0.05, RIM = 0.035;
// kinds of ground that take a print: number in the shader, seconds until it is gone. How deep and dark each one is stands in DENT below
const KIND = { soil: [1, 50], sand: [2, 130], snow: [3, 260], slush: [3, 120], regolith: [4, 1200], grass: [6, 22], moss: [6, 22] }, MUD = [5, 45], WET = [0, 24], DRIPS = 9;      // DRIPS: so many seconds his soles stay wet after water
const PUSH = 0.44, BACK = 46, CALM = 4.2, RISE = 0.055;      // how far round him plants give way (m); the spring that brings them back (1/s²) and what calms it (1/s); how fast trodden grass gets up (share per second)

const dot = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
export class Trace {
  /** u: the shared uniforms of the shaders. The four of this file are added to them */
  constructor(u) { this.u = u; this.none = dot(); Object.assign(u, { uPrints: { value: this.none }, uBrush: { value: this.none }, uTrack: { value: new THREE.Vector4(0, 0, 0, 0) }, uRing: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)) } }); this.on = false; }
  start(place, side) {
    this.stop(); this.on = true; this.place = place; this.side = side; this.clock = 0; this.feet = [{}, {}]; this.live = []; this.ring = 0; this.things = 0; this.waved = -9;
    this.prints = new THREE.DataTexture(this.P = new Uint16Array(side * side * 4), side, side, THREE.RGBAFormat, THREE.HalfFloatType); this.brush = new THREE.DataTexture(this.B = new Uint8Array(NB * NB * 4).fill(128), NB, NB); this.brush.minFilter = this.brush.magFilter = THREE.LinearFilter;
    for (let i = 2; i < this.B.length; i += 4) this.B[i] = 0; this.S = new Float32Array(NB * NB * 5); this.awake = new Set(); this.prints.needsUpdate = this.brush.needsUpdate = true; this.u.uPrints.value = this.prints; this.u.uBrush.value = this.brush; this.u.uTrack.value.set(0, side / SIZE, 1, 0);
  }
  stop() { if (!this.on) return; this.on = false; this.prints.dispose(); this.brush.dispose(); this.prints = this.brush = this.P = this.B = this.S = this.awake = this.live = this.place = null; this.u.uPrints.value = this.u.uBrush.value = this.none; this.u.uTrack.value.set(0, 0, 0, 0); for (const r of this.u.uRing.value) r.set(0, 0, -99, 0); }
  /** once per picture while he walks */
  frame(hero, place, dt, side) {
    if (!this.on || this.place !== place || this.side !== side) this.start(place, side); if (!(dt > 0)) return; this.clock += dt; const T = this.u.uTrack.value; T.x = this.clock;
    hero.gait.legs.forEach((L, i) => this.#foot(L, this.feet[i])); this.#plants(hero, min(dt, 0.05)); T.z = this.clock < this.things ? 2 : 1; T.w = this.clock - this.waved < 3.2 ? 1 : 0;
    while (this.live.length && this.live[0].until < this.clock) this.live.shift();
  }
  // ── feet ──
  #foot(L, F) {
    const p = L.ankle, x = p.x, z = p.z, sole = p.y - 0.09, P = this.place, now = this.clock; if (!Number.isFinite(x + z + sole) || max(abs(x), abs(z)) > HALF - 0.3) return;
    const ground = P.world.ground ? P.height(x, z) : -99, deep = this.#water(x, z, sole, ground);
    if (deep > 0) { // he wades: a ring when the foot goes in, and one more for every 25 cm he drags it along
      const far = hypot(x - (F.rx ?? 1e9), z - (F.rz ?? 1e9)); if (!F.in || far > 0.25) { this.#wave(x, z, deep * (F.in ? 0.6 : 1)); F.rx = x; F.rz = z; } F.in = true; F.wet = now; } else F.in = false;
    // a print is made once per step: when his weight is on it, and it moves along if the foot is turned or slides
    if (!L.touch) { F.down = false; return; } if (L.force < 90) return; const q = L.foot.q, yaw = atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    if (F.down && hypot(x - F.x, z - F.z) < 0.05 && abs(sin((yaw - F.yaw) / 2)) < 0.12) return; F.down = true; F.x = x; F.z = z; F.yaw = yaw;
    if (deep === 1) return; const onGround = sole - ground < 0.07, paint = onGround ? this.#soft(P.paintAt(x, z)) : null, drip = F.wet === undefined ? 1 : (now - F.wet) / DRIPS;
    if (paint) this.stamp(x, z, yaw, paint[0], paint[1], true); else if (drip < 1 && paint !== undefined) { this.stamp(x, z, yaw, 0, WET[1] * (1 - 0.6 * drip), onGround); if (!onGround) this.things = max(this.things, now + WET[1]); }
  }
  // what kind of print this paint takes → [number, seconds], null: hard ground (only wet soles show), undefined: leaves, straw, pebbles (nothing shows)
  #soft(paint) {
    if (!paint) return null; this.kinds ??= new WeakMap(); if (this.kinds.has(paint)) return this.kinds.get(paint); const i = this.place.paints.indexOf(paint), { uP, uQ } = this.u, name = NAMES[Math.round(uP.value[i]?.w ?? 0)], wet = uQ.value[i]?.y ?? 0;
    const k = KIND[name] ? (wet > 0.35 && name === 'soil' ? MUD : wet > 0.35 ? [KIND[name][0], 30] : KIND[name]) : /^(litter|straw|gravel|finegravel)$/.test(name) ? undefined : null; this.kinds.set(paint, k); return k;
  }
  // how much water is round this foot? 1 = it stands in it, 0.6 = a flooded field, 0.35 = a wet street
  #water(x, z, sole, ground) {
    for (const w of this.place.water ? [this.place.water].flat() : []) { if (w.real?.lava) continue; const [a, b, c, d] = w.area ?? [0, 0, 110, 110]; if (abs(x - a) < c / 2 && abs(z - b) < d / 2 && sole < (w.y ?? 0) && ground < (w.y ?? 0)) return 1; }
    if (sole - ground > 0.05) return 0; const p = this.place.paintAt(x, z), i = p ? this.place.paints.indexOf(p) : -1, wet = i < 0 ? 0 : this.u.uQ.value[i]?.y ?? 0; return wet > 0.85 ? 1 : wet > 0.7 ? 0.6 : wet > 0.58 && !this.#soft(p) ? 0.35 : 0;      // (a flooded field is mud with water standing in it: rings and prints)
  }
  #wave(x, z, k) { this.waved = this.clock; this.u.uRing.value[this.ring++ % RINGS].set(x, z, this.clock, k); }
  /** one sole into the picture. x, z: the ankle · kind: number in DENT · life: seconds */
  stamp(x, z, yaw, kind, life, ground = true) {
    const n = this.side, cell = SIZE / n, s = sin(yaw), c = cos(yaw), mx = x + s * (TOE - HEEL) / 2, mz = z + c * (TOE - HEEL) / 2, l = (TOE + HEEL) / 2 + RIM + cell * 0.6, w = WIDE + RIM + cell * 0.6, r = hypot(l, w), turn = ((yaw / (2 * PI)) % 1 + 1) % 1, D = this.P;
    const a = half(kind + min(0.999, turn)), until = this.clock + life, t = half((ground ? 1 : -1) * until), at = (v) => clamp(floor((v + HALF) / cell), 0, n - 1);
    for (let k = at(mz - r); k <= at(mz + r); k++) { let first = -1, last = -1; for (let i = at(mx - r); i <= at(mx + r); i++) {
      const dx = (i + 0.5) * cell - HALF - x, dz = (k + 0.5) * cell - HALF - z, u = dx * s + dz * c, v = dx * c - dz * s; if (abs(u - (TOE - HEEL) / 2) > l || abs(v) > w) continue; const o = (k * n + i) * 4; D[o] = half(u); D[o + 1] = half(v); D[o + 2] = a; D[o + 3] = t; if (first < 0) first = i; last = i; }
      if (first >= 0) this.prints.addUpdateRange((k * n + first) * 4, (last - first + 1) * 4); } this.prints.needsUpdate = true; this.live.push({ x, z, yaw, kind, until }); if (this.live.length > 400) this.live.shift();
  }
  // ── plants ──
  #plants(hero, dt) {
    const S = this.S, B = this.B, cell = SIZE / NB, floorY = hero.groundY, bodies = [[hero.pelvis.p, PUSH, 1.15, 0]]; for (const L of hero.gait.legs) bodies.push([L.ankle, 0.27, 0.45, L.touch ? 1 : 0]); if (hero.pelvis.p.y - floorY < 0.6) bodies.push([hero.chest.p, 0.5, 0.6, 1], [hero.pelvis.p, 0.45, 0.6, 1]);      // (he lies: the grass under him is flat)
    for (const [p, r, high, press] of bodies) { if (!Number.isFinite(p.x + p.y + p.z) || p.y - floorY > high) continue; const at = (v) => floor((v + HALF) / cell - 0.5);
      for (let k = max(0, at(p.z - r)); k <= min(NB - 1, at(p.z + r) + 1); k++) for (let i = max(0, at(p.x - r)); i <= min(NB - 1, at(p.x + r) + 1); i++) {
        const dx = (i + 0.5) * cell - HALF - p.x, dz = (k + 0.5) * cell - HALF - p.z, l = hypot(dx, dz) + 1e-3; if (l > r + cell * 0.5) continue; const o = (k * NB + i) * 5, f = clamp(1.35 * (1 - l / (r + cell * 0.5))), g = 1 - Math.exp(-22 * dt), have = hypot(S[o], S[o + 1]);
        if (f > have * 0.9) { S[o] += (dx / l * f - S[o]) * g; S[o + 1] += (dz / l * f - S[o + 1]) * g; S[o + 2] = S[o + 3] = 0; } if (press && l < 0.2) S[o + 4] = min(1, S[o + 4] + 9 * dt * (1 - l / 0.25)); this.awake.add(k * NB + i); } }
    if (!this.awake.size) return;
    for (const j of this.awake) { // springs: they swing past the middle once or twice, like grass does
      const o = j * 5; for (const a of [0, 1]) { S[o + 2 + a] += (-BACK * S[o + a] - CALM * S[o + 2 + a]) * dt; S[o + a] = clamp(S[o + a] + S[o + 2 + a] * dt, -1, 1); } S[o + 4] = max(0, S[o + 4] - RISE * dt);
      B[j * 4] = 128 + S[o] * 127; B[j * 4 + 1] = 128 + S[o + 1] * 127; B[j * 4 + 2] = S[o + 4] * 255; if (abs(S[o]) + abs(S[o + 1]) < 0.004 && abs(S[o + 2]) + abs(S[o + 3]) < 0.03 && S[o + 4] === 0) { S.fill(0, o, o + 5); B[j * 4] = B[j * 4 + 1] = 128; B[j * 4 + 2] = 0; this.awake.delete(j); }
    } this.brush.needsUpdate = true;
  }
}

/** for the vertex shaders of plants. → which way they are pushed (x, z), how flat they are trodden */
export const BRUSH = /* glsl */`
  uniform sampler2D uBrush; uniform vec4 uTrack;
  vec3 brushed(vec2 p) { if (uTrack.z < 0.5 || max(abs(p.x), abs(p.y)) > 15.0) return vec3(0.0); vec4 b = textureLod(uBrush, p / 30.0 + 0.5, 0.0); return vec3((b.xy * 255.0 - 128.0) / 127.0, b.z); }`;

/** rings where he wades → which way the water leans there, and how high it stands (-1 to 1) */
export const WADE = /* glsl */`
  uniform vec4 uTrack, uRing[${RINGS}];
  vec3 wade(vec2 p) { vec3 n = vec3(0.0); if (uTrack.w < 0.5) return n;
    for (int i = 0; i < ${RINGS}; i++) { vec4 R = uRing[i]; float age = uTrack.x - R.z; if (R.w <= 0.0 || age > 3.2) continue; vec2 d = p - R.xy; float r = length(d) + 1e-4, x = r - 0.1 - 0.5 * age; float k = exp(-x * x * 26.0) * R.w * (1.0 - age / 3.2) / (1.0 + 1.2 * r) * smoothstep(0.02, 0.1, r); n += vec3(d / r * sin(x * 30.0), cos(x * 30.0)) * k; }
    return n; }`;

/** for the ground and, while he walks, for things (only wet soles). DENT: how steep the wall of the print is, how dark, how wide its edge (m), how it shines */
export const PRINTS = /* glsl */`
  uniform highp sampler2D uPrints; const vec4 DENT[7] = vec4[7](vec4(0.0, 0.45, 0.006, 0.7), vec4(0.6, 0.3, 0.009, 0.0), vec4(0.75, 0.24, 0.016, 0.0), vec4(1.05, 0.2, 0.012, 0.0), vec4(0.9, 0.36, 0.006, 0.0), vec4(0.85, 0.36, 0.009, 0.6), vec4(0.0, 0.5, 0.03, 0.0));
  struct Print { float in1, wall, lip, ribs; vec2 out1, along; int kind; };      // inside · its wall · the edge pushed up round it · tread, and which ways they look
  Print printAt(vec2 w, float px, bool ground) {
    Print o; o.in1 = o.wall = o.lip = o.ribs = 0.0; o.out1 = o.along = vec2(0.0); o.kind = 0; if (uTrack.z < 0.5 || max(abs(w.x), abs(w.y)) > 14.99) return o;
    ivec2 c = ivec2(floor((w + 15.0) * uTrack.y)); vec4 t = texelFetch(uPrints, c, 0); float left = abs(t.a) - uTrack.x; if (left <= 0.0 || (t.a > 0.0) != ground) return o;
    o.kind = clamp(int(t.b), 0, 6); float a = fract(t.b) * 6.283185, s = min(1.0, left / (o.kind == 0 ? 16.0 : 25.0)), e = max(DENT[o.kind].z, px); vec2 A = vec2(sin(a), cos(a)), S = vec2(A.y, -A.x), d = w - ((vec2(c) + 0.5) / uTrack.y - 15.0), p = vec2(t.r + dot(d, A), t.g + dot(d, S));
    // the outline of a shoe: round at the heel, narrow in the middle, wide at the ball of the foot
    float r = mix(0.039, 0.05, smoothstep(0.02, 0.12, p.x)) - 0.006 * smoothstep(0.06, 0.0, abs(p.x - 0.04)); vec2 q = vec2(p.x - clamp(p.x, ${(-HEEL + 0.036).toFixed(3)}, ${(TOE - 0.05).toFixed(3)}), p.y); float l = length(q) + 1e-5, away = l - r + (o.kind == 0 ? 0.03 * (1.0 - s) : 0.0); q /= l;
    o.in1 = s * smoothstep(e, -e, away); o.wall = s * exp(-away * away / (e * e * 2.2)); o.lip = DENT[o.kind].x == 0.0 ? 0.0 : s * smoothstep(0.0, e, away) * smoothstep(e * 3.5, e * 1.2, away); o.out1 = A * q.x + S * q.y; o.along = A;
    if (o.kind > 2 && o.kind < 6) o.ribs = o.in1 * sin(p.x * 285.0) * smoothstep(0.009, 0.004, px) * smoothstep(0.0, -0.012, away);
    return o; }`;
