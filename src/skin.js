// ─────────────────────────────────────────────────────────────────────────────
// skin.js — one smooth body stretched over the bones of bones.js.
//
// Every point of the skin follows up to four bones, so knees and shoulders bend without gaps.
// Nothing here moves by itself, and the physics does not know that the skin exists.
// The shape is stored in the T-pose it was drawn in. Each bone knows its move from there to the standing body, so a point
// goes from the drawing to where he is now in one step. Two steps in a row would squeeze the shoulders flat.
// The shape comes from src/skin-data.js, made once by tools/bake_skin.py.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SKIN } from './skin-data.js';
import { Bones } from './bones.js';

let shared = null;
function geometry() {
  if (shared) return shared;
  const s = atob(SKIN.data), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
  const n = SKIN.points, q = new Uint16Array(b.buffer, 0, n * 3), xyz = new Float32Array(n * 3), g = new THREE.BufferGeometry(); let o = n * 6;
  for (let i = 0; i < xyz.length; i++) xyz[i] = q[i] / 65535 * SKIN.scale + SKIN.low[i % 3];
  g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.buffer.slice(o, o += n * 3)), 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b.buffer.slice(o, o += n * 4)), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b.buffer.slice(o, o += n * 4)), 4, true));
  const total = SKIN.counts.reduce((a, c) => a + c, 0);
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.buffer.slice(o, o + total * 2)), 1));
  let from = 0; SKIN.counts.forEach((c, i) => { g.addGroup(from, c, i); from += c; });   // one paint per group: body, left, right, joints
  return (shared = g);
}

/** The skin of one character. `bones` is the solver to feed once per picture, `mesh` the body, `badge(side, paint)` a number for it. paints = 4 materials: body, left, right, joints */
export function makeSkin(rig, paints) {
  const bones = new Bones(SKIN.bones, rig), skeleton = new THREE.Skeleton(SKIN.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; o.matrixWorld = bones.matrices[i]; return o; }),
    SKIN.bones.map(({ move: m }) => new THREE.Matrix4().set(m[0], m[3], m[6], m[9], m[1], m[4], m[7], m[10], m[2], m[5], m[8], m[11], 0, 0, 0, 1)));
  const wear = (geometry, paint) => {
    const m = new THREE.SkinnedMesh(geometry, paint); m.bindMode = THREE.DetachedBindMode;      // the bones already hold world positions
    m.bind(skeleton, new THREE.Matrix4()); m.receiveShadow = true; m.frustumCulled = false; return m;   // he can be anywhere; there are only two of them
  };
  const mesh = wear(geometry(), paints); mesh.castShadow = true;
  return { bones, mesh, badge: (side, paint) => wear(badgeShape(side), paint) };
}

// a flat square bent over the chest (side = 1) or the back (-1). It follows the same bones as the skin under it, so nothing pokes through.
const badges = {};
function badgeShape(side) {
  if (badges[side]) return badges[side];
  const { half, k, front, back } = SKIN.badge, b = side > 0 ? front : back, g = new THREE.PlaneGeometry(half * 2, half * 2, k - 1, k - 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.at, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(b.bones, 4)); g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(b.weights, 4, true));
  if (side < 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); g.index.array.reverse(); }
  g.computeVertexNormals(); return (badges[side] = g);
}
