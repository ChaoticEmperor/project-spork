// ─────────────────────────────────────────────────────────────────────────────
// real.js — the new way of drawing. scene.js keeps the lists (what stands where); this file decides how they look.
//   air.js    sky, sunlight, light of the sky, haze        stuff.js   pictures of materials        shape.js   the seen shapes
//   shade.js  the materials                                leaves.js  leaves and plants            bake.js    the dark of corners       glow.js   bloom
//
// Two shadow pictures: the whole place once (again only after a change or while something loose is kicked about), and a small sharp one that holds nothing but him.
// So walking costs less than before, and everything keeps its shadow, not only what is near him.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SIZE, HALF, clamp, lerp, hypot, max, min } from './kit.js';
import { Air } from './air.js';
import { stuff, table, number, STUFF } from './stuff.js';
import { leaves } from './leaves.js';
import { tone, madeOf } from './shape.js';
import { Corners } from './bake.js';
import { Glow } from './glow.js';
import * as shade from './shade.js';
import { Trace } from './trace.js';

// side: dots of a material picture · prints: dots along one edge of the picture of his footprints (trace.js) · dots: most pixels per point of the screen · shadow: dots of the big shadow picture · grass: tufts along one edge, blades, 1 = blades of three triangles · mirror: size of the wet street's picture
export const LEVELS = { high: { side: 512, prints: 512, dots: 2, shadow: 2048, grass: [112, 6, 1], glow: true, mirror: 0.5 }, phone: { side: 384, prints: 256, dots: 1.5, shadow: 2048, grass: [76, 5, 0], glow: false, mirror: 0.3 }, lean: { side: 384, prints: 256, dots: 1, shadow: 1024, grass: [52, 4, 0], glow: false, mirror: 0.2, lean: true } };      // lean: the last step before Simple, only Auto goes there
export const LEVEL_NAMES = { auto: 'Auto', high: 'High', phone: 'Phone', simple: 'Simple', lean: 'Phone, lighter' };
const LAYER = Object.values(STUFF).map((s) => s.layer), EARTHY = new Set(['soil', 'sand', 'gravel', 'litter', 'moss', 'snow', 'straw', 'grass'].map(number)), FAR = 96, half = THREE.DataUtils.toHalfFloat, c = new THREE.Color(), v = new THREE.Vector3(), MIRROR = 7;
// what a paint is made of if its place does not say: by its name
const GUESS = [[/grass|meadow/, 'grass', 0.75], [/moss/, 'moss'], [/leaves|litter/, 'litter'], [/snow/, 'snow'], [/ice/, 'ice'], [/lava/, 'lava'], [/sand|beach|dune|bed/, 'sand'], [/pebble|gravel/, 'gravel'], [/rock|stone/, 'rock'], [/soil|earth|path|bank|mud|field/, 'soil'], [/street|road|asphalt/, 'asphalt'], [/floor|slab|tile|pav/, 'tiles'], [/concrete|yard/, 'concrete'], [/wood|plank|board/, 'boards']];

