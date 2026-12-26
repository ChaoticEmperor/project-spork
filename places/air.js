// ─────────────────────────────────────────────────────────────────────────────
// air.js — the sky, the light it gives, and the haze. One set of numbers decides all of it, so sun, sky, shadows and distance always fit together.
//
// What a place may say (world.real.air, all optional):
//   sun: [azimuth, height]   degrees, as in light.sun       haze: 0.. how much dust and moisture (1 = clear day, 4 = milky)
//   clouds: 0..1             soft clouds                     grey: 0..1   the sun is behind a closed layer of cloud
//   own: 0..1                how much of the place's four own sky colours (light.sky) is mixed in: 1 for night, caves, other planets
//   sky: ['#…' × 4]          other colours for `own` than light.sky, from the horizon up
//   light: 1                 how bright all of it is after the eye got used to it: 1 a sunny day, 0.5 dusk, 0.1 a lit street at night
//   sunlight: 1, skylight: 1.5 more or less of one of them     sunColour: '#…' instead of the colour the air gives it
//   fog: [start, metres, high]   haze near the ground: where it starts, how far one sees, how high it lies (m)
//   ground: '#…'             colour that the land throws back up
//   below: metres            a sea of cloud that many metres below, for places without ground
//
// The sky is worked out on the processor for 64 × 40 directions (the light that the air and the dust scatter towards the eye, on 16 stretches of each
// ray, Rayleigh and Mie as in Nishita 1993 with the numbers of Hillaire 2020), which takes a few milliseconds, and kept as a tiny picture. Clouds and the sun's disc are added while drawing.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp, lerp } from './kit.js';

const W = 64, H = 40, { exp, sqrt, sin, cos, max, min, PI, acos, asin, hypot } = Math;
const RAY = [5.802e-6, 13.558e-6, 33.1e-6], OZONE = [0.65e-6, 1.881e-6, 0.085e-6], EARTH = 6360e3, TOP = 6440e3;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], half = THREE.DataUtils.toHalfFloat;
// how much light is left after a way through the air: from height h, in a direction whose upward part is up
function thick(h, up, dust, steps = 12) {
  const r = EARTH + h, far = -r * up + sqrt(max(0, r * r * (up * up - 1) + TOP * TOP)), o = [0, 0, 0]; let last = 0;
  for (let i = 0; i < steps; i++) { const next = far * ((i + 1) / steps) ** 2, t = (last + next) / 2, y = max(0, sqrt(r * r + t * t + 2 * r * t * up) - EARTH), a = exp(-y / 8000), b = exp(-y / 1200) * dust, c = max(0, 1 - Math.abs(y - 25000) / 15000); for (let k = 0; k < 3; k++) o[k] += (RAY[k] * a + 4.4e-6 * b + OZONE[k] * c) * (next - last); last = next; }
  return o;
}

/** everything the shaders need to know about the sky. Put this text in front of a fragment shader; the uniforms are in Air.u */
export const SKY = /* glsl */`
  uniform sampler2D uSky; uniform vec3 uSunDir; uniform vec4 uHaze; uniform float uHazeBack;
  // the sky in a direction, without clouds. up may be given apart, to look at the milky part near the horizon
  vec3 skyAt(vec3 d, float up) { vec2 a = normalize(d.xz + 1e-5), b = normalize(uSunDir.xz + 1e-5); return texture2D(uSky, vec2(acos(clamp(dot(a, b), -1.0, 1.0)) / 3.14159265 * ${((W - 1) / W).toFixed(5)} + ${(0.5 / W).toFixed(5)}, sqrt(asin(clamp(up, 0.0, 1.0)) / 1.5707963) * ${((H - 1) / H).toFixed(5)} + ${(0.5 / H).toFixed(5)})).rgb; }
  // haze between the eye and a spot: thicker near the ground, in the colour the sky has over there
  vec3 hazed(vec3 light, vec3 spot, vec3 eye) {
    vec3 w = spot - eye; float far = length(w), y = max(abs(w.y), 0.01) * uHaze.z * (w.y < 0.0 ? -1.0 : 1.0), lay = exp(-max(0.0, eye.y) * uHaze.z) * clamp((1.0 - exp(-y)) / y, 0.0, 40.0);
    float t = 1.0 - exp(-max(0.0, far - uHaze.x - uHazeBack) * (uHaze.y * lay + uHaze.w)); return mix(light, skyAt(w, max(w.y / far, 0.0) * 0.6 + 0.03), clamp(t, 0.0, 1.0));
  }`;

