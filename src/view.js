// ─────────────────────────────────────────────────────────────────────────────
// view.js — Three.js side. It only ever READS physics.
//
// Every rigid body has one THREE.Group. Once per frame the group copies the body's position and
// rotation, blended between the last two physics steps so motion stays smooth at any refresh rate.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SIZE, BONES } from './config.js';
import { makeSkin } from './skin.js';

export const INK = '#26232b', CORAL = '#d9573f', SAND = '#edc9a0', TEAL = '#1f6f78', CREAM = '#fff3df', MUSTARD = '#f3b229';
const COLORS = { a: CORAL, b: SAND, c: TEAL, d: CREAM, e: MUSTARD, k: INK };
const RELAXED = new THREE.Color('#5d2a33'), TENSE = new THREE.Color('#ff4a2a'), BONE = new THREE.MeshStandardMaterial({ color: '#fff3df', roughness: 0.7, flatShading: true });
const mats = {};
const mat = (hex) => (mats[hex] ??= new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, metalness: 0, flatShading: true }));
const v = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

// A BoxGeometry whose top and bottom faces have different sizes: low-poly limbs with a bit of anatomy
function taper(w0, d0, w1, d1, h, shiftTop = 0) {
  const g = new THREE.BoxGeometry(1, h, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0;
    p.setX(i, p.getX(i) * (top ? w1 : w0)); p.setZ(i, p.getZ(i) * (top ? d1 : d0) + (top ? shiftTop : 0));
  }
  g.computeVertexNormals();
  return g;
}

