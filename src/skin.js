// ─────────────────────────────────────────────────────────────────────────────
// skin.js — one smooth body stretched over the 14 physics parts.
//
// The parts ARE the skeleton: every point of the skin follows up to four of them, so knees and shoulders
// bend without gaps. Nothing here moves by itself, and the physics does not know that the skin exists.
// The shape comes from src/skin-data.js, made once by tools/bake_skin.py.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SKIN } from './skin-data.js';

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

/** parts = rig.parts, bones = the group that follows each part (same order), paints = 4 materials: body, left, right, joints */
export function makeSkin(parts, bones, paints) {
  const m = new THREE.SkinnedMesh(geometry(), paints), at = new THREE.Vector3();
  m.bindMode = THREE.DetachedBindMode;                           // the bones already hold world positions
  m.bind(new THREE.Skeleton(bones, parts.map((p) => new THREE.Matrix4().makeTranslation(at.copy(p.at0).negate()))), new THREE.Matrix4());
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; // he can be anywhere; there are only two of them
  return m;
}

/** a flat square bent over the chest (side = 1) or the back (-1), for the number. Position it at the chest's centre. */
export function badgeShape(side, chestY) {
  const { y, half, k, front, back } = SKIN.badge, z = side > 0 ? front : back, g = new THREE.PlaneGeometry(half * 2, half * 2, k - 1, k - 1), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i), P.getY(i) + y - chestY, z[i] + side * 0.005);
  if (side < 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); g.index.array.reverse(); }
  g.computeVertexNormals(); return g;
}