// The paints every place offers to the hand (EARTHS in model.js), as the new look shows them. A place's own paint of the same name comes before these, with its own `real`.
// Nothing outside is as white or as black as a screen can be: fresh snow gives back about two thirds here, or it burns out in the sun and has no shape left
const EARTH_REAL = {
  meadow: { stuff: 'grass', colour: '#5d6a33', blades: 0.75 }, soil: { stuff: 'soil', colour: '#6b5642' }, beach: { stuff: 'sand', colour: '#c0a67e' }, stones: { stuff: 'gravel', colour: '#7f7a72' }, snow: { stuff: 'snow', colour: '#cfd5da', high: 0.2 },
  'ice, slippery': { stuff: 'ice', colour: '#93a9b3' }, 'lava, too hot': { stuff: 'lava', colour: '#ff5a1c', glow: 3.2 }, coral: { stuff: 'concrete', colour: '#84493a' }, teal: { stuff: 'concrete', colour: '#3b5f62' }, mustard: { stuff: 'concrete', colour: '#937642' }, cream: { stuff: 'concrete', colour: '#aba18e' }, night: { stuff: 'asphalt', colour: '#4b4c51' },
};
/** Where the ground is even, one large square does the work of 4, 16 or 64 small ones: nobody sees 2 mm. The heights stay those of the physics → corners of the triangles */
export function weave(H, n) {
  const M = n + 1, out = [], even = (i, k, s) => { const a = H[i * M + k], b = H[i * M + k + s], c = H[(i + s) * M + k], d = H[(i + s) * M + k + s]; for (let x = 0; x <= s; x++) for (let z = 0; z <= s; z++) { const u = x / s, w = z / s, y = u + w <= 1 ? a + u * (c - a) + w * (b - a) : d + (1 - u) * (b - d) + (1 - w) * (c - d); if (Math.abs(y - H[(i + x) * M + k + z]) > 0.002) return false; } return true; };
  const size = new Uint8Array(n * n), all = [], lay = (i, k, s) => { if (i >= n || k >= n) return; if (i + s <= n && k + s <= n && (s === 1 || even(i, k, s))) { all.push([i, k, s]); for (let x = i; x < i + s; x++) size.fill(s, x * n + k, x * n + k + s); } else { s /= 2; lay(i, k, s); lay(i + s, k, s); lay(i, k + s, s); lay(i + s, k + s, s); } }; for (let i = 0; i < n; i += 8) for (let k = 0; k < n; k += 8) lay(i, k, 8);
  // beside smaller squares a large one takes over their corners along that side, or a hair-thin gap would let the sky through
  for (const [i, k, s] of all) {
    const at = (x, z) => x * M + z, smallest = (f) => { let m = s; for (let t = 0; t < s; t++) m = Math.min(m, f(t) || s); return m; }, left = i ? smallest((t) => size[(i - 1) * n + k + t]) : 1, right = i + s < n ? smallest((t) => size[(i + s) * n + k + t]) : 1, back = k ? smallest((t) => size[(i + t) * n + k - 1]) : 1, front = k + s < n ? smallest((t) => size[(i + t) * n + k + s]) : 1;
    if (s === 1 || left === s && right === s && back === s && front === s) { const a = at(i, k), b = at(i, k + s), c = at(i + s, k), d = at(i + s, k + s); out.push(a, b, c, b, d, c); continue; }
    const ring = []; for (let t = 0; t < s; t += left) ring.push(at(i, k + t)); for (let t = 0; t < s; t += front) ring.push(at(i + t, k + s)); for (let t = s; t > 0; t -= right) ring.push(at(i + s, k + t)); for (let t = s; t > 0; t -= back) ring.push(at(i + t, k)); const mid = at(i + s / 2, k + s / 2); ring.forEach((v, j) => out.push(mid, v, ring[(j + 1) % ring.length]));
  }
  return out;
}
export class Real {
  constructor(scene) {
    this.host = scene; this.view = scene.view; const R = this.renderer = this.view.renderer, S = scene.scene; const dot = () => { const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; };
    this.u = {
      ...scene.u, uColour: { value: null }, uRelief: { value: null }, uA: { value: [] }, uB: { value: [] }, uC: { value: [] }, uTable: { value: new THREE.DataTexture(new Float32Array(shade.TABLE * 5 * 4), shade.TABLE, 5, THREE.RGBAFormat, THREE.FloatType) }, uLeaves: { value: null }, uCorners: { value: null }, uSpill: { value: dot() }, uBody: { value: [0, 1, 2].map(() => new THREE.Vector4(0, -99, 0, 0.1)) }, uLamp: { value: 1 }, uLampRoom: { value: 1 }, uFaint: { value: 1.2 }, uWet: { value: 0 }, uRain: { value: 0 }, uSoft: { value: new THREE.Vector3() },
      uLand: { value: dot() }, uFar: { value: dot() }, uCell: { value: 0.5 }, uCorner: { value: 61 }, uP: { value: Array.from({ length: shade.PAINTS }, () => new THREE.Vector4()) }, uQ: { value: Array.from({ length: shade.PAINTS }, () => new THREE.Vector4(0, 0, -1, 0)) }, uSea: { value: -99 }, uShore: { value: 1 }, uDrink: { value: new THREE.Vector3() }, uPool: { value: new THREE.Vector4() }, uMarks: { value: 0 }, uG: { value: Array.from({ length: shade.PAINTS }, () => new THREE.Vector3()) }, uSunE: { value: new THREE.Vector3() }, uMirror: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) },
    };
    this.trace = new Trace(this.u);
    // his own light: the same sun once more with nothing but its shadow
    const him = this.him = new THREE.DirectionalLight('#ffffff', 0), k = him.shadow; him.castShadow = true; k.mapSize.setScalar(512); k.bias = -0.0008; k.normalBias = 0.012; k.radius = 2; Object.assign(k.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 1, far: 16 }); him.visible = false; S.add(him, him.target);
    const turn = (light, who) => { const s = light.shadow, old = s.updateMatrices; s.updateMatrices = function (l) { if (scene.real) scene.real.cast(who); old.call(s, l); }; }; turn(scene.sun, 'place'); turn(him, 'him');
    this.plainSun = { bias: scene.sun.shadow.bias, size: scene.sun.shadow.mapSize.x };
    // a phone may take the graphics memory away while the page is in the background: then all pictures made here are gone and have to be made again
    R.domElement.addEventListener('webglcontextrestored', () => { stuff.lost(); this.level = null; this.known = null; this.stale = true; const l = scene.level; if (scene.real) { scene.level = ''; scene.setLevel(l); } });
    this.want = new Set(); this.mats = {}; this.leafDark = shade.leafShadow(this.u); this.on = false; this.lamp = 1;
  }
  // ── a place opens, a place closes ──
  start(place, level) {
    const R = this.renderer, first = !this.level || this.level.side !== level.side; this.level = level; this.place = place; if (shade.cost.lean !== !!level.lean) { shade.cost.lean = !!level.lean; for (const m of Object.values(this.mats)) m.dispose(); this.mats = {}; } this.look = place.world.real;
    if (first) { const S = stuff(R, level.side), T = table(S.mean); this.u.uColour.value = S.colour; this.u.uRelief.value = S.relief; this.u.uA.value = T.A; this.u.uB.value = T.B; this.u.uC.value = T.C; if (this.air) this.air.mat.uniforms.uNoise.value = S.colour; else { this.air = new Air(R, S.colour); Object.assign(this.u, this.air.u); } }
    this.u.uLeaves.value = leaves(); if (!this.corners) { this.corners = new Corners(R, this.u); this.u.uCorners.value = this.corners.picture; }
    if (!this.on) {
      this.on = true; const H = this.host; H.hemi.visible = false; H.sky.visible = false; this.him.visible = true; H.scene.add(this.air.dome); R.toneMapping = THREE.ACESFilmicToneMapping; this.dots = R.getPixelRatio();
      const sh = H.sun.shadow; sh.autoUpdate = false; sh.radius = 2.2; this.resize(sh, level.shadow);
    }
    this.mirror = this.look.mirror ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) : null; this.u.uMirror.value = this.mirror?.texture ?? null; this.mirrorMat ??= shade.mirrored(this.u);
    this.land = this.mats[this.mirror ? 'land mirror' : 'land'] ??= shade.land(this.u); if (this.mirror) this.land.defines.MIRROR = 1; this.glow = level.glow ? this.glow ?? new Glow(R) : null;
    this.fresh(); this.stale = true; this.air.dome.visible = true; this.u.uWet.value = this.look.wet ?? 0; this.u.uRain.value = this.look.rain ?? 0;
    this.u.uCorner.value = 0; if (place.world.ground) this.#paints(); this.#lists(); const g = this.look.grass; if (place.paints.some((p, i) => this.u.uQ.value[i]?.x > 0)) { const [side, blades, fine] = level.grass; const M = this.grass = new THREE.Mesh(shade.grassPatch(side, blades, fine), this.mats.grass ??= shade.grass(this.u, { uStep: { value: 0.2 }, uSide: { value: side }, uMid: { value: new THREE.Vector2() }, uTall: { value: 0.11 }, uGrow: { value: 1 } })); this.g = null; M.frustumCulled = false; M.receiveShadow = true; M.renderOrder = 1; this.tall = g?.tall ?? 0.11; this.side = side; this.host.root.add(M); }
    this.setDots();
  }
  setDots() { const most = min(devicePixelRatio || 1, this.level.dots), R = this.view.renderer; if (R.getPixelRatio() > most) { R.setPixelRatio(most); if (this.view.w) this.view.resize(this.view.w, this.view.h); } }
  stop() {
    this.trace.stop(); this.grass?.geometry.dispose(); this.grass?.removeFromParent(); this.grass = null; this.mirror?.dispose(); this.mirror = null; if (!this.on) return; this.on = false; const H = this.host, R = this.renderer; H.hemi.visible = true; H.sky.visible = true; this.him.visible = false; this.air.dome.removeFromParent(); H.scene.environment = null; R.toneMapping = THREE.NoToneMapping; H.scene.fog.color.set('#fff');
    const sh = H.sun.shadow; sh.autoUpdate = true; sh.bias = this.plainSun.bias; sh.camera.up.set(0, 1, 0); this.framed = null; sh.radius = 1; this.resize(sh, this.plainSun.size); H.wide(!H.walking); this.cast('all'); R.shadowMap.needsUpdate = true;
  }
  resize(sh, n) { if (sh.mapSize.x === n) return; sh.mapSize.setScalar(n); sh.map?.dispose(); sh.map = null; }
  /** what he leaves behind and what gives way to him, once per picture (trace.js) */
  tread(hero, dt) { this.trace.frame(hero, this.place, dt, this.level.prints); }
  /** the recipe has changed: the sea may lie at another height, the paints stay */
  fresh() { this.u.uSea.value = -99; this.lit = false; }

  // the lists of materials and paints as a picture of 64 × 5 dots, for the fragment shaders (shade.js, TABLE)
  #lists() { const t = this.u.uTable.value, D = t.image.data; ['uA', 'uB', 'uC', 'uP', 'uQ'].forEach((k, row) => this.u[k].value.forEach((q, i) => D.set([q.x, q.y, q.z, q.w], (row * shade.TABLE + i) * 4))); t.needsUpdate = true; }
  // ── the ground ──
  #paints() {
    const { uP, uQ, uG } = this.u, all = this.place.paints; all.slice(0, shade.PAINTS).forEach((p, i) => {
      const r = p.real ?? (p.extra ? this.look.earth?.[p.name] ?? EARTH_REAL[p.name] : null) ?? {}, g = GUESS.find(([re]) => re.test(p.name)), made = r.stuff ?? g?.[1] ?? 'plaster'; tone(r.colour ?? p.colour, r.colour ? { [r.colour]: r.colour } : this.look.colours, c); uP.value[i].set(c.r, c.g, c.b, number(made)); this.wants([number(made)]); if (r.bladeColour) c.set(r.bladeColour); uG.value[i].set(c.r, c.g, c.b); const s = r.steep ? all.findIndex((q) => q.name === r.steep) : -1;
      uQ.value[i].set(r.glow && !p.extra ? -r.glow : p.hot ? -4 : r.glow ? -r.glow : r.blades ?? (r.stuff ? 0 : g?.[2] ?? 0), r.wet ?? 0, s, (r.high ?? 0) + (r.layers ? 10 : 0));
    });
  }
  ground([i0, k0, i1, k1], all, edge, reach) {
    const { place: P, u } = this, H = this.host, { M, n, cell } = P, g = H.land.geometry, A = g.attributes.position.array, N = g.attributes.normal, B = N.array; u.uCell.value = cell; u.uCorner.value = M; this.reach = reach;
    if (u.uLand.value.image.width !== M) { u.uLand.value.dispose(); const t = u.uLand.value = new THREE.DataTexture(new Uint16Array(M * M * 4), M, M, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; }
    const D = u.uLand.value.image.data, set = (j, x, y, z) => { const l = hypot(x, y, z); B[j * 4] = x / l * 127; B[j * 4 + 1] = y / l * 127; B[j * 4 + 2] = z / l * 127; };
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const j = i * M + k, o = (k * M + i) * 4, x = i * cell - HALF, z = k * cell - HALF, y = P.H[j]; D[o] = half(reach > 90 || hypot(x - P.start.x, z - P.start.z) < reach ? P.P[j] : 0); D[o + 1] = half(y); D[o + 2] = half(P.W[j] / 255); set(j, (i > 0 ? P.H[j - M] : P.outside(x - cell, z)) - (i < n ? P.H[j + M] : P.outside(x + cell, z)), 2 * cell, (k > 0 ? P.H[j - 1] : P.outside(x, z - cell)) - (k < n ? P.H[j + 1] : P.outside(x, z + cell))); }
    if (this.grass) this.grass.visible = P.P.some((k) => u.uQ.value[k]?.x > 0);      // (29,000 triangles that a cave does not need. As soon as somebody paints a meadow they are there)
    u.uLand.value.needsUpdate = true; u.uMarks.value = H.marks ? 1 : 0;
    if (edge) for (let j = M * M; j < A.length / 3; j++) { const x = A[j * 3], z = A[j * 3 + 2], e = 0.6; set(j, P.outside(x - e, z) - P.outside(x + e, z), 2 * e, P.outside(x, z - e) - P.outside(x, z + e)); }
    if (all) this.#around(); if (!this.host.growing) this.#weave(); N.needsUpdate = true; this.stale = true;
  }
  #weave() { const { H, M, n } = this.place, g = this.host.land.geometry; this.rings ??= new Map(); if (!this.rings.has(M)) this.rings.set(M, g.index.array.slice(n * n * 6)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from([...weave(H, n), ...this.rings.get(M)]), 1)); }
  // the land outside, 150 m wide, one dot every 1.6 m
  #around() {
    const { place: P, u } = this, { world, p } = P, key = JSON.stringify([world.id, P.recipe, this.reach > 90]); if (key === this.known) return; this.known = key; const near = world.ground.paint, far = world.ground.far, D = new Uint16Array(FAR * FAR * 4);
    for (let i = 0; i < FAR; i++) for (let k = 0; k < FAR; k++) { const x = i / (FAR - 1) * 150 - 75, z = k / (FAR - 1) * 150 - 75, o = (k * FAR + i) * 4, out = max(Math.abs(x), Math.abs(z)) - HALF; if (out < -2.5) continue; const y = P.outside(x, z); D[o] = half(this.reach <= 90 ? 0 : out < 2.5 && near ? P.number(near(x, z, y, 0, p)) : far ? P.number(far(x, z, y, p)) : 0); D[o + 1] = half(y); }
    u.uFar.value.dispose(); const t = u.uFar.value = new THREE.DataTexture(D, FAR, FAR, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
  water(w, add) {
    if (w.real?.lava) return this.#lava(w, add); const L = { deep: '#0f3f47', shallow: '#4d8f86', murk: 0.9, dark: 0.8, waves: 1, foam: 0, sky: 1, flow: [0, 0], ...this.look.water, ...w.real }, [x, z, a, b] = w.area ?? [0, 0, 110, 110], g = new THREE.PlaneGeometry(a, b, min(40, Math.ceil(a / 1.5)), min(40, Math.ceil(b / 1.5))).rotateX(-Math.PI / 2);
    const own = { uWave: { value: (w.wave ?? 0.03) * 0.7 }, uShallow: { value: new THREE.Color(L.shallow) }, uDeep: { value: new THREE.Color(L.deep) }, uWater: { value: new THREE.Vector4(L.waves * 0.5, L.murk, L.dark, L.foam) }, see: { value: 1 }, uOpen: { value: L.sky }, uFlow: { value: new THREE.Vector2(...L.flow) } }, mat = shade.water(this.u, w, own); mat.uniforms = { see: own.see }; const o = add(new THREE.Mesh(g, mat), 'paths'); o.position.set(x, w.y ?? 0, z); o.receiveShadow = true; o.renderOrder = 1; o.userData.see = 1; if ((w.y ?? 0) >= this.u.uSea.value) { this.u.uSea.value = w.y ?? 0; this.u.uShore.value = L.sky; this.u.uPool.value.set(x, z, a / 2, b / 2); c.set(L.shallow); const top = max(c.r, c.g, c.b); this.u.uDrink.value.set(...(L.drink ?? [c.r, c.g, c.b].map((k) => 0.12 * L.dark + 0.9 * L.dark * (1 - k / top)))); }
  }
  // a sheet of glowing lava instead of water. real: { lava: strength of the glow, flow: [x, z] metres per second }. It throws its light on the land (→ #spill)
  #lava(w, add) {
    const [x, z, a, b] = w.area ?? [0, 0, 110, 110], own = { uFlow: { value: new THREE.Vector2(...(w.real.flow ?? [0.05, 0])) }, uHeat: { value: w.real.lava }, see: { value: 1 } }, mat = shade.lava(this.u, own); mat.uniforms = { see: own.see }; const o = add(new THREE.Mesh(new THREE.PlaneGeometry(a, b).rotateX(-Math.PI / 2), mat), 'paths'); o.position.set(x, w.y ?? 0, z); o.receiveShadow = true; o.renderOrder = 1; o.userData.see = 1;
  }

  // ── the things ──
  meshes(K, made, far, room) {
    const g = this.#bends(far ? made.far : made), cast = K.real?.shadow ?? K.shadow ?? K.stage === 'big', clear = K.real?.clear ?? K.clear, out = []; let first = null;
    if (g.body) { const fx = g.body.attributes.fx.array, kind = g.body.attributes.kind.array, r = number('room'), all = new Set(kind.filter((x, i) => i % 3 !== 1)), cut = fx.some((x, i) => i % 4 === 3 && x > 0), rooms = kind.some((x, i) => i % 3 === 0 && x === r), gems = kind.some((x, i) => i % 3 === 0 && x === number('crystal')), soft = K.real?.soft ?? 0, flow = K.real?.flow ?? 0; this.wants(all); const day = !!K.real?.day, spin = !!K.real?.spin, split = !!K.real?.split, either = kind.some((x, i) => i % 3 === 1 && x < 0), key = `thing ${cut} ${rooms} ${clear ?? 0} ${soft} ${flow} ${gems} ${spin} ${split} ${day} ${either}`; out.push(new THREE.InstancedMesh(g.body, this.mats[key] ??= shade.thing(this.u, { cut, rooms, clear, soft, flow, gems, spin, split, day, either }), room)); }
    if (g.leaves) { const M = new THREE.InstancedMesh(g.leaves, this.mats.leaf ??= shade.leaf(this.u), room); M.customDepthMaterial = this.leafDark; out.push(M); } if (!out.length) out.push(new THREE.InstancedMesh(new THREE.BufferGeometry(), this.mats.none ??= new THREE.MeshBasicMaterial(), room));
    out.forEach((M) => { if (first) { M.instanceMatrix = first.instanceMatrix; M.instanceColor = first.instanceColor; } else { first = M; M.setColorAt(0, c.set('#fff')); } M.userData.stage = K.stage; M.userData.cast = cast; M.castShadow = cast; M.receiveShadow = !clear; if (clear) M.renderOrder = K.real?.soft ? 4 : 2; const leafy = M.geometry === g.leaves; if (!clear && !K.move && (cast || K.stage !== 'light') && !(K.real?.dark === false)) Corners.mark(M, leafy ? 'leaves' : 'solid'); if (this.mirror && !leafy && !clear && K.stage !== 'paths' && K.stage !== 'small' && K.real?.mirror !== false) M.layers.enable(MIRROR); }); return out;
  }
  // a tree bends as a whole: nothing but bark (and fruit) with leaves on it, taller than 2 m. Marked in fx.w, which only walls use otherwise
  #bends(g) {
    if (!g.body || !g.leaves || g.bends !== undefined) return g; const L = g.leaves.attributes.position.array, k = g.body.attributes.kind.array, bark = ['bark', 'palmtrunk', 'skin'].map(number); let top = 0; for (let i = 1; i < L.length; i += 3) top = max(top, L[i]);
    g.bends = top > 2 && !k.some((x, i) => i % 3 === 0 && !bark.includes(x)); if (g.bends) for (const G of [g.body, g.leaves]) { const f = G.attributes.fx.array; for (let i = 3; i < f.length; i += 4) f[i] = -1; } return g;
  }
  /** a box is wood here and stone there: so each stretched thing carries its own material */
  made(b) {
    this.dark = true;
    const G = b.mesh.geometry; if (!G.attributes.position) return; let A = G.attributes.made; if (!A || A.count < b.room) { A = new THREE.InstancedBufferAttribute(new Float32Array(b.room).fill(-1), 1); G.setAttribute('made', A); }
    if (b.K.unit && b.K.stage !== 'light') { b.list.forEach((o, i) => { A.array[i] = madeOf(o, b.K, this.look); if (o.s[1] < 0.03 && EARTHY.has(A.array[i])) A.array[i] += 100; this.wants([A.array[i]]); /* a thin mat of earth, sand, leaves: its edge is torn */ }); A.needsUpdate = true; }
  }
  tone(o, K, out) {
    const T = K.real?.tints, i = T && o.colour ? (K.tints ?? []).indexOf(o.colour) : -1; if (i >= 0) out.set(T[i % T.length]); else if (o.colour) { if (K.real?.pure || K.stage === 'light') out.set(o.colour); else tone(o.colour, { ...this.look.colours, ...K.real?.colours }, out); } else out.set('#fff');
    return out.multiplyScalar(o.hand || !K.tints || K.unit ? 1 : 0.86 + 0.28 * o.dice);
  }

  // ── light ──
  light(k) {
    const H = this.host, a = this.air; if (!this.lit) { this.lit = true; const { light, air: s } = H.lightNow(); this.quiet(() => a.make(light, s)); H.scene.environment = a.env; this.u.uSunE.value.copy(a.sunE).multiplyScalar(1 / Math.PI); this.lamp = s.lamp ?? 0.25; this.u.uLamp.value = s.glow ?? 1.2; this.u.uFaint.value = s.faint ?? s.glow ?? 1.2; this.u.uLampRoom.value = s.rooms ?? 1; this.u.uSoft.value.set(...a.skyE.map((e) => e / Math.PI * 0.6)); H.scene.fog.near = 40; H.scene.fog.far = 900; }
    const I = max(a.sunE.x, a.sunE.y, a.sunE.z, 1e-4); H.sun.color.setRGB(a.sunE.x / I, a.sunE.y / I, a.sunE.z / I); H.sun.intensity = I * lerp(0.35, 1, k); if (H.sunDir.distanceToSquared(a.sunDir) > 1e-9) { H.sunDir.copy(a.sunDir); this.framed = null; H.dirty = true; } if (this.framed !== this.place) { this.framed = this.place; this.frame(); } H.scene.environmentIntensity = 1; this.renderer.toneMappingExposure = a.exposure; H.scene.fog.color.copy(a.far); this.u.uGlow.value = k;
  }
  quiet(f) { const R = this.renderer, r = R.render; R.render = R.plain; try { f(); } finally { R.render = r; } }
  grown(k) { if (this.grass) this.grass.material.userData.grow = k; this.growth = k; }

  // ── shadows ──
  cast(who) {
    for (const b of this.host.batches?.values() ?? []) for (const M of b.all) M.castShadow = who === 'him' ? false : M.userData.cast ?? M.castShadow; if (this.host.land) this.host.land.castShadow = who !== 'him' && !!this.place?.world.ground?.shadow;
    for (const p of this.view.people) { p.casts ??= [...p.limbs.values(), ...p.smooth].flatMap((g) => { const L = []; g.traverse((o) => { if (o.isMesh && o.castShadow) L.push(o); }); return L; }); for (const o of p.casts) o.castShadow = who !== 'place'; }
  }
  wide(on) { if (on) this.trace.stop(); this.frame(); this.host.dirty = true; }
  /** what the big shadow picture covers. From above: 48 m, also the land around. While he walks: just the 30 m and a little, turned so that it fits as tightly as the sun allows.
   *  That gives 1.5 to 1.9 cm per dot instead of 2.3 and costs nothing: it is still drawn once, for a frame that would follow him had to be drawn again and again, and shadows would appear in front of him */
  frame() {
    const H = this.host, sh = H.sun.shadow, k = sh.camera, D = H.sunDir; if (!this.place) return; k.up.set(0, 1, 0); sh.bias = -0.0005; sh.normalBias = 0.05; let box = [-24, 24, -24, 24], z = [1, 120];
    if (H.walking) {
      const P = this.place, x0 = new THREE.Vector3(D.z, 0, -D.x).normalize(), y0 = new THREE.Vector3().crossVectors(D, x0), pts = []; let lo = 0, hi = 0; if (P.world.ground) for (const h of P.H) { if (h < lo) lo = h; if (h > hi) hi = h; } else { lo = -3; for (const o of P.things) if (Math.abs(o.x) < HALF && Math.abs(o.z) < HALF && o.stage !== 'light' && o.top < 8) hi = max(hi, o.top); }
      for (const x of [-16.5, 16.5]) for (const y of [lo, hi + 2]) for (const z of [-16.5, 16.5]) { v.set(x, y, z); pts.push([v.dot(x0), v.dot(y0)]); }
      let best = null; for (let t = 0; t < Math.PI / 2; t += 0.02) { const a = Math.cos(t), b = Math.sin(t), q = [1e9, -1e9, 1e9, -1e9]; for (const [x, y] of pts) { const u = x * a + y * b, w = y * a - x * b; q[0] = min(q[0], u); q[1] = max(q[1], u); q[2] = min(q[2], w); q[3] = max(q[3], w); } const wide = max(q[1] - q[0], q[3] - q[2]); if (!best || wide < best[0]) best = [wide, q, a, b]; }
      const [wide, q, a, b] = best; box = q; k.up.copy(y0).multiplyScalar(a).addScaledVector(x0, -b); z = [15, 105]; sh.bias = -0.00035; sh.normalBias = 0.035; this.dotSize = wide / sh.mapSize.x;
    } else this.dotSize = 48 / sh.mapSize.x;
    Object.assign(k, { left: box[0], right: box[1], bottom: box[2], top: box[3], near: z[0], far: z[1] }); k.updateProjectionMatrix();
  }

  // ── every picture ──
  before(camera) {
    this.renderer.info.autoReset = false; this.renderer.info.reset();       // (the counter in the corner shall count everything, also the mirror and the passes of the glow)
    const H = this.host, F = H.u.uFocus.value, walking = H.walking, R = this.renderer, a = this.air, u = this.u; H.sun.target.position.set(0, 0, 0); H.sun.position.copy(a.sunDir).multiplyScalar(60);
    if (walking) { const p = this.view.focus; this.him.target.position.copy(p).y -= 0.4; this.him.position.copy(this.him.target.position).addScaledVector(a.sunDir, 7); }
    this.him.shadow.autoUpdate = walking || H.dirty; this.him.shadow.intensity = walking ? 1 : 0; H.sun.shadow.needsUpdate = H.dirty && !(walking && (this.beat = (this.beat ?? 0) + 1) % 2); R.shadowMap.needsUpdate = H.dirty || walking; if (H.sun.shadow.needsUpdate || !walking) H.dirty = false;
    a.dome.position.set(camera.position.x, 0, camera.position.z); a.mat.uniforms.uTime.value = H.t; u.uLook.value.set(camera.position.x - F.x, camera.position.z - F.z).normalize(); u.uHazeBack.value = walking ? 0 : 0.8 * camera.position.distanceTo(F);
    const hole = walking ? 1 : 0; for (const k in this.mats) { const m = this.mats[k]; if (!/^(thing|leaf)/.test(k)) continue; if (!!m.defines.HOLE !== !!hole) { if (!m.transparent) shade.sieve(m, k === 'leaf' || hole); if (hole) m.defines.HOLE = 1; else delete m.defines.HOLE; m.needsUpdate = true; } }
    const P = walking ? this.view.people[0] : null, B = u.uBody.value; if (P) { let i = 0; for (const [part, g] of P.limbs) if (/^foot|^pelvis/.test(part.name)) { v.copy(g.position); if (part.name === 'pelvis') B[2].set(v.x, v.y - 0.1, v.z, 0.26); else B[i++].set(v.x, v.y, v.z, 0.12); } if (!P.sunny) { P.sunny = true; for (const p of this.view.people) for (const o of [...p.limbs.values(), ...p.smooth]) o.traverse((m) => { for (const t of [m.material].flat()) if (t?.isMeshStandardMaterial) shade.person(t, u); }); } } else for (const b of B) b.y = -99;
    if (this.grass) { const U = this.uniforms(this.grass.material), over = !walking && H.view.camera.position.distanceTo(F) > 14, s = over ? SIZE * 1.05 / this.side : 0.15; if (U) { U.uStep.value = s; U.uSide.value = this.side; U.uTall.value = this.tall * (over ? 1.25 : 1); U.uGrow.value = H.growing ? this.growth ?? 0 : 1; if (over) U.uMid.value.set(0, 0); else { v.set(F.x - camera.position.x, 0, F.z - camera.position.z).normalize(); U.uMid.value.set(F.x + v.x * 2.6, F.z + v.z * 2.6); } } }
    this.#fetch(); if (this.stale) { this.stale = false; this.quiet(() => this.corners.make(H.scene, !this.place.world.ground, R.plain)); }
    if (this.dark && !H.growing) { this.dark = false; this.#spill(); }
    if (this.mirror) this.#mirror(camera);
  }
  // materials that are drawn only when somebody uses them (stuff.js, need)
  wants(numbers) { for (const n of numbers) if (n >= 0) this.want.add(LAYER[n % 100]); }
  #fetch() { if (!this.want.size) return; const S = stuff(this.renderer, this.level.side); if (S.need([...this.want])) { this.u.uC.value = table(S.mean).C; this.#lists(); } this.want.clear(); }
  uniforms(m) { return (m.own ??= m.userData.u); }
  // how much light the shining things throw on every spot of the ground: 48 × 48 dots, worked out on the processor when the place is made (one lamp more costs 2304 small sums)
  #spill() {
    const n = 48, E = new Float32Array(n * n * 3), lamp = this.u.uLamp.value, many = this.host.lightNow().air.spill ?? 6, m = new THREE.Matrix4(); let any = 0;
    const throwLight = (px, py, pz, r, gr, bl) => { const g = this.place.height(clamp(px, -HALF, HALF), clamp(pz, -HALF, HALF)), up = max(0.4, min(py - g, 6)); any += gr; for (let z = 0, i = 0; z < n; z++) { const dz = (z + 0.5) / n * 34 - 17 - pz; for (let x = 0; x < n; x++, i += 3) { const dx = (x + 0.5) / n * 34 - 17 - px, q = dx * dx + dz * dz + up * up, w = up / (q * Math.sqrt(q) + 0.6); E[i] += r * w; E[i + 1] += gr * w; E[i + 2] += bl * w; } } };
    for (const w of [this.place.water ?? []].flat()) if (w.real?.lava && this.place.world.ground) for (let x = -16; x <= 16; x += 2) for (let z = -16; z <= 16; z += 2) if (this.place.height(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)) < w.y - 0.05) { const k = w.real.lava * (w.real.throws ?? 0.5); throwLight(x, w.y + 1.2, z, k, 0.2 * k, 0.02 * k); }
    for (const b of this.host.batches.values()) { const L = b.list.length && this.host.shape(b.list[0].kind)[b.list[0].v].real.lamps; if (!L?.length || b.K.real?.spill === false) continue; const S = many * (b.K.real?.day ? this.u.uFaint.value : lamp); for (const o of b.list) { this.host.matrix(o, m); const t = this.tone(o, b.K, c); for (const l of L) {
      v.set(l.x, l.y, l.z).applyMatrix4(m); if (Math.abs(v.x) > 24 || Math.abs(v.z) > 24) continue; const k = b.K.unit ? o.s[0] * o.s[1] + o.s[1] * o.s[2] : o.size ** 2; throwLight(v.x, v.y, v.z, ...[0, 1, 2].map((i) => l.light[i] * (l.tint ? [t.r, t.g, t.b][i] : 1) * k * S / 4)); } } }
    const D = new Uint16Array(n * n * 4); if (any) for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) D[i * 4 + k] = half(min(E[i * 3 + k], 60)); const t = this.u.uSpill.value; if (t.image.width === n) { t.image.data.set(D); t.needsUpdate = true; } else { t.dispose(); const T = this.u.uSpill.value = new THREE.DataTexture(D, n, n, THREE.RGBAFormat, THREE.HalfFloatType); T.minFilter = T.magFilter = THREE.LinearFilter; T.needsUpdate = true; }
  }
  // the street upside down, seen by the same eye: a small picture that the wet ground looks into
  #mirror(camera) {
    const R = this.renderer, H = this.host, s = R.getDrawingBufferSize(this.u.uScreen.value), w = Math.round(s.x * this.level.mirror), h = Math.round(s.y * this.level.mirror), T = this.mirror; if (T.width !== w || T.height !== h) T.setSize(w, h);
    const mask = camera.layers.mask, need = R.shadowMap.needsUpdate, old = R.getRenderTarget(), clear = R.getClearColor(c).getHex(), alpha = R.getClearAlpha(); R.shadowMap.needsUpdate = false; H.root.scale.y = -1; H.root.updateMatrixWorld(true); camera.layers.set(MIRROR); H.scene.overrideMaterial = this.mirrorMat; R.setClearColor(0, 0); R.setRenderTarget(T); R.clear(); R.plain(H.scene, camera);
    R.setRenderTarget(old); R.setClearColor(clear, alpha); H.scene.overrideMaterial = null; camera.layers.mask = mask; H.root.scale.y = 1; H.root.updateMatrixWorld(true); R.shadowMap.needsUpdate = need;
  }
  render(scene, camera) { if (this.glow) this.glow.render(this.renderer.plain, scene, camera, this.host.t); else this.renderer.plain(scene, camera); this.renderer.info.autoReset = true; }
}
export { STUFF };
