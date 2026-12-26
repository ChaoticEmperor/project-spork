// ─────────────────────────────────────────────────────────────────────────────
// plain.js — the simple look, for weak phones: plain colours and flat faces, but cared for like a small model on a table. scene.js draws it, this file adds what makes it stand on the ground:
//   sky and light     the same sky as the new look (air.js), worked out once on the processor and kept as a picture of 64 × 40 dots. Sun, light of the sky and light from the ground follow from it
//   haze              thicker near the ground, in the colour the sky has over there. All of it is worked out per corner, a dot only mixes
//   dark corners      painted into the colours of the corners: per kind, from which side its own parts stand in the way (`wash`), and on the ground, from what stands around (`corners`)
//   soft dark spots   under things on floors, decks and islands, and under his feet: one draw call each, two triangles per spot
//   grain             one read of a small picture (128 × 128, 85 KB), only within 14 m of the eye. Further away there are soft blots in the colours of the corners, which cost nothing
// Cost against the old simple look: 1 read per dot more near the eye, 1 to 3 draw calls more, no pass, no shadow picture more.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { HALF, clamp, lerp, hash, hypot, step, noise } from './kit.js';
import { SKY, workOut, film } from './air.js';
import { LAND } from './shade.js';
import { howBright } from './hours.js';

const { max, min, abs, sqrt, floor, ceil, sin, cos, PI, exp } = Math, W = 64, H = 40, NOTHING = new Set(['light']);
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, c = new THREE.Color(), v = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), half = THREE.DataUtils.toHalfFloat;
const PAPER = '#f6ecd9';                                      // the drawing board of "Watch it grow", before there is light

/** GLSL for the materials in scene.js */
export const VERTEX = /* glsl */`uniform vec3 uPaper, uToSun, uAcross, uAway, uSunDir; uniform vec4 uHaze; uniform float uDay, uHazeBack; varying vec4 vHaze; varying vec2 vGrain;
  vec4 hazeAt(vec3 w) { // → colour of the haze at a spot and how much of it lies before that spot (three colours of the horizon, towards the sun, beside it and away from it, instead of a read of the sky)
    w -= cameraPosition; float far = max(0.0, length(w) - uHaze.x - uHazeBack), y = w.y * uHaze.z, k = dot(w.xz, uSunDir.xz) * inversesqrt(dot(w.xz, w.xz) * dot(uSunDir.xz, uSunDir.xz) + 1e-6); y += y < 0.0 ? -1e-3 : 1e-3;
    return vec4(mix(uPaper, mix(uAcross, k > 0.0 ? uToSun : uAway, k * k), uDay), 1.0 - exp(-far * uDay * (uHaze.y * exp(-max(0.0, cameraPosition.y) * uHaze.z) * min((1.0 - exp(-y)) / y, 40.0) + uHaze.w))); }`;
export const FRAGMENT = /* glsl */`uniform sampler2D uGrain; varying vec4 vHaze; varying vec2 vGrain;`;
export const GRAIN = /* glsl */`if (vFar < 14.0) diffuseColor.rgb *= 1.0 + min(2.0 - vFar * 0.142, 1.0) * 0.28 * (texture2D(uGrain, vGrain).r - 0.5);`;      // (it has faded out where the `if` ends. A plain read: to work out here which size of the picture is right took longer than the read itself)
// (first line: a wall in the low sun gets more light than the screen can show. Cut off colour by colour a cream wall turned lemon yellow, so all three are lowered together)
export const HAZE = /* glsl */`outgoingLight /= max(1.0, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
outgoingLight = mix(outgoingLight, vHaze.rgb, vHaze.a);\n#include <opaque_fragment>`;