const DOME = /* glsl */`precision highp sampler2DArray;
  varying vec3 vDir; uniform sampler2DArray uNoise; uniform vec4 uCloud; uniform vec3 uSunLight, uZenith, uGround; uniform float uTime, uBake, uDisc, uBelow; ${SKY}
  float puff(vec2 p) { vec3 a = texture(uNoise, vec3(p, 18.0)).rgb * 2.5, b = texture(uNoise, vec3(p * 2.7 + 0.31, 18.0)).rgb * 2.5; return (a.b - 1.0) * 0.8 + (a.r - 1.0) * 0.5 + (b.g - 1.0) * 0.24; }
  void main() {
    vec3 d = normalize(vDir), c = skyAt(d, d.y); float s = max(dot(d, uSunDir), 0.0);
    if (d.y > 0.0 && uCloud.x > 0.0) { // a layer of cloud: thin at its edge, bright towards the sun, grey below
      vec2 p = d.xz / (d.y + 0.3) * uCloud.y * 1.25 + uTime * 0.0006;      // (0.3: the layer bends down towards the horizon, or far clouds are drawn out into streaks)
      float k = puff(p), hide = 1.0 - uCloud.x, t = smoothstep(hide - 0.32, hide + 0.42, k * 0.8 + 0.42);
      if (t > 0.0) { vec2 q = normalize(uSunDir.xz + 1e-5) * 0.018; float deep = clamp(0.5 + 1.1 * (puff(p + q) - k) + 0.42 * t, 0.0, 1.0); vec3 lit = uSunLight * (0.26 + 0.5 * pow(s, 6.0)) + uZenith * 0.55, low = uZenith * 0.75 + uSunLight * 0.05; c = mix(c, mix(lit, low, deep), t * 0.92 * smoothstep(0.015, 0.2, d.y)); s *= 1.0 - t; }
    }
    if (uDisc > 0.0) c += uSunLight * (uBake > 0.5 ? 0.0 : 30.0 * smoothstep(0.99985, 0.99992, s) + 0.25 * pow(s, 900.0));
    if (d.y < 0.0 && uBelow > 0.0 && uBake < 0.5) { // a sea of cloud far below, for places without ground: heaps in the sun, blue hollows between them
      vec2 p = (cameraPosition.xz + d.xz / (0.05 - d.y) * uBelow) * 0.0028 + uTime * 0.0004, q = normalize(uSunDir.xz + 1e-5) * 0.022; float k = puff(p) + 0.35 * puff(p * 3.1 + 0.4), up = k - puff(p + q) - 0.35 * puff(p * 3.1 + 0.4 + q * 2.0), top = smoothstep(-0.55, 0.5, k);
      vec3 heap = mix(uZenith * vec3(0.6, 0.64, 0.7) + 0.05, uSunLight * 0.2 + uZenith * 0.5, clamp(top * 0.75 + 0.55 * up, 0.0, 1.0)); c = mix(c, heap, smoothstep(0.0, 0.32, -d.y)); }
    if (d.y < 0.0) c = mix(c, uGround, smoothstep(0.0, -0.12, d.y) * uBake);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Sky and light in numbers, without the graphics chip: the simple look (plain.js) uses only this part. light: the place's `light`, air: its `real.air`
 *  → { map: 64 × 40 half floats, bright: W × H × 3 plain numbers, sunDir, sunLight, skyE: light of the sky on level ground, zenith, ground, far, haze, clouds, below, exposure } */
export function workOut(light, air = {}) {
  const a = { haze: 1.3, clouds: 0.35, grey: 0, own: 0, light: 1, sunlight: 1, skylight: 1.5, ground: '#6d6552', fog: [8, 140, 14], ...air }, [az, up] = (a.sun ?? light.sun?.slice(2) ?? [306, 51]).map((v) => v * PI / 180), D = new THREE.Vector3(sin(az) * cos(up), sin(up), cos(az) * cos(up));
  const T = thick(0, max(0.02, D.y), a.haze).map((o) => exp(-o)), px = new Float32Array(W * H * 3), hue = new THREE.Color();
  // sunlight that reaches each height, worked out once
  const reach = Array.from({ length: 24 }, (_, i) => thick((i / 23) ** 2 * 60000, max(0.02, D.y), a.haze, 8).map((o) => exp(-o)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const el = (y / (H - 1)) ** 2 * PI / 2, up1 = max(sin(el), 0.004), flat = cos(el), az1 = x / (W - 1) * PI, c = flat * cos(az1) * cos(up) + sin(el) * sin(up), far = -EARTH * up1 + sqrt(EARTH * EARTH * (up1 * up1 - 1) + TOP * TOP);
    const pr = 3 / (16 * PI) * (1 + c * c), g = 0.76, pm = 3 / (8 * PI) * ((1 - g * g) * (1 + c * c)) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5), o = [0, 0, 0], L = [0, 0, 0]; let last = 0;
    for (let i = 0; i < 16; i++) { const next = far * ((i + 1) / 16) ** 2, t = (last + next) / 2, dt = next - last, h = max(0, sqrt(EARTH * EARTH + t * t + 2 * EARTH * t * up1) - EARTH), dr = exp(-h / 8000), dm = exp(-h / 1200) * a.haze, oz = max(0, 1 - Math.abs(h - 25000) / 15000), R = reach[min(23, Math.round(sqrt(h / 60000) * 23))];
      for (let k = 0; k < 3; k++) { const e = RAY[k] * dr + 4.4e-6 * dm + OZONE[k] * oz, sr = RAY[k] * dr, sm = 3.996e-6 * dm, cut = exp(-e * dt); L[k] += exp(-o[k]) * (1 - cut) / max(e, 1e-12) * (sr * pr + sm * pm + 0.055 * (sr + sm)) * R[k]; o[k] += e * dt; }      // 0.055: light that was scattered more than once
      last = next; }
    const j = (y * W + x) * 3; for (let k = 0; k < 3; k++) px[j + k] = L[k];
  }
  // how much falls on level ground: from the sky (all directions), from the sun
  const sum = (P) => { const E = [0, 0, 0]; for (let y = 0; y < H; y++) { const e0 = (max(0, y - 0.5) / (H - 1)) ** 2 * PI / 2, e1 = (min(H - 1, y + 0.5) / (H - 1)) ** 2 * PI / 2, w = (sin(e1) ** 2 - sin(e0) ** 2) / 2 * 2 * PI; for (let x = 0; x < W; x++) { const s = x === 0 || x === W - 1 ? 0.5 : 1; for (let k = 0; k < 3; k++) E[k] += P[(y * W + x) * 3 + k] * w * s / (W - 1); } } return E; };
  const cover = clamp(a.clouds * 0.35 + a.grey * 0.65), sunny = max(0, 1 - a.grey * 1.02) * a.sunlight, sky = sum(px), mean = lum(sky) / PI, sunE = T.slice();
  if (a.sunColour) { hue.set(a.sunColour); const k = lum(sunE) / max(1e-4, lum([hue.r, hue.g, hue.b])); [hue.r, hue.g, hue.b].forEach((v, i) => { sunE[i] = v * k; }); }
  const stops = (a.sky ?? light.sky ?? ['#dfeef2', '#a9cfe0', '#6faed0', '#3f86b8']).map((s) => new THREE.Color(s)), own = lum(stops.reduce((q, c) => [q[0] + c.r / 4, q[1] + c.g / 4, q[2] + c.b / 4], [0, 0, 0]));
  const spread = lum(sunE) * max(0.05, D.y) * 0.45;       // the part of the sun that a closed layer of cloud lets through, spread over the whole sky
  for (let y = 0; y < H; y++) { const el = (y / (H - 1)) ** 2 * PI / 2, t = min(0.999, sin(el) * 200 / 150) * 3, n = Math.floor(t); hue.copy(stops[n]).lerp(stops[min(3, n + 1)], t - n); const g = (1 + 2 * sin(el)) / 3 * (mean + spread / PI) * 1.05;
    for (let x = 0; x < W; x++) { const j = (y * W + x) * 3, grey = [g * 0.95, g, g * 1.07], o = [hue.r, hue.g, hue.b]; for (let k = 0; k < 3; k++) px[j + k] = lerp(lerp(px[j + k], grey[k], a.grey), o[k] / max(own, 0.004) * mean, a.own) * a.skylight; } }
  // the eye gets used to it: level white ground gets the brightness `light`
  const E = sum(px), all = lum(E) + lum(sunE) * D.y * sunny, k = PI * a.light / max(1e-6, all), map = new Uint16Array(W * H * 4); for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) map[i * 4 + c] = half(px[i * 3 + c] *= k); map[i * 4 + 3] = half(1); }
  const sunLight = new THREE.Vector3(...sunE.map((v) => v * k * sunny)), skyE = E.map((v) => v * k), top = (H - 1) * W * 3, down = [0, 1, 2].map((c) => skyE[c] + sunLight.getComponent(c) * D.y); hue.set(a.ground);
  const mid = Math.round(H * 0.3) * W + (W >> 1), F = a.fog; return { map, bright: px, sunDir: D, sunLight, skyE, zenith: [0, 1, 2].map((c) => px[top + c] * 0.4 + skyE[c] / PI * 0.75), ground: [hue.r * down[0] / PI, hue.g * down[1] / PI, hue.b * down[2] / PI], far: new THREE.Color(px[mid * 3], px[mid * 3 + 1], px[mid * 3 + 2]), haze: [F[0], 2 / F[1], 1 / F[2], 0.12 / F[1]], clouds: a.clouds, sunny, below: a.below ?? 0, exposure: (a.exposure ?? 1) * BRIGHT, light: a.light };
}
/** the brightness of all pictures of the new look. Compared in six places (forest, rice, harbour, roofs, islands, beach): the film curve ACES at 1.12 beat AgX, which is milky as it comes and pink on sand when it is made stronger */
export const BRIGHT = 1.12;
/** the same film curve on the processor (ACES as in Three.js), for the simple look, which has no such step of its own → linear colour 0..1 */
export function film(r, g, b, exposure) {
  const k = exposure / 0.6, x = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b].map((v) => { v *= k; return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081); });
  return [1.60475 * x[0] - 0.53108 * x[1] - 0.07367 * x[2], -0.10208 * x[0] + 1.10813 * x[1] - 0.00605 * x[2], -0.00327 * x[0] - 0.07276 * x[1] + 1.07602 * x[2]].map((v) => clamp(v));
}

export class Air {
  /** noise: the stack of pictures from stuff.js */
  constructor(renderer, noise) {
    this.renderer = renderer; this.map = new THREE.DataTexture(new Uint16Array(W * H * 4), W, H, THREE.RGBAFormat, THREE.HalfFloatType); this.map.minFilter = this.map.magFilter = THREE.LinearFilter; this.map.wrapS = this.map.wrapT = THREE.ClampToEdgeWrapping;
    this.sunDir = new THREE.Vector3(0, 1, 0); this.sunLight = new THREE.Vector3();
    this.u = { uSky: { value: this.map }, uSunDir: { value: this.sunDir }, uHaze: { value: new THREE.Vector4(5, 0.01, 0.1, 0) }, uHazeBack: { value: 0 } };
    const own = { ...this.u, uNoise: { value: noise }, uCloud: { value: new THREE.Vector4(0.4, 0.12, 0, 0) }, uSunLight: { value: this.sunLight }, uZenith: { value: new THREE.Vector3() }, uGround: { value: new THREE.Vector3() }, uTime: { value: 0 }, uBake: { value: 0 }, uDisc: { value: 1 }, uBelow: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: own, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: DOME });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = 3;      // last: then only the dots that nothing else covers are worked out
    this.stage = new THREE.Scene(); this.stage.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), this.mat)); this.pmrem = new THREE.PMREMGenerator(renderer);
  }
  /** work out sky and light for a place. light: the place's `light`, air: its `real.air` */
  make(light, air) {
    const o = workOut(light, air), U = this.mat.uniforms; this.map.image.data.set(o.map); this.map.needsUpdate = true; this.sunDir.copy(o.sunDir); this.sunLight.copy(o.sunLight); this.sunE = this.sunLight.clone(); this.skyE = o.skyE; this.far = o.far; this.exposure = o.exposure;
    U.uZenith.value.set(...o.zenith); U.uGround.value.set(...o.ground); U.uCloud.value.set(o.clouds, 0.11, 0, 0); U.uDisc.value = o.sunny > 0.02 ? 1 : 0; U.uBelow.value = o.below; this.u.uHaze.value.set(...o.haze);
    this.light?.dispose(); U.uBake.value = 1; const tone = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping; this.light = this.pmrem.fromScene(this.stage, 0, 1, 50); this.renderer.toneMapping = tone; U.uBake.value = 0; this.env = this.light.texture;
    return this;
  }
  free() { this.light?.dispose(); this.light = null; }
}