function addPart(group, geometry, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; group.add(m);
  return m;
}
const part = addPart, ball = (r) => new THREE.IcosahedronGeometry(r, 1);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class View {
  constructor(canvas, small) {
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    const S = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 260);
    this.yaw = Math.PI + 0.55; this.pitch = 0.26; this.dist = 4.7; this.focus = new THREE.Vector3(0, 1, 0); this.zoom = 0;

    // late-afternoon light
    S.fog = new THREE.Fog('#ffdfb3', 45, 170);
    const sky = new THREE.SphereGeometry(200, 24, 24), col = [], stops = ['#ffdfb3', '#cfe3d3', '#6fbcc4', '#3f9aa8'].map((h) => new THREE.Color(h)), c = new THREE.Color();
    for (let i = 0; i < sky.attributes.position.count; i++) { const t = THREE.MathUtils.clamp(sky.attributes.position.getY(i) / 150, 0, 0.999) * 3, n = Math.floor(t); c.copy(stops[n]).lerp(stops[n + 1], t - n); col.push(c.r, c.g, c.b); }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.sky = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })); S.add(this.sky);
    S.add(new THREE.HemisphereLight('#e9f3f4', '#e79a78', 2.3));
    const sun = this.sun = new THREE.DirectionalLight('#fff0d2', 2.3);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
    S.add(sun, sun.target);
    this.people = [];
    this.#puffPool(); this.#xray();
  }

  easeOff() {
    const r = this.renderer.getPixelRatio(); if (r <= 0.9) return;
    this.renderer.setPixelRatio(Math.max(0.85, r * 0.82)); this.resize(this.w, this.h);
  }
  resize(w, h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 62 : 50; this.camera.updateProjectionMatrix(); }

  // ── the character ───────────────────────────────────────────────────────────
  addCharacter(ch, { left = TEAL, right = MUSTARD, body = CREAM, dark = INK, badge = CORAL, number = '07' } = {}) {
    const rig = ch.rig, person = { ch, limbs: new Map(), gun: null, skin: {}, bones: [], blocks: [], smooth: [], feel: { effort: 0, close: { L: 0, R: 0 }, gaze: null, feet: { L: { down: false, floor: 0 }, R: { down: false, floor: 0 } } } }, L = left, Rr = right, W = body, INK = dark;
    const part = (g, geo, hex, x = 0, y = 0, z = 0) => { const m = addPart(g, geo, hex, x, y, z); m.material = person.skin[hex] ??= mat(hex).clone(); person.blocks.push(m); return m; };
    this.people.push(person);
    for (const p of rig.parts) {
      const g = new THREE.Group(), [hx, hy, hz] = p.half, w = hx * 2, h = hy * 2, d = hz * 2;
      const side = p.name.endsWith('L') ? L : p.name.endsWith('R') ? Rr : W, base = p.name.replace(/[LR]$/, '');
      if (base === 'pelvis') part(g, taper(w * 0.92, d * 1.0, w * 0.86, d * 0.9, h * 1.05), INK);
      if (base === 'abdomen') part(g, taper(w * 0.92, d * 0.92, w * 0.98, d * 0.95, h * 1.15), INK);
      if (base === 'chest') {
        part(g, taper(w * 0.78, d * 0.92, w * 1.0, d * 1.02, h), W);
        part(g, taper(0.10, 0.10, 0.09, 0.09, 0.10), INK, 0, hy + 0.03, 0);
        person.skin.front = this.#badge(person, g, 0, 0.02, hz * 0.985, number, badge);
        person.skin.back = this.#badge(person, g, 0, 0.02, -hz * 0.985, number, badge, true);
      }
      if (base === 'head') {
        part(g, taper(w * 0.84, d * 0.86, w * 1.0, d * 1.0, h, 0.005), W);
        for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(0.030, 0.042, 0.012), INK, s * 0.045, 0.012, hz * 0.96);
        person.skin.markL = this.#marker(person, g, hx * 0.95, 0.0, 0, 1); person.skin.markR = this.#marker(person, g, -hx * 0.95, 0.0, 0, -1);
        part(g, taper(w * 1.02, d * 1.03, w * 0.9, d * 0.92, 0.045, 0.004), INK, 0, hy - 0.012, 0);
      }
      if (base === 'upperArm') { part(g, taper(w * 0.82, d * 0.82, w * 1.08, d * 1.08, h * 0.92), side); part(g, ball(0.068), INK, 0, 0.13, 0); }
      if (base === 'forearm') {
        part(g, taper(w * 0.72, d * 0.72, w * 1.02, d * 1.05, h * 0.70), side, 0, hy * 0.26, 0);
        part(g, ball(0.049), INK, 0, 0.165, 0);
        if (!rig.byName['hand' + p.name.slice(-1)]) part(g, taper(0.055, 0.075, 0.07, 0.085, 0.10), W, 0, -hy * 0.72, 0.004);
        if (p.name === 'forearmR') person.gun = this.#gun(g, hy);
      }
      if (base === 'hand') part(g, taper(w * 0.9, d * 0.8, w, d, h), W);      // (only when the physics body has hands of its own)
      if (base === 'thigh') { part(g, taper(w * 0.72, d * 0.74, w * 1.04, d * 1.06, h * 0.96), side); part(g, ball(0.074), INK, 0, -0.215, 0.004); }
      if (base === 'shin') { part(g, taper(w * 0.66, d * 0.66, w * 1.08, d * 1.12, h * 0.90), side, 0, 0.0, 0); part(g, ball(0.046), INK, 0, -0.205, 0); }
      if (base === 'foot') {
        const shoe = new THREE.BoxGeometry(w * 1.05, h * 0.78, d, 1, 1, 2), P = shoe.attributes.position;
        for (let i = 0; i < P.count; i++) if (P.getY(i) > 0 && P.getZ(i) > 0.05) P.setY(i, P.getY(i) - 0.030); else if (P.getY(i) > 0 && P.getZ(i) < -0.05) P.setY(i, P.getY(i) + 0.012);
        shoe.computeVertexNormals(); part(g, shoe, INK, 0, 0.012, 0); part(g, new THREE.BoxGeometry(w * 1.1, 0.018, d * 1.02), side, 0, -hy + 0.009, 0);
      }
      const bone = new THREE.Mesh(new THREE.BoxGeometry(w * (base === 'foot' ? 0.4 : 0.24), h * 0.96, d * (base === 'foot' ? 0.8 : 0.24)), BONE); bone.visible = false; g.add(bone); person.bones.push(bone);
      if (p.anchorC) { const knob = new THREE.Mesh(ball(base === 'head' || p.name.startsWith('fore') ? 0.024 : 0.032), BONE); knob.position.copy(p.anchorC); knob.visible = false; g.add(knob); person.bones.push(knob); }
      this.scene.add(g); person.limbs.set(p, g);
    }
    const smooth = (key, hex, roughness = 0.62) => (person.skin['smooth ' + key] = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0 }));
    const skin = makeSkin(rig, [smooth('body', W), smooth('left', L), smooth('right', Rr), smooth('joints', INK, 0.7)]);
    person.solver = skin.bones; person.frames = [...person.limbs.values()];
    person.smooth.push(skin.mesh, skin.badge(1, person.skin.front), skin.badge(-1, person.skin.back));      // the numbers bend with the chest they lie on
    this.scene.add(...person.smooth); this.setSmooth(this.smooth ?? true);
    this.#muscles(person);
    return person;
  }

  // one smooth body, or the plain blocks the physics is made of
  setSmooth(on) { this.smooth = on; for (const p of this.people) { for (const m of p.blocks) m.visible = !on; for (const m of p.smooth) m.visible = on; p.gun.position.set(on ? 0.037 : 0, on ? -0.053 : 0, on ? -0.038 : 0); } }   // the smooth hand holds the gun in its palm

  // Tell the drawn bones how he feels: out of breath, hands loose or busy, what he looks at, which sole is on the floor.
  // An action that wants its own fingers sets `ch.hands = { L: { close }, R: { close } }` (0 open … 1 fist, or five numbers).
  #pose(person, dt) {
    const { ch, feel: F } = person, H = BONES.hand, v = ch.balance.vel, fast = Math.min(1, Math.hypot(v.x, v.z) / 4.8), catching = ch.mode === 'fall' || ch.mode === 'vault', aim = !!ch.aim && ch.mode !== 'fall';
    const mix = THREE.MathUtils.lerp, loose = catching ? H.open : mix(mix(H.rest, H.run, Math.min(1, fast * 1.5)), H.fist, ch.gait.running ? THREE.MathUtils.smoothstep(fast * 4.8, H.fistFrom[0], H.fistFrom[1]) : 0);
    F.effort = ch.mode === 'fall' ? 0.6 : fast; F.gaze = aim ? null : ch.rest.gaze;
    F.close.L = ch.hands?.L?.close ?? (aim ? H.steady : loose); F.close.R = ch.hands?.R?.close ?? (aim ? H.gun : loose);
    F.wrist = { L: ch.hands?.L?.wrist, R: ch.hands?.R?.wrist };
    ch.gait.legs.forEach((L, i) => {
      const f = F.feet[i ? 'R' : 'L']; f.down = L.touch && ch.mode !== 'fall';
      f.floor = Math.abs(ch.ahead.slope) > 0.08 ? -Math.atan(ch.ahead.slope) : 0;      // walking down a ramp the whole foot points down, that is no raised heel
    });
    const from = this.bonesTime === undefined ? 0 : performance.now();       // (only measured with ?perf=1)
    person.solver.update(dt, person.frames, F);
    if (from) this.bonesTime += performance.now() - from;
  }

  // One spindle per named muscle, stretched between its two bones every frame. Brighter and thicker = pulling harder.
  #muscles(person) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 6), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const r = 0.28 + 0.72 * Math.sin(Math.PI * (P.getY(i) + 0.5)) ** 0.8; P.setX(i, P.getX(i) * r); P.setZ(i, P.getZ(i) * r); }
    geo.computeVertexNormals();
    const list = person.ch.muscles.strands.list, m = person.muscles = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.55, flatShading: true }), list.length);
    m.frustumCulled = false; m.visible = false; list.forEach((s, i) => m.setColorAt(i, RELAXED)); this.scene.add(m);
  }
  #flex({ ch, limbs, muscles }) {
    const M = this._m2 ??= new THREE.Matrix4(), a = this._a ??= new THREE.Vector3(), z = this._z ??= new THREE.Vector3(), d = this._d ??= new THREE.Vector3(), s3 = this._s ??= new THREE.Vector3(), tint = this._c ??= new THREE.Color();
    ch.muscles.strands.list.forEach((s, i) => {
      const U = limbs.get(s.upper), L = limbs.get(s.lower), k = Math.min(1, (s.pull / s.limit) * 1.6);
      a.copy(s.a).applyQuaternion(U.quaternion).add(U.position); z.copy(s.b).applyQuaternion(L.quaternion).add(L.position);
      const len = d.copy(z).sub(a).length(), r = (0.016 + 0.014 * k + 0.014 * THREE.MathUtils.clamp(s.rest / len - 1, 0, 1)) * s.size;
      muscles.setMatrixAt(i, M.compose(a.add(z).multiplyScalar(0.5), q.setFromUnitVectors(UP, d.multiplyScalar(1 / len)), s3.set(r, len, r)));
      muscles.setColorAt(i, tint.copy(RELAXED).lerp(TENSE, k));
    });
    muscles.instanceMatrix.needsUpdate = true; muscles.instanceColor.needsUpdate = true;
  }

  // x-ray: see through the skin to bones and muscles, and mark what the balance system is thinking
  setXray(on) {
    this.x.visible = on;
    for (const p of this.people) {
      p.muscles.visible = on; for (const o of p.bones) o.visible = on;
      for (const k in p.skin) { const m = p.skin[k]; m.transparent = on || k.startsWith('mark'); m.opacity = on ? 0.20 : 1; m.depthWrite = !on; m.needsUpdate = true; }
    }
  }

  #badge(person, g, x, y, z, text, color, back) {
    const t = canvasTexture(128, 128, (c, w) => { c.fillStyle = color; c.fillRect(0, 0, w, w); c.fillStyle = CREAM; c.font = '700 92px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, w / 2 + 6); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    m.position.set(x, y, z + (back ? -0.004 : 0.004)); if (back) m.rotation.y = Math.PI; m.rotation.x = back ? 0.03 : -0.03; g.add(m); person.blocks.push(m);
    return m.material;
  }
  // the quartered disc crash labs film to measure motion
  #marker(person, g, x, y, z, side) {
    this.markTex ??= canvasTexture(64, 64, (c) => { for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? INK : MUSTARD; c.beginPath(); c.moveTo(32, 32); c.arc(32, 32, 31, i * Math.PI / 2, (i + 1) * Math.PI / 2); c.fill(); } });
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), new THREE.MeshStandardMaterial({ map: this.markTex, transparent: true, roughness: 0.8 }));
    m.position.set(x + side * 0.004, y, z); m.rotation.y = side * Math.PI / 2; g.add(m); person.blocks.push(m);
    return m.material;
  }
  #gun(g, hy) {
    const G = new THREE.Group();
    part(G, new THREE.BoxGeometry(0.036, 0.20, 0.050), INK, 0, -hy - 0.055, 0.045);
    part(G, new THREE.BoxGeometry(0.034, 0.055, 0.10), INK, 0, -hy + 0.045, 0.0);
    part(G, new THREE.BoxGeometry(0.040, 0.06, 0.018), CORAL, 0, -hy - 0.02, 0.074);
    G.visible = false; g.add(G);
    return G;
  }

  // ── the yard ────────────────────────────────────────────────────────────────
  addLevel(level) {
    const S = this.scene, { X0, X1, Z0, Z1 } = level.bounds;
    const flat = (geo, hex, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95 })); m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, y, z); m.receiveShadow = true; S.add(m); return m; };
    flat(new THREE.CircleGeometry(190, 40), '#e7bd8f', 0, -0.03, 15);
    flat(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), CORAL, (X0 + X1) / 2, 0, (Z0 + Z1) / 2);
    // painted court: big plain shapes, cream lines
    flat(new THREE.CircleGeometry(4.6, 40), SAND, 0, 0.004, 0); flat(new THREE.RingGeometry(4.5, 4.62, 48), CREAM, 0, 0.006, 0); flat(new THREE.RingGeometry(1.1, 1.18, 40), CREAM, 0, 0.008, 0);
    flat(new THREE.PlaneGeometry(6, 19), TEAL, 9, 0.004, 9.5); flat(new THREE.PlaneGeometry(6.4, 30), '#c64b35', 0, 0.003, 19); flat(new THREE.PlaneGeometry(6.4, 28), '#c64b35', -15, 0.003, 17);
    flat(new THREE.CircleGeometry(7.5, 40, 0, Math.PI / 2), SAND, X0 + 0.2, 0.005, Z1 - 0.2); flat(new THREE.CircleGeometry(6, 40, Math.PI, Math.PI / 2), TEAL, X1 - 0.2, 0.005, Z0 + 0.2, Math.PI);
    for (const x of [-3.2, 3.2, -18.2, -11.8]) flat(new THREE.PlaneGeometry(0.08, x < -5 ? 28 : 30), CREAM, x, 0.007, x < -5 ? 17 : 19);
    this.gates = level.stations.map((s) => flat(new THREE.PlaneGeometry(s.w, s.d * 0.35), CREAM, s.x, 0.009, s.z));
    for (const s of level.signs) this.#sign(s);

    const cube = new THREE.BoxGeometry(1, 1, 1), byColor = {};
    for (const s of level.solids) (byColor[s.color] ??= []).push(s);
    for (const c in byColor) { // one draw call per colour
      const I = new THREE.InstancedMesh(cube, mat(COLORS[c]), byColor[c].length), m = new THREE.Matrix4();
      byColor[c].forEach((s, i) => I.setMatrixAt(i, m.compose(v.set(...s.p), s.q ? q.set(...s.q) : q.identity(), new THREE.Vector3(...s.s))));
      I.castShadow = I.receiveShadow = true; S.add(I);
    }
    this.movers = [];
    for (const s of level.props) {
      const m = new THREE.Mesh(s.r ? new THREE.IcosahedronGeometry(s.r, 2) : new THREE.BoxGeometry(...s.s), mat(COLORS[s.color]));
      m.castShadow = m.receiveShadow = true; S.add(m); this.movers.push([s.body, m]);
    }
    for (const s of level.swings) {
      const g = new THREE.Group(), r = s.r;
      part(g, new THREE.CylinderGeometry(r, r * 0.92, s.h, 10), CORAL); part(g, new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.10, 10), CREAM, 0, 0.18, 0); part(g, new THREE.CylinderGeometry(r * 0.2, r * 0.9, 0.16, 10), INK, 0, s.h / 2 + 0.07, 0);
      part(g, new THREE.BoxGeometry(0.03, s.len - s.h / 2, 0.03), INK, 0, (s.len + s.h / 2) / 2, 0);
      S.add(g); this.movers.push([s.body, g]);
    }
    for (const s of level.sweepers) {
      const g = new THREE.Group(), n = 6, w = s.len / n;
      part(g, new THREE.CylinderGeometry(0.16, 0.2, 0.9, 10), INK, 0, 0.45, 0); part(g, new THREE.CylinderGeometry(0.17, 0.17, 0.1, 10), MUSTARD, 0, 0.82, 0);
      for (const side of [-1, 1]) for (let i = 0; i < n; i++) part(g, new THREE.BoxGeometry(w, s.thick, s.thick), i % 2 ? MUSTARD : INK, side * (i + 0.5) * w, s.h, 0);
      flat(new THREE.CircleGeometry(s.len + 0.35, 40), SAND, s.p[0], 0.005, s.p[2]); flat(new THREE.RingGeometry(s.len + 0.25, s.len + 0.35, 48), CREAM, s.p[0], 0.007, s.p[2]);
      S.add(g); this.movers.push([s.body, g]);
    }
    const face = canvasTexture(128, 160, (c, w, h) => { c.fillStyle = CREAM; c.fillRect(0, 0, w, h); [[52, CORAL], [38, CREAM], [24, CORAL], [9, CREAM]].forEach(([r, f]) => { c.fillStyle = f; c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.fill(); }); });
    for (const t of level.targets) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.06), [mat(INK), mat(INK), mat(INK), mat(INK), mat(INK), new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 })]);
      m.castShadow = true; S.add(m); this.movers.push([t.body, m]);
      const post = part(new THREE.Group(), new THREE.BoxGeometry(0.07, t.h - 0.42, 0.07), INK); post.position.set(t.p[0], (t.h - 0.42) / 2, t.p[2]); S.add(post);
    }
    this.#scenery(X0, X1, Z0, Z1);
  }

  #sign({ text, x, z, size, turn }) {
    const t = canvasTexture(512, 160, (c, w, h) => { c.fillStyle = CREAM; c.font = '800 168px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 10, w - 12); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4 * size, 1.06 * size), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.95, depthWrite: false }));
    m.rotation.set(-Math.PI / 2, 0, Math.PI + turn * Math.PI / 180); m.position.set(x, 0.012, z); m.receiveShadow = true; this.scene.add(m);
  }

  #scenery(X0, X1, Z0, Z1) {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const crown = new THREE.IcosahedronGeometry(1, 0), trunk = new THREE.CylinderGeometry(0.12, 0.18, 1, 5), N = 46, m = new THREE.Matrix4();
    const A = new THREE.InstancedMesh(crown, mat('#2c7f6f'), N), B = new THREE.InstancedMesh(trunk, mat('#7a4a3a'), N);
    for (let i = 0; i < N; i++) {
      const a = rnd() * 6.283, r = 34 + rnd() * 46, x = -3 + Math.cos(a) * r, z = 16 + Math.sin(a) * r * 1.05, h = 2.2 + rnd() * 3.4;
      A.setMatrixAt(i, m.compose(v.set(x, h * 0.95, z), q.setFromAxisAngle(UP, rnd() * 6), new THREE.Vector3(h * 0.42, h * 0.62, h * 0.42)));
      B.setMatrixAt(i, m.compose(v.set(x, h * 0.25, z), q.identity(), new THREE.Vector3(1.2, h * 0.5, 1.2)));
      A.setColorAt(i, new THREE.Color().setHSL(0.46 + rnd() * 0.05, 0.42, 0.26 + rnd() * 0.16));
    }
    A.castShadow = false; this.scene.add(A, B);
    // a ring of low mesas and ridges on the horizon
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * 6.283 + rnd() * 0.25, r = 118 + rnd() * 40, w = 26 + rnd() * 26, h = 9 + rnd() * 15, g = new THREE.CylinderGeometry(w * (0.25 + rnd() * 0.4), w, h, 7, 2), P = g.attributes.position;
      const shift = [0, 1, 2].map(() => rnd() * 4 - 2);
      for (let k = 0; k < P.count; k++) { const lvl = Math.round((P.getY(k) / h + 0.5) * 2); P.setX(k, P.getX(k) * (1 + 0.12 * Math.sin(P.getZ(k) + lvl)) + shift[lvl]); }
      const o = new THREE.Mesh(g, mat(['#cf8a68', '#c27a5e', '#dba07a'][i % 3])); o.position.set(-3 + Math.cos(a) * r, h / 2 - 0.5, 16 + Math.sin(a) * r); o.rotation.y = rnd() * 6; this.scene.add(o);
    }
    // bleachers along one side
    for (let i = 0; i < 4; i++) { const b = part(new THREE.Group(), new THREE.BoxGeometry(1.1, 0.5 * (i + 1), 22), [CREAM, TEAL, SAND, CREAM][i]); b.position.set(X1 + 1.6 + i * 1.1, 0.25 * (i + 1), 14); this.scene.add(b); }
  }

  // ── x-ray: what the brain sees ──────────────────────────────────────────────
  #xray() {
    let order = 5; const G = this.x = new THREE.Group(), flat = (geo, hex, o = 0.9) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: o, depthTest: false, fog: false })); m.renderOrder = ++order; G.add(m); return m; };
    G.stem = flat(new THREE.BoxGeometry(0.010, 1, 0.010), CREAM, 0.8);
    G.com = new THREE.Group(); G.com.add(flat(new THREE.SphereGeometry(0.062, 14, 10), INK), flat(new THREE.SphereGeometry(0.046, 14, 10), CREAM)); G.add(G.com);
    G.icp = new THREE.Group(); G.icp.add(flat(new THREE.CircleGeometry(0.095, 24), INK), flat(new THREE.CircleGeometry(0.075, 24), MUSTARD)); G.icp.rotation.x = -Math.PI / 2; G.add(G.icp);
    G.feet = [0, 1].map(() => { const m = flat(new THREE.RingGeometry(0.085, 0.115, 24), INK, 0.95); m.rotation.x = -Math.PI / 2; return m; });
    G.push = [0, 1].map(() => flat(new THREE.CylinderGeometry(0.014, 0.024, 1, 6), '#35b9a9', 0.95));
    G.hull = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3)), new THREE.LineBasicMaterial({ color: '#145e56', depthTest: false, transparent: true, fog: false })); G.hull.renderOrder = 5; G.hull.frustumCulled = false; G.add(G.hull);
    G.visible = false; this.scene.add(G);
  }
  updateXray(ch) {
    const G = this.x; if (!G.visible) return;
    const { balance: B, gait } = ch, y = ch.groundY + 0.02;
    G.com.position.copy(B.com); G.stem.position.set(B.com.x, (B.com.y + y) / 2, B.com.z); G.stem.scale.y = Math.max(0.01, B.com.y - y);
    G.icp.position.set(B.icp.x, y + 0.01, B.icp.z);
    gait.legs.forEach((L, i) => {
      G.feet[i].visible = L.state === 'swing' && L.aimed && ch.mode === 'walk'; G.feet[i].position.set(L.target.x, L.target.y - SIZE.ANKLE_H + 0.02, L.target.z);
      let F = v.set(0, 0, 0), c = new THREE.Vector3(), n = 0; for (const s of L.sole) { F.add(s.f); c.addScaledVector(s.p, s.f.y); n += s.f.y; }
      const A = G.push[i]; A.visible = n > 30 && ch.mode !== 'fall';
      if (A.visible) { const len = F.length() / 900; c.multiplyScalar(1 / n); F.normalize(); A.quaternion.setFromUnitVectors(UP, F); A.scale.set(1, len, 1); A.position.copy(c).addScaledVector(F, len / 2); }
    });
    const P = G.hull.geometry.attributes.position, H = B.hull; let k = 0;
    for (const h of H.slice(0, 15)) P.setXYZ(k++, h.x, y, h.z);
    G.hull.geometry.setDrawRange(0, k); P.needsUpdate = true; G.hull.visible = k > 2 && ch.mode !== 'fall';
  }

  // ── dust and tracers ────────────────────────────────────────────────────────
  #puffPool() {
    const N = 48; this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#ffe2c4', flatShading: true, transparent: true, opacity: 0.75 }), N);
    this.puffs.frustumCulled = false; this.puff = Array.from({ length: N }, () => ({ t: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); this.pi = 0; this.scene.add(this.puffs);
    this.tracer = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 1), new THREE.MeshBasicMaterial({ color: CREAM, transparent: true })); m.visible = false; this.scene.add(m); return m; }); this.ti = 0;
    this.dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff3b2f', fog: false })); this.dot.visible = false; this.scene.add(this.dot);
  }
  kick(p, n = 3, size = 0.06, spread = 0.5) {
    for (let i = 0; i < n; i++) { const d = this.puff[this.pi++ % this.puff.length], a = Math.random() * 6.28; d.t = 0; d.s = size * (0.6 + Math.random() * 0.8); d.p.set(p.x, (p.y ?? 0) + 0.03, p.z); d.v.set(Math.cos(a) * spread, 0.35 + Math.random() * 0.5, Math.sin(a) * spread); }
  }
  shot(from, to) { const m = this.tracer[this.ti++ % 6]; m.visible = true; m.material.opacity = 0.9; m.position.copy(from).add(to).multiplyScalar(0.5); m.scale.z = from.distanceTo(to); m.lookAt(to); }

  // the balls that are being thrown (actions.js), and those that still lie about
  #throws() {
    for (const p of this.people) {
      const all = p.ch.actions.balls, meshes = p.balls ??= [];
      while (meshes.length < all.length) { const m = new THREE.Mesh(this.ballShape ??= new THREE.SphereGeometry(1, 18, 14), this.ballSkin ??= new THREE.MeshStandardMaterial({ color: '#f3b229', roughness: 0.6 })); m.castShadow = true; this.scene.add(m); meshes.push(m); }
      meshes.forEach((m, i) => { const B = all[i]; m.visible = !!B; if (!B) return; const t = B.body.translation(); m.scale.setScalar(B.size); m.position.set(t.x, t.y, t.z); });
    }
  }

  // ── once per frame ──────────────────────────────────────────────────────────
  frame(dt, alpha, ch) {
    for (const person of this.people) {
      const { ch: c, limbs, gun } = person;
      for (const [p, g] of limbs) {     // physics → mesh: previous step … current step
        const t = p.body.translation(), r = p.body.rotation();
        g.position.copy(p.p).lerp(v.set(t.x, t.y, t.z), alpha);
        g.quaternion.copy(p.q).slerp(q.set(r.x, r.y, r.z, r.w), alpha);
      }
      gun.visible = !!c.aim && c.mode !== 'fall';
      if (this.smooth) this.#pose(person, dt);
    }
    if (this.x.visible) for (const p of this.people) this.#flex(p);
    this.#throws();
    for (const [b, m] of this.movers) if (!b.isSleeping()) { const t = b.translation(), r = b.rotation(); m.position.set(t.x, t.y, t.z); m.quaternion.set(r.x, r.y, r.z, r.w); }
    this.updateXray(ch);

    const M = this._m ??= new THREE.Matrix4();
    this.puff.forEach((d, i) => { d.t = Math.min(1, d.t + dt * 1.9); d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(1 - 3 * dt); const s = d.t < 1 ? d.s * (0.5 + d.t) * (1 - d.t * d.t) : 0; this.puffs.setMatrixAt(i, M.compose(d.p, q.identity(), new THREE.Vector3(s, s, s))); });
    this.puffs.instanceMatrix.needsUpdate = true;
    for (const m of this.tracer) if (m.visible) { m.material.opacity -= dt * 9; if (m.material.opacity <= 0) m.visible = false; }

    // camera: follow the hips softly, look a little ahead
    const P = this.people[0].limbs.get(ch.pelvis).position, k = 1 - Math.exp(-dt * 7);
    this.zoom += ((ch.aim ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 8));
    v.copy(P); v.y = THREE.MathUtils.lerp(P.y, ch.groundY + 0.95, ch.mode === 'fall' ? 0.3 : 0.65) + 0.25; v.addScaledVector(ch.balance.vel, 0.08);
    this.focus.lerp(v, k);
    const D = THREE.MathUtils.lerp(this.dist * (this.camera.aspect < 1 ? 1.12 : 1), 2.7, this.zoom), cp = Math.cos(this.pitch), dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const at = this.focus.clone().addScaledVector(side, this.zoom * 0.42).setY(this.focus.y + this.zoom * 0.42);
    this.camera.position.copy(at).addScaledVector(dir, D); this.camera.position.y = Math.max(0.25, this.camera.position.y);
    this.camera.lookAt(at);
    this.sun.position.copy(this.focus).add(v.set(-11, 17, 8)); this.sun.target.position.copy(this.focus); this.sky.position.set(this.focus.x, 0, this.focus.z);
    this.renderer.render(this.scene, this.camera);
  }
}