export class Plain {
  constructor(scene) {
    this.host = scene; const D = new Uint8Array(W * H * 4).fill(255), sky = this.sky = new THREE.DataTexture(D, W, H, THREE.RGBAFormat); sky.colorSpace = THREE.SRGBColorSpace; sky.minFilter = sky.magFilter = THREE.LinearFilter; sky.needsUpdate = true;
    this.u = { uSky: { value: sky }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uHaze: { value: new THREE.Vector4(20, 0.01, 0.1, 0) }, uHazeBack: { value: 0 }, uGrain: { value: grain() }, uPaper: { value: new THREE.Color(PAPER) }, uDay: { value: 1 }, uToSun: { value: new THREE.Color() }, uAcross: { value: new THREE.Color() }, uAway: { value: new THREE.Color() }, uAbove: { value: new THREE.Color() }, uLand: { value: null }, uFar: { value: null }, uCell: { value: 0.5 }, uCorner: { value: 61 } };
    this.own = { ...this.u, uDisc: { value: new THREE.Color(0, 0, 0) }, uBelow: { value: new THREE.Color() }, uSea: { value: 0 } };
    this.dome = new THREE.Mesh(bowl(), new THREE.ShaderMaterial({ uniforms: this.own, side: THREE.DoubleSide, depthWrite: false, vertexShader: `varying vec3 vDir, vSky; uniform vec3 uBelow, uPaper; uniform float uSea, uDay; ${SKY} void main() { vDir = position; vec3 d = normalize(position); vSky = mix(uPaper, mix(skyAt(d, d.y), uBelow, uSea * smoothstep(0.0, 0.35, -d.y)), uDay); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vDir, vSky; uniform vec3 uDisc, uSunDir; uniform float uDay; void main() { vec3 c = vSky + uDay * uDisc * smoothstep(0.9988, 0.9995, dot(normalize(vDir), uSunDir)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n gl_FragColor.rgb += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 200.0; }` }));      // (the last line: a trace of noise, or a phone shows the sky in steps)
    this.dome.frustumCulled = false; this.dome.renderOrder = 3; this.dome.visible = false; scene.scene.add(this.dome);
    // sheets of haze (glow: 2 and clear, the city under roofs.js): only the colour of the air over there, thinning out towards the edge of the sheet, so that no edge shows
    this.mist = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `${VERTEX} varying vec2 vP; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vHaze = hazeAt(w.xyz); vGrain = vec2(0.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec4 vHaze; varying vec2 vP; void main() { vec2 q = vP * vP; gl_FragColor = vec4(vHaze.rgb, 0.5 * smoothstep(5000.0, 1200.0, q.x + q.y));\n#include <colorspace_fragment>\n}` });
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2); this.spotMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6, vertexShader: 'varying vec2 vP; varying float vA; void main() { vP = position.xz; vA = instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vP; varying float vA; void main() { vec2 p = vP * vP; float r = sqrt(dot(p, p)); gl_FragColor = vec4(0.03, 0.025, 0.04, vA * smoothstep(1.0, 0.25, r)); }' });
    this.feet = new THREE.InstancedMesh(flat, this.spotMat, 3); this.feet.setColorAt(0, c.set('#fff')); this.feet.frustumCulled = false; this.feet.visible = false; this.feet.renderOrder = 1; scene.scene.add(this.feet); this.flat = flat;
  }
  stop() { this.dome.visible = this.feet.visible = false; this.lit = false; this.spots?.dispose(); this.spots?.removeFromParent(); this.spots = null; this.u.uLand.value?.dispose(); this.u.uFar.value?.dispose(); this.u.uLand.value = this.u.uFar.value = null; }

  // ── light ──
  /** k: 0 = drawing board … 1 = the place's own light. L: the place's `light` with the hour in it, air: the same for `real.air` */
  light(k, place, { light, air }) {
    const S = this.host; if (!this.lit) {
      this.lit = true; const o = workOut(light, air), D = this.sky.image.data; for (let i = 0; i < W * H; i++) { const [r, g, b] = film(o.bright[i * 3], o.bright[i * 3 + 1], o.bright[i * 3 + 2], o.exposure); c.setRGB(r, g, b).convertLinearToSRGB(); D[i * 4] = c.r * 255; D[i * 4 + 1] = c.g * 255; D[i * 4 + 2] = c.b * 255; } this.sky.needsUpdate = true; { const j = (floor(H * 0.55) * W + (W >> 1)) * 3; this.u.uAbove.value.setRGB(...film(o.bright[j], o.bright[j + 1], o.bright[j + 2], o.exposure)); } [['uToSun', 0.12], ['uAcross', 0.5], ['uAway', 0.88]].forEach(([k, a]) => { const j = (floor(H * 0.17) * W + floor(a * W)) * 3; this.u[k].value.setRGB(...film(o.bright[j], o.bright[j + 1], o.bright[j + 2], o.exposure)); });
      this.u.uSunDir.value.copy(o.sunDir); this.u.uHaze.value.set(o.haze[0] * 1.3, o.haze[1] * 0.6, o.haze[2], o.haze[3]); const j = ((floor(H * 0.6) * W) + (W >> 1)) * 3; this.own.uBelow.value.setRGB(...film(o.bright[j], o.bright[j + 1], o.bright[j + 2], o.exposure)); this.own.uSea.value = o.below ? 1 : 0;
      // the place keeps the brightness its plain colours were chosen for. How it is shared between sun and sky, and which colour each of them has, comes from the sky
      const hemi = light.hemi ?? ['#e9f3f4', '#e79a78', 2.3], sun = light.sun ?? ['#fff0d2', 2.3, 306, 51]; c.set(hemi[0]); let all = hemi[2] * lum(c.r, c.g, c.b); c.set(sun[0]); all += sun[1] * lum(c.r, c.g, c.b) * sin(sun[3] * PI / 180); all = min(3.2, all * 1.1) * howBright(air, place.world.real?.air);
      const up = o.sunDir.y, E = o.skyE, e = lum(...E), sl = o.sunLight, d = lum(sl.x, sl.y, sl.z), share = min(0.62, d * up / max(1e-5, d * up + e)), night = !!light.stars && air.own, soft = night ? 0.2 : 0.62; this.now = { dir: o.sunDir, sky: E.map((x) => lerp(x / e, 1, soft)), hemi: all * (1 - share), sun: d > 1e-5 ? [sl.x / d, sl.y / d, sl.z / d].map((x, i) => lerp(x, night ? 1 : [1.06, 1, 0.88][i], 0.35)) : [1, 1, 1], power: all * share / max(0.28, up), ground: null, far: film(o.far.r, o.far.g, o.far.b, o.exposure) };
      if (air.own && !light.stars) [[hemi[0], (n) => n.sky], [sun[0], (n) => n.sun]].forEach(([colour, of]) => { c.set(colour); const g = lum(c.r, c.g, c.b), a = of(this.now); [c.r, c.g, c.b].forEach((x, i) => { a[i] = lerp(a[i], x / g, 0.7 * air.own); }); });      // rooms, caves, other planets: no sky decides there, the place itself says which colour its light has
      c.set(air.ground ?? '#6d6552'); if (air.own && !light.stars) c.lerp(new THREE.Color(hemi[1]), 0.6); const g = lum(c.r, c.g, c.b); this.now.ground = [c.r, c.g, c.b].map((x) => lerp(x / g, 1, 0.4) * 0.5); this.own.uDisc.value.setRGB(...this.now.sun).multiplyScalar(d > 0.03 && (air.own ?? 0) < 1 || light.stars ? 0.7 : 0);
    }
    const N = this.now, H1 = S.hemi, P = S.sun; H1.color.set('#fff'); H1.color.lerp(c.setRGB(...N.sky), k); H1.groundColor.set('#d8cbb8').lerp(c.setRGB(...N.ground), k); H1.intensity = lerp(2.6, N.hemi, k); P.color.set('#fff').lerp(c.setRGB(...N.sun), k); P.intensity = lerp(1, N.power, k); S.sunDir.copy(N.dir); this.u.uDay.value = k; S.scene.fog.near = 40; S.scene.fog.far = 700; S.scene.fog.color.set(PAPER).lerp(c.setRGB(...N.far), k);
    this.dome.visible = true; S.sky.visible = false;
  }

  // ── dark corners ──
  /** paints the shade of a kind into the colours of its corners: how much of what lies in front of each corner is filled by its own parts, or by the ground it stands on */
  wash(shape, K) {
    const g = shape.geometry, P = g.attributes.position.array, C = g.attributes.color.array, F = g.attributes.fx.array, n = P.length / 3; if (!n) return; g.computeBoundingBox(); const B = g.boundingBox, size = [B.max.x - B.min.x, B.max.y - B.min.y, B.max.z - B.min.z];
    if (K.unit) { for (let i = 0; i < n; i++) if (P[i * 3 + 1] < 0.01 && !(F[i * 4] > 0.3)) for (let k = 0; k < 3; k++) C[i * 3 + k] *= 0.74; shape.foot = null; return; }
    const d = max(...size) / 18 + 1e-4, N = size.map((x) => ceil(x / d) + 1), full = new Uint8Array(N[0] * N[1] * N[2]), at = (x, y, z) => { const a = floor((x - B.min.x) / d), b = floor((y - B.min.y) / d), e = floor((z - B.min.z) / d); return a < 0 || b < 0 || e < 0 || a >= N[0] || b >= N[1] || e >= N[2] ? -1 : (e * N[1] + b) * N[0] + a; };
    for (let t = 0; t < P.length; t += 9) { if (F[t / 9 * 12] > 0.3) continue; const e = [0, 1, 2].map((k) => [P[t + 3 + k] - P[t + k], P[t + 6 + k] - P[t + k]]), long = max(hypot(e[0][0], e[1][0], e[2][0]), hypot(e[0][1], e[1][1], e[2][1])), S = clamp(ceil(long / d * 1.2), 1, 26); for (let a = 0; a <= S; a++) for (let b = 0; a + b <= S; b++) { const i = at(...[0, 1, 2].map((k) => P[t + k] + e[k][0] * a / S + e[k][1] * b / S)); if (i >= 0) full[i] = 1; } }
    const stands = B.min.y > -0.06 * max(0.5, size[1]), dirs = []; for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + 0.5) / 26, r = sqrt(1 - y * y); dirs.push([r * cos(i * 2.4), y, r * sin(i * 2.4)]); }
    for (let t = 0; t < P.length; t += 9) {
      const ux = P[t + 3] - P[t], uy = P[t + 4] - P[t + 1], uz = P[t + 5] - P[t + 2], wx = P[t + 6] - P[t], wy = P[t + 7] - P[t + 1], wz = P[t + 8] - P[t + 2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const mid = [0, 1, 2].map((k) => (P[t + k] + P[t + 3 + k] + P[t + 6 + k]) / 3);
      for (let i = t; i < t + 9; i += 3) {
        if (F[i / 3 * 4] > 0.3) continue; const x = lerp(P[i], mid[0], 0.1) + nx * d * 1.1, y = lerp(P[i + 1], mid[1], 0.1) + ny * d * 1.1, z = lerp(P[i + 2], mid[2], 0.1) + nz * d * 1.1; let lost = 0, all = 0;
        for (const D of dirs) { const w = D[0] * nx + D[1] * ny + D[2] * nz; if (w < 0.34) continue; all += w; for (let r = 0; r < 3; r++) { const f = d * (1.5 + r * 1.4), Yy = y + D[1] * f, j = at(x + D[0] * f, Yy, z + D[2] * f); if (stands && Yy < B.min.y || j >= 0 && full[j]) { lost += w * (1 - r * 0.25); break; } } }
        const a = 1 - 0.6 * lost / max(all, 0.01); C[i] *= a; C[i + 1] *= a ** 1.04; C[i + 2] *= a ** 0.94;
      }
    }
    // where it touches the ground: seen from above, the parts of it below 1 m, with their height
    const foot = [], low = max(1, min(N[1], ceil((1 + max(0, -B.min.y)) / d))); let r = [1e9, -1e9, 1e9, -1e9]; for (let a = 0; a < N[0]; a++) for (let e = 0; e < N[2]; e++) { let top = -1, first = -1; for (let b = 0; b < N[1]; b++) if (full[(e * N[1] + b) * N[0] + a]) { if (first < 0) first = b; if (b < low || top === b - 1) top = b; } if (first < 0 || first >= low) continue; const X = B.min.x + (a + 0.5) * d, Z = B.min.z + (e + 0.5) * d; foot.push([X, Z, B.min.y + (top + 1) * d]); if (first * d < 0.25) r = [min(r[0], X), max(r[1], X), min(r[2], Z), max(r[3], Z)]; }
    shape.foot = foot; shape.rest = r[1] >= r[0] && size[1] > 0.15 ? { x: (r[0] + r[1]) / 2, z: (r[2] + r[3]) / 2, a: (r[1] - r[0]) / 2 + d * 0.5, b: (r[3] - r[2]) / 2 + d * 0.5 } : null;
  }
  /** how much light each corner of the ground still gets between the things that stand on it → a list as long as place.H */
  corners(place) {
    const { M, H, cell, things, kinds } = place, n = 136, w = 34, G = new Float32Array(n * n).fill(-99), out = new Float32Array(M * M).fill(1), put = (x, z, y) => { const i = floor((x / w + 0.5) * n), k = floor((z / w + 0.5) * n); if (i >= 0 && k >= 0 && i < n && k < n && G[k * n + i] < y) G[k * n + i] = y; };
    for (const o of things) { const K = kinds[o.kind]; if (K.clear || NOTHING.has(K.stage) || K.sign || K.move || abs(o.x) > 18 || abs(o.z) > 18 || o.size === 0) continue; const C = cos(o.turn), S = sin(o.turn);
      if (K.unit) { const [a, h, b] = o.s, t = o.top + h * o.size; if (h < 0.08 || o.top > place.height(o.x, o.z) + 0.6) continue; const A = max(1, ceil(a / 0.24)), E = max(1, ceil(b / 0.24)); for (let i = 0; i <= A; i++) for (let k = 0; k <= E; k++) { const x = (i / A - 0.5) * a * o.size, z = (k / E - 0.5) * b * o.size; put(o.x + x * C + z * S, o.z - x * S + z * C, t); } continue; }
      const f = this.host.shape(o.kind)[o.v].foot; if (!f || o.top > place.height(o.x, o.z) + 0.6) continue; const k = o.size, [sx, sy, sz] = o.s ?? [1, 1, 1], soft = K.stage === 'small' ? 0.35 : 1; for (const [x, z, y] of f) put(o.x + (x * sx * C + z * sz * S) * k, o.z + (-x * sx * S + z * sz * C) * k, o.top + y * sy * k * soft); }
    for (let I = 0; I < n; I++) for (let J = 0; J < n; J++) { const x = (I + 0.5) / n * w - w / 2, z = (J + 0.5) / n * w - w / 2; if (abs(x) < HALF && abs(z) < HALF) { const g = H[floor((x + HALF) / cell + 0.5) * M + floor((z + HALF) / cell + 0.5)]; if (g > G[J * n + I]) G[J * n + I] = g; } }
    const rays = []; for (let a = 0; a < 8; a++) for (const r of [0.2, 0.45, 0.85, 1.5]) rays.push(cos(a * PI / 4 + 0.2) * r / w * n, sin(a * PI / 4 + 0.2) * r / w * n, r * r);
    for (let i = 0; i < M; i++) for (let k = 0; k < M; k++) { const x = ((i * cell - HALF) / w + 0.5) * n, z = ((k * cell - HALF) / w + 0.5) * n, y = H[i * M + k]; let lost = 0; for (let a = 0; a < 96;) { let most = 0; for (let j = 0; j < 4; j++, a += 3) { const up = G[((z + rays[a + 1]) | 0) * n + ((x + rays[a]) | 0)] - y; if (up > 0.03) { const f = up * up / (up * up + rays[a + 2]); if (f > most) most = f; } } lost += most; } if (lost > 0) out[i * M + k] = 1 - 0.8 * (lost / 8) ** 0.75; }      // (34 m are wider than the ground by 2 m on each side, so no step leaves the picture)
    const blot = noise(place.recipe.seed, 'blots'); for (let i = 0; i < M; i++) for (let k = 0; k < M; k++) { const x = i * cell - HALF, z = k * cell - HALF; out[i * M + k] *= 1 + 0.07 * step(HALF, HALF - 3, max(abs(x), abs(z))) * (blot(x * 0.75, z * 0.75) + blot(x * 0.27 + 9, z * 0.27)); }
    return out;
  }
  /** soft dark spots under things on floors, decks and islands, where the ground's own corners cannot show it. One draw call */
  under(place) {
    this.spots?.dispose(); this.spots?.removeFromParent(); this.spots = null; const L = [], { kinds, things } = place, ground = !!place.world.ground; for (const o of things) {
      const K = kinds[o.kind]; if (L.length >= 260) break; if (K.clear || NOTHING.has(K.stage) || K.sign || K.move || K.loose || K.stage === 'small' || o.lean || abs(o.x) > 17 || abs(o.z) > 17) continue; const on = ground ? o.top - place.height(o.x, o.z) : 9; if (on < 0.03) continue; let a, b, x = 0, z = 0;
      if (K.unit) { if (o.s[1] < 0.2 || max(o.s[0], o.s[2]) > 6) continue; a = o.s[0] / 2; b = o.s[2] / 2; } else { const r = this.host.shape(o.kind)[o.v].rest; if (!r || max(r.a, r.b) * o.size < 0.09 || max(r.a, r.b) * o.size > 1) continue; ({ a, b, x, z } = r); if (o.s) { a *= o.s[0]; b *= o.s[2]; x *= o.s[0]; z *= o.s[2]; } }
      const C = cos(o.turn), S = sin(o.turn), X = o.x + (x * C + z * S) * o.size, Z = o.z + (z * C - x * S) * o.size, y = place.floor(X, Z, o.top + 0.05, o.id); if (y === null || abs(y - o.top) > 0.07) continue; L.push([X, y + 0.012, Z, o.turn, a * o.size * 1.2 + 0.16, b * o.size * 1.2 + 0.16]); }
    if (!L.length) return; const M = this.spots = new THREE.InstancedMesh(this.flat, this.spotMat, L.length); L.forEach(([x, y, z, t, a, b], i) => { M.setMatrixAt(i, m.compose(v.set(x, y, z), q.setFromAxisAngle(Y, t), s.set(a, 1, b))); M.setColorAt(i, c.setRGB(0.5, 0, 0)); }); M.frustumCulled = false; M.renderOrder = 1; M.userData.stage = 'small'; this.host.root.add(M);
  }
  /** the spots under his two soles and one wide one under his hips */
  tread(person, floor) {
    const F = this.feet; F.visible = !!person; if (!person) return; let i = 0; for (const [part, g] of person.limbs) if (/^foot|^pelvis/.test(part.name)) { const p = g.position, hips = part.name === 'pelvis', y = hips ? floor : min(floor, p.y - 0.06), up = hips ? p.y - floor - 0.9 : p.y - 0.09 - floor; g.getWorldDirection(v); F.setMatrixAt(hips ? 2 : i++, m.compose(s.set(p.x, y + 0.014, p.z), q.setFromAxisAngle(Y, hips ? 0 : Math.atan2(v.x, v.z)), v.set(hips ? 0.42 : 0.1, 1, hips ? 0.42 : 0.19))); F.setColorAt(hips ? 2 : i - 1, c.setRGB(hips ? 0.3 * clamp(1 - up * 1.2) : 0.62 * clamp(1 - max(0, up) * 5), 0, 0)); }
    F.instanceMatrix.needsUpdate = F.instanceColor.needsUpdate = true;
  }

  // ── water: deeper is darker and hides more, it mirrors the sky the flatter one looks, and it ends softly where it meets the land ──
  land(place) { // the heights as a small picture, only for places with water
    const { M, H, cell } = place, u = this.u; if (u.uLand.value?.image.width !== M) { u.uLand.value?.dispose(); u.uLand.value = tiny(M); u.uCorner.value = M; u.uCell.value = cell; } const D = u.uLand.value.image.data; for (let i = 0; i < M; i++) for (let k = 0; k < M; k++) D[(k * M + i) * 4 + 1] = half(H[i * M + k]); u.uLand.value.needsUpdate = true;
    if (!u.uFar.value) { const n = 96, T = u.uFar.value = tiny(n), E = T.image.data; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const x = i / (n - 1) * 150 - 75, z = k / (n - 1) * 150 - 75; E[(k * n + i) * 4 + 1] = half(place.world.ground && max(abs(x), abs(z)) > HALF - 2 ? place.outside(x, z) : -9); } T.needsUpdate = true; }
  }
  /** the open sea: its sheet is pulled out to where nobody can see its end, or that end shows as a second horizon. Only on the sides that are far away */
  widen(g, [x, z, a, b]) { if (a < 150) return; const P = g.attributes.position; for (let i = 0; i < P.count; i++) for (const [k, mid, size] of [[0, x, a], [2, z, b]]) { const at = P.array[i * 3 + k], out = mid + at; if (abs(abs(at) - size / 2) < 0.01 && abs(out) > 60) P.array[i * 3 + k] = Math.sign(out) * 240 - mid; } }
  /** smooth slopes for the ground: with flat faces a low sun draws stripes on it, for the triangles outside the 30 m are long and thin and each of them looks a little another way. box: which corners are new, edge: also the land outside */
  slopes(place, g, [i0, k0, i1, k1], edge) {
    const { M, n, H, cell } = place, A = g.attributes.position.array, N = g.attributes.normal, B = N.array, out = (x, z) => place.outside(x, z), set = (j, x, y, z) => { const l = 127 / hypot(x, y, z); B[j * 4] = x * l; B[j * 4 + 1] = y * l; B[j * 4 + 2] = z * l; };
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const j = i * M + k, x = i * cell - HALF, z = k * cell - HALF; set(j, (i > 0 ? H[j - M] : out(x - cell, z)) - (i < n ? H[j + M] : out(x + cell, z)), 2 * cell, (k > 0 ? H[j - 1] : out(x, z - cell)) - (k < n ? H[j + 1] : out(x, z + cell))); }
    if (edge) for (let j = M * M; j < A.length / 3; j++) { const x = A[j * 3], z = A[j * 3 + 2], e = 0.6; set(j, out(x - e, z) - out(x + e, z), 2 * e, out(x, z - e) - out(x, z + e)); }
    N.needsUpdate = true;
  }
  water(mat, look, w) {
    const open = (w.area?.[2] ?? 110) >= 150, foam = look.foam ?? 0, deep = new THREE.Color(w.colour ?? '#6fbcc4').multiplyScalar(0.55), dark = Math.max(0.5, (look.dark ?? 0.8) * 0.8), murk = max(foam ? 3.4 : 1.6, (look.murk ?? 1) * 1.4); if (foam) deep.setRGB(deep.r * 0.3, deep.g * 1.7, deep.b * 1.85);      // (the sea: clear turquoise near the shore, a deeper blue-green further out)
     return (sh) => {
      Object.assign(sh.uniforms, this.u, { uDeep: { value: deep } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX} varying vec3 vW; varying float vFar;`).replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFar = -mvPosition.z; vHaze = hazeAt(vW); vGrain = vW.xz * 0.4;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT} uniform float uTime; uniform vec3 uDeep, uAbove; varying vec3 vW; varying float vFar; ${LAND}`)
        .replace('#include <color_fragment>', `vec3 toEye = normalize(cameraPosition - vW); float glance = 1.0 - clamp(toEye.y, 0.0, 1.0), mirror = glance * glance; mirror = 0.03 + ${foam ? 0.3 : 0.5} * mirror * mirror * glance;
          ${open ? 'if (vFar > 70.0) { diffuseColor.rgb = uDeep; diffuseColor.a = min(1.0, opacity * 1.4); } else' : ''} { // (the open sea far out needs neither depth nor foam)
            float depth = max(0.0, vW.y - highAt(vW.xz)), way = depth / max(0.25, toEye.y * 0.66 + 0.34), gr = texture2D(uGrain, vGrain + uTime * 0.012).r; diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, 1.0 - exp(-way * ${dark.toFixed(2)})) * (0.93 + 0.14 * gr);
            diffuseColor.a *= clamp(max(1.0 - exp(-way * ${murk.toFixed(2)}), mirror), 0.0, 1.0); ${foam ? `float line = ${foam.toFixed(2)} * smoothstep(0.075, 0.03, depth + 0.05 * (gr - 0.5) + 0.018 * sin(uTime * 0.8)) * 0.9; diffuseColor.a = max(diffuseColor.a, line); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), line);` : ''} diffuseColor.a *= smoothstep(0.0, 0.03, depth);
            ${open ? 'diffuseColor.a = max(diffuseColor.a, smoothstep(30.0, 70.0, vFar) * min(1.0, opacity * 1.4));' : ''} }`)
        .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, uAbove, mirror);\n${HAZE}`);
    };
  }
}
const tiny = (n) => { const t = new THREE.DataTexture(new Uint16Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
// the grain of paint: soft blots, finer ones, and single specks. 128 dots that fit together at their edges
function grain() {
  const n = 128, D = new Uint8Array(n * n * 4), soft = (x, y, k, id) => { const X = x / n * k, Y = y / n * k, i = floor(X), j = floor(Y), f = X - i, g = Y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), h = (p, q) => hash((p + k) % k, (q + k) % k, id, 77); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const t = 0.34 * soft(x, y, 5, 1) + 0.26 * soft(x, y, 13, 2) + 0.24 * soft(x, y, 48, 3) + 0.16 * hash(x, y, 4, 77), o = (y * n + x) * 4; D[o] = D[o + 1] = D[o + 2] = clamp(0.5 + (t - 0.5) * 1.5) * 255; D[o + 3] = 255; }
  const t = new THREE.DataTexture(D, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapNearestFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// the bowl of the sky: its colours are worked out only at its corners, so there are more of them near the horizon, where they change fastest
function bowl() { const rows = [-90, -45, -20, -9, -3, 0, 0.7, 2, 4.5, 8, 13, 20, 29, 41, 56, 73, 90], n = 28, P = [], I = []; rows.forEach((e, i) => { for (let k = 0; k <= n; k++) { const a = k / n * 2 * PI, y = e * PI / 180; P.push(200 * cos(y) * sin(a), 200 * sin(y), 200 * cos(y) * cos(a)); if (i && k < n) { const b = i * (n + 1) + k, d = b - n - 1; I.push(d, d + 1, b, b, d + 1, b + 1); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }
