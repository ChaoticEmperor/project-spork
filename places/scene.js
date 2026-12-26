// ─────────────────────────────────────────────────────────────────────────────
// scene.js — draws one Place and keeps the picture up to date. It only READS the place.
//
//   show(place)   build the picture             close()   give every bit of memory back
//   update(change)  redo only what changed      grow(t)   show it being built, stage by stage
//
// One ground mesh, and one InstancedMesh per kind and variant: a hundred pines are one draw call (two with their shadow).
// It borrows the renderer, the sky and the sun of the game's View (src/view.js), which also draws the walker.
//
// There are two ways of drawing. The simple one is in this file: plain colours, flat faces; its sky, haze and dark corners come from plain.js. The new one is in real.js, and this file only hands it the lists.
// A place gets the new look when its file has a `real: { … }` block and the level is "phone" or "high" (README, "The new look").
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SIZE, HALF, clamp, ease, lerp, hash, hypot, step } from './kit.js';
import { makeKind } from './model.js';
import { Real, LEVELS } from './real.js';
import { makeReal } from './shape.js';
import { wind, gust, GUST } from './wind.js';
import { Plain, VERTEX, FRAGMENT, GRAIN, HAZE } from './plain.js';
import { atHour } from './hours.js';

export const STAGES = [['ground', 'The ground', 1.1], ['paths', 'Water and paths', 1.3], ['big', 'Big things', 2.2], ['small', 'Small things', 1.9], ['light', 'Light', 1.6]];
export const GROWTH = STAGES.reduce((a, s) => a + s[2], 0);
const RINGS = [1, 2.5, 5, 9, 15, 26, 50, 150];               // the land goes on outside the 30 m, coarser and coarser (m beyond the edge)
const v = new THREE.Vector3(), s3 = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), c = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
const move = { x: 0, y: 0, z: 0, turn: 0, tip: 0, roll: 0, size: 1 };

export class Scene {
  constructor(view) {
    this.view = view; const S = this.scene = view.scene;
    this.hemi = S.children.find((o) => o.isHemisphereLight); this.sun = view.sun; this.sky = view.sky;
    view.movers = [];                                         // (the game fills this with the yard's own moving things)
    this.root = new THREE.Group(); S.add(this.root);
    this.u = { uTime: { value: 0 }, uGlow: { value: 1 }, uLit: { value: new THREE.Vector2(1, 1) }, uFocus: { value: new THREE.Vector3() }, uLook: { value: new THREE.Vector2(0, 1) }, uKnee: { value: 0.9 }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uWind: { value: new THREE.Vector4(1, 0, 0, 5) }, uPush: { value: new THREE.Vector4(0, 0, 0, 0) } };
    this.plain = new Plain(this); Object.assign(this.u, this.plain.u); this.hour = '';
    // the shared materials. Lambert is the cheap one: a phone has to fill its whole screen with it
    this.solid = this.#paint({}); this.cutaway = this.#paint({ side: THREE.DoubleSide, shadowSide: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -4 }, 'CUT');      // (offset: where a wall and the side of a floor share one plane, the wall is always seen)
    this.dirt = this.#paint({ flatShading: false }, 'LAND');
    this.sunDir = new THREE.Vector3(0, 1, 0); const R = view.renderer; R.shadowMap.autoUpdate = false; this.walking = false; this.wide(true);
    // everything passes through here just before it is drawn, also the pictures view.frame() makes while he walks
    const draw = this.draw = R.plain = R.render.bind(R); R.render = (scene, camera) => { if (scene !== this.scene) return draw(scene, camera); this.before(camera); if (this.real) this.real.render(scene, camera); else draw(scene, camera); };
    this.level = 'simple';
  }
  /** how much the picture may cost: 'high' | 'phone' | 'simple'. The place stays as it is, only its picture is built again */
  setLevel(level) {
    if (level === this.level) return; this.level = level; const P = this.place; if (!P) return; const hear = P.onchange, growing = this.growing, t = this.t; this.growing = null; this.show(P); P.onchange = hear; this.t = t; if (growing) { this.startGrowing(); this.growing.t = growing.t; } this.wide(!this.walking);
  }
  #paint(o, flag) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, ...o });
    if (flag) mat.defines = { [flag]: 1 };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fx; uniform float uTime, uGlow; uniform vec2 uLit; uniform vec4 uPush; ' + VERTEX + GUST + ' varying float vGlow; varying float vCut; varying vec3 vW; varying float vFar;')
        .replace('#include <color_vertex>', `vColor = vec4(color, 1.0); float dull = 1.0 - 0.75 * min(fx.x, 1.0) * uGlow; vGlow = min(fx.x, 1.0) * uGlow * (fx.x > 0.52 ? uLit.x : uLit.y) / dull; vColor.rgb *= dull; vCut = fx.w;      // (lamps and windows go by the hour, what only shines a little, foam or a cloud, by the light of day)
          #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, fx.y);
          #endif`)
        .replace('#include <project_vertex>', `
          #if defined(CUT) && defined(USE_INSTANCING)
          if (fx.w > 1.5) transformed.y += 0.04 / length(instanceMatrix[1].xyz);     // (see model.js)
          #endif
          #ifdef USE_INSTANCING
          if (fx.z > 0.0) { // the wind (wind.js), and a push away from the one point where he stands
            vec3 foot = instanceMatrix[3].xyz, here = mat3(instanceMatrix) * transformed, k2 = max(vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)), 1e-6);
            float a = uTime * 1.6 + foot.x * 0.5 + foot.z * 0.3, blow = gustAt(foot.xz); vec2 push = uWind.xy * fx.z * blow * (0.09 + 0.07 * gustFront(foot.xz)) + fx.z * blow * vec2(0.07 * (sin(a) + 0.4 * sin(a * 2.7 + position.y)), 0.04 * cos(a * 1.3));
            vec2 d = foot.xz + here.xz * 0.5 - uPush.xz; float l = length(d) + 0.001, near = uPush.w * smoothstep(0.62, 0.12, l) * smoothstep(1.7, 1.0, abs(foot.y + here.y - uPush.y)), reach = min(0.45, 0.85 * abs(here.y)) * min(1.0, fx.z * 2.2) * near;
            transformed += vec3(push.x + d.x / l * reach, -0.4 * reach, push.y + d.y / l * reach) * mat3(instanceMatrix) / k2; }
          vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          #else
          vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #endif
          #include <project_vertex>
          vFar = -mvPosition.z; vHaze = hazeAt(vW); if (fx.x > 1.5) vHaze.a = 1.0;      // (glow: 2 = nothing but the colour of the sky behind it)
          #ifdef USE_INSTANCING
          vec3 lies = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vGrain = (lies.xz + lies.y * vec2(0.73, 0.41) + instanceMatrix[3].xz * 0.37) * 0.62;      // (the grain lies on the thing, not in the world: it neither swims on what moves nor when leaves sway)
          #else
          vGrain = vW.xz * 0.5;
          #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAGMENT + ' uniform float uKnee; uniform vec3 uFocus; uniform vec2 uLook; uniform vec4 uHole; varying float vGlow; varying float vCut; varying vec3 vW; varying float vFar;')
        .replace('#include <clipping_planes_fragment>', `
          #ifdef CUT
          // walls between the eye and the middle of attention are cut down to knee height, as in a doll's house
          if (vCut > 0.5) { float near = dot(vW.xz - uFocus.xz, uLook); if (vW.y - uFocus.y > mix(max(9.0, uKnee), uKnee, smoothstep(-1.2, 0.5, near))) discard; }
          #endif
          #ifdef HOLE
          // …and other things that hide him get a round hole
          if (vFar < uHole.z && vW.y > uFocus.y + 0.7) { vec2 h = (gl_FragCoord.xy - uHole.xy) / uHole.w; if (dot(h, h) < 1.0) discard; }
          #endif`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${GRAIN}`).replace('#include <opaque_fragment>', HAZE)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * vGlow;
          #ifdef CUT
          if (!gl_FrontFacing && vCut > 0.5) { diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(0.05, 0.04, 0.045); }   // the inside of a cut wall: one plain dark colour
          #endif`);
    };
    mat.customProgramCacheKey = () => 'places' + (flag ?? '') + (mat.defines?.HOLE ? 'h' : ''); return mat;
  }

  // ── opening and closing ────────────────────────────────────────────────────
  show(place) {
    this.close(); this.place = place; const level = place.world.real && LEVELS[this.level]; if (level) { this.engine ??= new Real(this); this.real = this.engine; this.real.start(place, level); } else { this.engine?.stop(); this.real = null; this.shade = null; }
    this.batches = new Map(); this.shapes = new Map(); this.signs = []; this.extra = []; this.t = 0;
    place.onchange = (change) => this.update(change); const w = wind(place); this.u.uWind.value.set(w.x, w.z, w.strong, w.fast);
    if (place.world.ground) this.#ground();
    this.#sheets(); this.#fill(); this.#light(1);
    if (!this.real) this.#frame(!this.walking); this.dirty = true;
  }
  close() {
    if (!this.place) return; this.place.onchange = () => {};
    const R = this.root; for (const b of this.batches.values()) b.all.forEach((m) => m.dispose());                 // (frees the instance buffers)
    for (const list of this.shapes.values()) for (const k of list) { k.geometry.dispose(); for (const g of [k.real?.body, k.real?.leaves, k.real?.far?.body, k.real?.far?.leaves]) g?.dispose(); }
    for (const o of [...this.signs, ...this.extra]) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }
    this.land?.geometry.dispose(); this.land = this.place = this.growing = null; R.clear(); this.lamps = null; this.shade = null; this.plain.stop(); this.real?.stop(); this.real = null;
  }
  update({ ground, moved, things, all }) {
    const P = this.place;
    if (all) { this.root.remove(...this.extra); for (const o of this.extra) { o.geometry.dispose(); o.material.dispose(); } this.extra = []; this.real?.fresh(); this.shade = null; this.lamps?.forEach((l) => this.root.remove(l)); if (this.land) this.#land([0, 0, P.n, P.n]); this.#sheets(); this.#fill(); this.#light(1); }
    else { if (things && this.land && !this.real) { this.shade = null; ground = [0, 0, P.n, P.n]; } if (ground && this.land) this.#land(ground); if (things) this.#fill(); else if (moved && !this.growing) this.#shift(moved); }
    this.dirty = true; if (this.real) this.real.stale = true;
  }

  // ── ground ─────────────────────────────────────────────────────────────────
  #ground() {
    const { n, M } = this.place, rim = [], total = M * M + 4 * n * RINGS.length, idx = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const a = i * M + k, b = a + 1, d = a + M; idx.push(a, b, d, b, d + 1, d); }       // the same fold as the physics
    for (let i = 0; i < n; i++) rim.push(i * M); for (let i = 0; i < n; i++) rim.push(n * M + i); for (let i = n; i > 0; i--) rim.push(i * M + n); for (let i = n; i > 0; i--) rim.push(i);
    const N = rim.length; this.rim = rim;
    for (let r = 0; r < RINGS.length; r++) for (let i = 0; i < N; i++) { const a = r ? M * M + (r - 1) * N + i : rim[i], b = r ? M * M + (r - 1) * N + (i + 1) % N : rim[(i + 1) % N], x = M * M + r * N + i, y = M * M + r * N + (i + 1) % N; idx.push(a, b, x, b, y, x); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); g.setIndex(idx);
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(total * 4), 4, true)); this.land = new THREE.Mesh(g, this.real ? this.real.land : this.dirt); this.land.receiveShadow = true; this.land.castShadow = !!this.place.world.ground.shadow; this.land.frustumCulled = false; if (this.real) this.land.renderOrder = 2; this.root.add(this.land);      // (the ground is the dearest dot of the new look, so whatever stands on it is drawn first and hides it)
    this.#land([0, 0, n, n]);
  }
  // rewrite heights and colours in a box of corners. `reach`: paint only shows this far from the start yet (while growing)
  #land([i0, k0, i1, k1], reach = 1e9) {
    const { place: P } = this, { M, n, H, cell, world, paints, p } = P, pos = this.land.geometry.attributes.position, col = this.land.geometry.attributes.color, A = pos.array, B = col.array, seed = P.recipe.seed;
    const tone = (paints.length ? paints : [{ colour: '#edc9a0' }]).map((k) => { const w = new THREE.Color(k.colour); return [w.r, w.g, w.b, k.vary ?? 0.07]; });
    if (!this.real) { this.shade ??= this.plain.corners(P); if (P.water) this.plain.land(P); } const dark = this.real || this.growing && !this.growing.shaded ? null : this.shade;
    const dye = (j, k, a, b) => { const t = tone[k] ?? tone[0], f = b < 0 ? 1 : (1 + t[3] * (2 * hash(a, b, seed, 5) - 1)) * (dark ? dark[j] : 1); B[j * 3] = t[0] * f; B[j * 3 + 1] = t[1] * f; B[j * 3 + 2] = t[2] * f; if (this.marks && b >= 0 && P.W[j] && (a + b) % 4 < 2) { const w = P.W[j] / 255; B[j * 3] += (0.9 - B[j * 3]) * w; B[j * 3 + 1] += (0.45 - B[j * 3 + 1]) * w; B[j * 3 + 2] += (0.03 - B[j * 3 + 2]) * w; } };
    i0 = Math.max(0, i0 - 1); k0 = Math.max(0, k0 - 1); i1 = Math.min(n, i1 + 1); k1 = Math.min(n, k1 + 1);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const j = i * M + k, x = i * cell - HALF, z = k * cell - HALF; A[j * 3] = x; A[j * 3 + 1] = H[j]; A[j * 3 + 2] = z; dye(j, reach > 90 || hypot(x - P.start.x, z - P.start.z) < reach ? P.P[j] : 0, i, k); }
    const all = i1 - i0 >= n && k1 - k0 >= n, edge = i0 === 0 || k0 === 0 || i1 === n || k1 === n;
    if (edge) { // the land outside follows the edge of what was sculpted
      const N = this.rim.length, near = world.ground.paint, far = world.ground.far;
      this.rim.forEach((j, a) => {
        const i = Math.floor(j / M), k = j % M, x = i * cell - HALF, z = k * cell - HALF, lift = H[j] - P.G[j], l = hypot(x, z);
        RINGS.forEach((r, w) => {
          const f = 1 + r / HALF, o = step(0, 26, r), X = lerp(x * f, x / l * (HALF + r) * 1.15, o), Z = lerp(z * f, z / l * (HALF + r) * 1.15, o), y = P.outside(X, Z) + lift * (1 - step(0, 5, r)), t = M * M + w * N + a;
          A[t * 3] = X; A[t * 3 + 1] = y; A[t * 3 + 2] = Z; if (all) dye(t, reach < 90 ? 0 : w === 0 && near ? P.number(near(X, Z, y, 0, p)) : far ? P.number(far(X, Z, y, p)) : 0, a, -1);
        });
      });
      // out there the triangles are long and thin, and a colour that changes from corner to corner would run out into rays: mix each ring as widely as its triangles are long
      if (all && reach > 90) RINGS.forEach((r, w) => {
        const wide = Math.min(N >> 4, Math.round(((RINGS[w + 1] ?? r * 1.5) - (RINGS[w - 1] ?? 0)) / 4 / (cell * (1 + r / HALF)))), from = (M * M + w * N) * 3; if (!wide) return;
        for (let c = 0; c < 3; c++) { const old = Float32Array.from({ length: N }, (_, a) => B[from + a * 3 + c]); let sum = 0; for (let a = -wide; a <= wide; a++) sum += old[(a + N) % N]; for (let a = 0; a < N; a++) { B[from + a * 3 + c] = sum / (2 * wide + 1); sum += old[(a + wide + 1) % N] - old[(a - wide + N) % N]; } }
      });
    }
    if (this.real) this.real.ground([i0, k0, i1, k1], all, edge, reach); else this.plain.slopes(P, this.land.geometry, [i0, k0, i1, k1], edge);
    for (const at of [pos, col]) { at.clearUpdateRanges(); if (!all && !edge) at.addUpdateRange((i0 * M + k0) * 3, ((i1 - i0) * M + k1 - k0 + 1) * 3); at.needsUpdate = true; }
  }

  /** show where the ground is locked (stripes), for the editor */
  showLocks(on) { if (on === !!this.marks) return; this.marks = on; if (this.land && this.place) this.#land([0, 0, this.place.n, this.place.n]); this.dirty = true; }

  // ── water, weather, stars ──────────────────────────────────────────────────
  #sheets() {
    const { place: P } = this, add = (o, stage) => { o.userData.stage = stage; this.extra.push(o); this.root.add(o); return o; };
    for (const w of P.water ? [P.water].flat() : []) {
      if (this.real) { this.real.water(w, add); continue; }
      const [x, z, a, b] = w.area ?? [0, 0, 110, 110], g = new THREE.PlaneGeometry(a, b, Math.min(56, Math.ceil(a / 1.2)), Math.min(56, Math.ceil(b / 1.2))).rotateX(-Math.PI / 2); this.plain.widen(g, [x, z, a, b]);
      const mat = new THREE.MeshLambertMaterial({ color: w.colour ?? '#6fbcc4', transparent: true, opacity: 1 - (w.clear ?? 0.25), flatShading: true, fog: false, emissive: w.colour ?? '#6fbcc4', emissiveIntensity: (w.glow ?? 0.12) * Math.min(1, this.lightNow().light.faint ?? 1) }), wave = (w.wave ?? 0.03).toFixed(4);
      const more = this.plain.water(mat, { ...P.world.real?.water, ...w.real }, w); if (!P.world.ground) this.plain.land(P);
      mat.onBeforeCompile = (sh) => { more(sh); sh.uniforms.uTime = this.u.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vec2 wp = position.xz + vec2(${x.toFixed(2)}, ${z.toFixed(2)}); transformed.y += ${wave} * (sin(wp.x * 1.1 + uTime * 1.3) + sin(wp.y * 1.4 - uTime * 1.1 + wp.x * 0.6) + 0.6 * sin((wp.x - wp.y) * 2.3 + uTime * 1.9));`); };
      mat.customProgramCacheKey = () => `water${P.world.id}${wave},${x.toFixed(2)},${z.toFixed(2)}`;
      const o = add(new THREE.Mesh(g, mat), 'paths'); o.position.set(x, w.y ?? 0, z); o.receiveShadow = true; o.userData.see = mat.opacity;
    }
    for (const q of P.weather ? [P.weather].flat() : []) { const w = this.real && q.real ? { ...q, ...q.real } : q; // snow, rain, leaves, embers, fireflies: one draw call, moved by the graphics chip
      const n = Math.min(this.real ? 1600 : 900, Math.round(w.count ?? 300)), [a, b, d] = w.size ?? [0.05, 0.05, 0.05], g = new THREE.InstancedBufferGeometry(), shape = (w.flat || w.thin ? new THREE.PlaneGeometry(a, b) : new THREE.OctahedronGeometry(1, 0).scale(a / 2, b / 2, d / 2)), src = shape.index ? shape.toNonIndexed() : shape, seeds = new Float32Array(n * 4);
      for (let i = 0; i < n * 4; i++) seeds[i] = hash(i, 3, 1, 9); g.setAttribute('position', src.attributes.position); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = n;
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.u.uTime, tint: { value: new THREE.Color(w.colour ?? '#ffffff').multiplyScalar(w.blink ? 1 : Math.min(1, this.lightNow().light.faint ?? 1)) }, see: { value: w.opacity ?? 0.9 }, k: { value: new THREE.Vector4(w.fall ?? 0.8, w.drift ?? 0.4, w.spin ?? 0, w.top ?? 9) }, low: { value: w.low ?? -0.5 }, thin: { value: w.thin ? 1 : 0 }, soft: { value: this.real ? 1 : 0 }, wide: { value: w.wide ?? 34 }, blink: { value: w.blink ?? 0 }, round: { value: new THREE.Vector2(w.flat && this.real ? 2 / a : 0, w.flat && this.real ? 1.7 / b : 0) } },
        vertexShader: `#include <common>\n#include <fog_pars_vertex>\nattribute vec4 seed; uniform float uTime, low, wide, blink, thin, soft; varying float vT; uniform vec4 k; varying float vA; varying vec2 vC; uniform vec2 round;
          void main() { vC = position.xy * round; vec3 o = vec3((seed.x - 0.5) * wide, 0.0, (seed.z - 0.5) * wide); o.y = low + mod(seed.y * k.w - uTime * k.x * (0.7 + 0.6 * seed.w), k.w);
            o.x += k.y * sin(uTime * (0.5 + seed.w) + seed.x * 40.0); o.z += k.y * cos(uTime * (0.4 + seed.y) + seed.z * 40.0);
            float a = uTime * k.z * (0.5 + seed.x) + seed.w * 6.28, s = sin(a), c = cos(a); vec3 p = position; if (k.z != 0.0) { p.yz = mat2(c, s, -s, c) * p.yz; p.xz = mat2(c, s, -s, c) * p.xz; }
            vA = blink > 0.0 ? smoothstep(0.2, 0.9, sin(uTime * blink + seed.w * 50.0)) : 1.0; if (thin > 0.5) p = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) * position.x + vec3(position.y * 0.03, position.y, 0.0); vec4 mvPosition = viewMatrix * vec4(o + p, 1.0); vT = 1.0 - soft * 0.55 * seed.z; vA *= mix(1.0, smoothstep(0.7, 2.2, -mvPosition.z), soft); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform vec3 tint; uniform float see; varying float vA, vT; varying vec2 vC; void main() { if (dot(vC, vC) > 0.0 && abs(vC.y) > (1.0 - vC.x * vC.x) * (0.75 + 0.25 * vC.x)) discard; gl_FragColor = vec4(tint * vT * vec3(1.0, 0.5 + 0.5 * vT, 0.4 + 0.6 * vT) * (abs(vC.y) < 0.07 && vC.x != 0.0 ? 0.75 : 1.0), see * vA);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
      const o = add(new THREE.Mesh(g, mat), 'light'); o.frustumCulled = false; o.userData.see = 1;
    }
    const stars = this.lightNow().light.stars; if (stars) {
      const n = Math.round(700 * stars), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = hash(i, 1, 1) ** 0.8, t = hash(i, 2, 1) * 6.283, r = Math.sqrt(1 - y * y); a.set([190 * r * Math.cos(t), 190 * y, 190 * r * Math.sin(t)], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const o = add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff3df', size: 1.7, sizeAttenuation: false, fog: false, transparent: true })), 'light'); o.frustumCulled = false; o.userData.see = 1;
    }
  }

  // ── the things ─────────────────────────────────────────────────────────────
  /** the shapes and colliders of a kind (made once per place) */
  shape(name) { let s = this.shapes.get(name); if (!s) { this.shapes.set(name, s = makeKind(this.place.kinds[name])); if (this.real) makeReal(this.place.kinds[name], this.place.world.real).forEach((r, i) => { s[i].real = r; }); else for (const k of s) this.plain.wash(k, this.place.kinds[name]); } return s; }
  matrix(o, out = m) { const s = o.s, k = o.size, [a, b] = o.lean ?? [0, 0]; return out.compose(v.set(o.x, o.top, o.z), q.setFromEuler(e.set(a, o.turn, b, 'YXZ')), s ? s3.set(s[0] * k, s[1] * k, s[2] * k) : s3.set(k, k, k)); }
  #fill() {
    const { place: P } = this, groups = new Map(); this.where = new Map(); this.movers = [];
    for (const o of this.signs) { this.root.remove(o); o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); } this.signs = [];
    for (const o of P.things) { if (P.kinds[o.kind].sign) { this.#sign(o); continue; } if (this.real && P.kinds[o.kind].real?.hide) continue; const key = o.kind + ':' + o.v + (this.real && P.kinds[o.kind].real?.far && Math.max(Math.abs(o.x), Math.abs(o.z)) > HALF + 3 ? ':far' : ''); let g = groups.get(key); if (!g) groups.set(key, g = []); g.push(o); }
    for (const [key, b] of this.batches) if (!groups.has(key)) { b.all.forEach((m) => { this.root.remove(m); m.dispose(); }); this.batches.delete(key); }
    for (const [key, list] of groups) {
      const K = P.kinds[list[0].kind], out = this.real && key.endsWith(':far'), rim = (o) => Math.max(Math.abs(o.x), Math.abs(o.z)); let b = this.batches.get(key); if (out) list.sort((p, q) => rim(p) - rim(q));
      if (!b || b.room < list.length) {
        b?.all.forEach((m) => { this.root.remove(m); m.dispose(); });
        const room = Math.ceil(list.length * 1.25) + 3; if (this.real) { const all = this.real.meshes(K, this.shape(list[0].kind)[list[0].v].real, key.endsWith(':far'), room); all.forEach((m) => this.root.add(m)); this.batches.set(key, b = { mesh: all[0], all, room, K }); } else {
        const geometry = this.shape(list[0].kind)[list[0].v].geometry, cut = geometry.attributes.fx.array.some((x, i) => i % 4 === 3 && x > 0);
        let mat = cut ? this.cutaway : this.solid; if (K.clear && K.mist) mat = this.plain.mist; else if (K.clear) { this.glass ??= {}; mat = this.glass[K.clear] ??= this.#paint({ transparent: true, depthWrite: false, opacity: 1 - K.clear }); }
        const mesh = new THREE.InstancedMesh(geometry, mat, room); mesh.setColorAt(0, c.set('#fff')); if (K.mist) mesh.renderOrder = 1; mesh.castShadow = K.shadow ?? (K.stage === 'big'); mesh.receiveShadow = !K.clear; mesh.userData.stage = K.stage; if (K.clear) mesh.renderOrder = 2;
        this.root.add(mesh); this.batches.set(key, b = { mesh, all: [mesh], room, K }); }
      }
      b.list = list; for (const m of b.all) m.count = list.length;
      // the big shadow picture covers 48 m: trees further out are left away while it is drawn, their shadow falls outside anyway
      if (out) { const near = list.filter((o) => rim(o) < 28).length; for (const m of b.all) { m.onBeforeShadow = () => { m.count = near; }; m.onAfterShadow = () => { m.count = b.list.length; }; } }
      list.forEach((o, i) => { b.mesh.setMatrixAt(i, this.matrix(o)); b.mesh.setColorAt(i, this.#tone(o, K)); this.where.set(o.id, [b, i]); }); this.real?.made(b);
      b.mesh.instanceMatrix.needsUpdate = b.mesh.instanceColor.needsUpdate = true; for (const m of b.all) { m.computeBoundingSphere(); if (K.move) m.frustumCulled = false; } if (K.move) this.movers.push(b);
    }
    this.sorted = null; if (!this.real) this.plain.under(P); if (this.growing) this.#delays();
  }
  // only these have new places: a brush stroke runs this many times a second
  #shift(list) { for (const o of list) { const w = this.where.get(o.id); if (w) { w[0].mesh.setMatrixAt(w[1], this.matrix(o)); w[0].mesh.instanceMatrix.needsUpdate = true; } else { const s = this.signs.find((k) => k.userData.id === o.id); if (s) { s.position.set(o.x, o.top + (o.s?.[1] ?? 0.5) / 2, o.z); s.rotation.y = o.turn; } } } }
  #sign(o) { // painted with a canvas, so no picture files. Two or three per place are fine, twenty are not
    const [w, h] = o.s ?? [1.6, 0.5], k = document.createElement('canvas'); k.width = 256; k.height = Math.max(16, Math.round(256 * h / w)); const g = k.getContext('2d');
    g.fillStyle = o.colour ?? '#26232b'; g.fillRect(0, 0, k.width, k.height); g.fillStyle = o.ink ?? '#fff3df'; g.font = `800 ${Math.round(k.height * 0.72)}px "Barlow Condensed","Arial Narrow",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.text ?? '', k.width / 2, k.height * 0.54, k.width * 0.9);
    const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; const M = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.glow ? new THREE.MeshBasicMaterial({ map, side: 2 }) : new THREE.MeshLambertMaterial({ map, side: 2 }));
    M.position.set(o.x, o.top + h / 2, o.z); M.rotation.set(o.lean?.[0] ?? 0, o.turn, o.lean?.[1] ?? 0, 'YXZ'); M.userData.stage = 'small'; M.userData.id = o.id; this.root.add(M); this.signs.push(M);
  }
  // While he walks, the shadows are drawn anew in every picture, but only a patch round him is seen. So the things whose shadow can fall into it come first in their list, and only those are drawn for it
  #near(x, z) {
    if (this.real || hypot(x - (this.sorted?.x ?? 1e9), z - (this.sorted?.z ?? 1e9)) < 2.5) return; this.sorted = { x, z }; const flat = hypot(this.sunDir.x, this.sunDir.z) / Math.max(0.2, this.sunDir.y);
    for (const b of this.batches.values()) {
      const M = b.mesh, K = b.K; if (!M.castShadow || K.loose || K.move) continue; const G = M.geometry; G.boundingBox ?? G.computeBoundingBox(); const B = G.boundingBox, wide = hypot(Math.max(-B.min.x, B.max.x), Math.max(-B.min.z, B.max.z)), near = [], far = [];
      for (const o of b.list) { const [sx, sy, sz] = o.s ?? [1, 1, 1], r = (wide * Math.max(sx, sz) + Math.max(0, B.max.y) * sy * flat) * o.size; (hypot(o.x - x, o.z - z) < 15.5 + r ? near : far).push(o); }
      if (far.length) { b.list = [...near, ...far]; b.list.forEach((o, i) => { M.setMatrixAt(i, this.matrix(o)); M.setColorAt(i, this.#tone(o, K)); this.where.set(o.id, [b, i]); }); M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = true; }
      M.onBeforeShadow = () => { M.count = this.walking ? near.length : b.list.length; }; M.onAfterShadow = () => { M.count = b.list.length; };
    }
  }
  #tone(o, K) { if (this.real) return this.real.tone(o, K, c); return c.set(o.colour ?? '#ffffff').multiplyScalar(o.hand || !K.tints || K.unit ? 1 : 0.92 + 0.16 * o.dice); }
  /** he walks: footprints and bent grass (trace.js), or at Simple only one point that pushes plants away */
  tread(hero, dt) { const p = hero.pelvis.p; if (this.real) this.real.tread(hero, dt); else if (Number.isFinite(p.x + p.z)) this.u.uPush.value.set(p.x, hero.groundY, p.z, 1); }
  /** a loose or driven thing: put its picture where physics says it is */
  follow(o, t, r) { const w = this.where.get(o.id); if (!w) return; const s = o.s ?? [1, 1, 1], k = o.size; w[0].mesh.setMatrixAt(w[1], m.compose(v.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), s3.set(s[0] * k, s[1] * k, s[2] * k))); w[0].mesh.instanceMatrix.needsUpdate = true; for (const m of w[0].all) m.frustumCulled = false; if (this.real) this.dirty = true; }
  /** where a thing with `move` is at time t → matrix */
  moved(o, K, t, out = m) { Object.assign(move, { x: 0, y: 0, z: 0, turn: 0, tip: 0, roll: 0, size: 1 }); K.move(t, o, move, gust(t, this.place, o.x, o.z)); const k = o.size * move.size, s = o.s ?? [1, 1, 1], [a, b] = o.lean ?? [0, 0]; return out.compose(v.set(o.x + move.x, o.top + move.y, o.z + move.z), q.setFromEuler(e.set(a + move.tip, o.turn + move.turn, b + move.roll, 'YXZ')), s3.set(s[0] * k, s[1] * k, s[2] * k)); }

  // ── light ──────────────────────────────────────────────────────────────────
  /** the light of the place at the hour that is set (hours.js) → { light, air } */
  lightNow() { return atHour(this.place.world, { ...this.place.light }, this.hour); }
  /** at Simple the lamps are as strong as the place says, less by day and as strong again at night */
  lampNow(air) { const was = this.place.world.real?.air?.lamp ?? 0.25; return clamp((air.lamp ?? 0.25) / was, 0, 1); }
  /** the time of day: '' (as made) | morning | noon | evening | night. The sky is worked out once */
  setHour(hour) {
    if (hour === this.hour) return; this.hour = hour; const P = this.place; if (!P) return; this.plain.lit = false; if (this.real) { this.real.lit = false; this.real.dark = true; }
    for (const o of this.extra) { this.root.remove(o); o.geometry.dispose(); o.material.dispose(); } this.extra = []; this.real?.fresh(); this.#sheets(); this.#light(1); this.sorted = null; if (!this.real) this.#frame(!this.walking); this.dirty = true; if (this.real) this.real.stale = true;
  }
  // (real.light comes before the lamps: it reads how strong they are here. The other way round they had the strength of the place that was open before)
  // k: 0 = plain drawing-board light … 1 = the place's own
  #light(k) {
    const L = this.lightNow(); this.u.uGlow.value = k * (L.light.glow ?? 1); this.u.uLit.value.set(L.light.lit ?? 1, L.light.faint ?? 1); if (!this.real) this.plain.light(k, this.place, L);
    if (!this.lamps || this.lamps.some((l) => !l.parent)) { this.lamps = (L.light.lamps ?? []).slice(0, 3).map((l) => { const o = new THREE.PointLight(l.colour ?? '#ffcf8a', 0, l.range ?? 9, 1.6); o.position.set(l.x, l.y, l.z); o.userData.power = l.power ?? 12; this.root.add(o); return o; }); }
    this.real?.light(k); for (const l of this.lamps) l.intensity = l.userData.power * k * (this.real?.lamp ?? this.lampNow(L.air)); if (this.real) for (const l of this.lamps) l.color.lerp(c.set('#ffffff'), l.userData.pale ? 0 : 0.35), l.userData.pale = true;
  }

  // ── "Watch it grow" ────────────────────────────────────────────────────────
  startGrowing() { this.growing = { t: 0, painted: false }; this.#delays(); this.#grown(0); }
  stopGrowing() { if (!this.growing) return; this.growing = null; this.root.children.forEach((o) => { o.visible = true; }); if (this.land) { this.land.scale.y = 1; this.#land([0, 0, this.place.n, this.place.n]); } for (const o of this.extra) this.#see(o, 1); this.#fill(); this.#light(1); this.dirty = true; }
  // things pop up from the start outward, each with a little delay of its own
  #delays() { const { start, things } = this.place; let far = 1; for (const o of things) far = Math.max(far, hypot(o.x - start.x, o.z - start.z)); for (const b of this.batches.values()) { b.base = b.mesh.instanceMatrix.array.slice(0, b.list.length * 16); b.wait = b.list.map((o) => 0.65 * hypot(o.x - start.x, o.z - start.z) / far + 0.15 * o.dice); for (const m of b.all) m.frustumCulled = false; } }
  #see(o, k) { const M = o.material; if (M.uniforms) M.uniforms.see.value = (o.userData.full ??= M.uniforms.see.value) * k; else M.opacity = o.userData.see * k; o.visible = k > 0; }
  #grown(t) {
    let from = 0; const part = {}; for (const [name, , long] of STAGES) { part[name] = clamp((t - from) / long); from += long; }
    if (this.land) { this.land.scale.y = 0.001 + ease(part.ground); if (part.ground < 1 || part.paths <= 1 && !this.growing.painted) { this.#land([0, 0, this.place.n, this.place.n], part.paths * 26); this.growing.painted = part.paths >= 1; if (part.paths >= 1) this.#land([0, 0, this.place.n, this.place.n]); } }
    if (!this.real) { if (part.big >= 1 && !this.growing.shaded && this.land) { this.growing.shaded = true; this.#land([0, 0, this.place.n, this.place.n]); } if (this.plain.spots) this.plain.spots.visible = part.small > 0.5; }      // no dark corner before there is something that makes it
    for (const o of this.extra) this.#see(o, ease(part[o.userData.stage]));
    for (const o of this.signs) o.visible = part.small > 0.5;
    for (const b of this.batches.values()) {
      const k = part[b.mesh.userData.stage] ?? part.big; for (const m of b.all) m.visible = k > 0; if (!b.mesh.visible || b.done === k) continue; b.done = k; const A = b.mesh.instanceMatrix.array, B = b.base;
      b.wait.forEach((w, i) => { const x = clamp((k - w) / 0.2), f = x >= 1 ? 1 : x <= 0 ? 0 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; for (let j = 0; j < 12; j++) A[i * 16 + j] = B[i * 16 + j] * f; for (let j = 12; j < 16; j++) A[i * 16 + j] = B[i * 16 + j]; });
      b.mesh.instanceMatrix.needsUpdate = true;
    }
    this.#light(ease(part.light)); this.dirty = true; if (this.real) { this.real.stale = true; this.real.grown(ease(part.small)); }
    return STAGES.find(([name]) => part[name] < 1)?.[1];
  }

  // ── every picture ──────────────────────────────────────────────────────────
  /** → while growing: the name of the stage on show */
  tick(dt) {
    if (!this.place) return; this.t += dt; this.u.uTime.value = this.t;
    if (this.growing) { this.growing.t += dt; if (this.growing.t >= GROWTH) this.stopGrowing(); else return this.#grown(this.growing.t); }
    else for (const b of this.movers) { b.list.forEach((o, i) => b.mesh.setMatrixAt(i, this.moved(o, b.K, this.t))); b.mesh.instanceMatrix.needsUpdate = true; if (b.mesh.castShadow && this.walking) this.dirty = true; }
  }
  // shadows: the whole place once and then only when something changes, or a small sharp patch that follows him
  wide(on) {
    // in the doll's house walls are cut at knee height. While he walks they stay whole (the eye comes inside, main.js), and smaller things that hide him open up
    this.walking = !on; this.u.uPush.value.w = 0; this.u.uKnee.value = on ? 0.9 : 99; for (const M of [this.solid, this.cutaway]) { M.defines = { ...(M === this.cutaway ? { CUT: 1 } : {}), ...(on ? {} : { HOLE: 1 }) }; M.needsUpdate = true; }
    if (this.real) return this.real.wide(on); this.#frame(on); }
  #frame(on) { const s = on ? (this.sunDir.y < 0.4 ? 30 : 23) : 9, sh = this.sun.shadow, k = sh.camera; Object.assign(k, { left: -s, right: s, top: s, bottom: -s, near: 1, far: on ? 110 : 60 }); k.updateProjectionMatrix(); sh.normalBias = on ? 0.05 : 0.03; this.dirty = true; }
  before(camera) {
    if (this.real) return this.real.before(camera);
    if (this.walking && this.place) this.#near(this.view.focus.x, this.view.focus.z);
    const F = this.u.uFocus.value, at = this.walking ? this.view.focus : v.set(0, 0, 0); this.sun.target.position.copy(at); this.sun.position.copy(at).addScaledVector(this.sunDir, this.walking ? 28 : 52); this.sky.position.set(camera.position.x, 0, camera.position.z);
    this.plain.dome.position.set(camera.position.x, 0, camera.position.z); this.plain.u.uHazeBack.value = this.walking ? 0 : 0.8 * camera.position.distanceTo(F);      // (seen from far off, the mist starts behind the place, not in front of it)
    this.plain.tread(this.walking ? this.view.people[0] : null, F.y);
    this.u.uLook.value.set(camera.position.x - F.x, camera.position.z - F.z).normalize();
    this.view.renderer.shadowMap.needsUpdate = this.dirty || this.walking; this.dirty = false;
  }
  /** where the walls are cut and where the hole is. floor: height he stands on */
  attend(x, floor, z, camera = null) {
    this.u.uFocus.value.set(x, floor, z); if (!camera) return;
    const R = this.view.renderer, S = R.domElement, h = this.u.uHole.value; camera.updateMatrixWorld(); v.set(x, floor + 0.95, z); const far = v.distanceTo(camera.position); v.project(camera); h.set((v.x * 0.5 + 0.5) * S.width, (v.y * 0.5 + 0.5) * S.height, far - 0.8, S.height * 0.95 / (far * Math.tan(camera.fov * Math.PI / 360)) / 2 * 1.35);
  }
}
