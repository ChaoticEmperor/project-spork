// ─────────────────────────────────────────────────────────────────────────────
// leaves.js — pictures of leaves, drawn with a canvas when the page starts, and the plants that are built from them.
//
// A leaf picture is 512 × 512 (drawn in units of 256) with a hole round the leaves. Its colour is a factor (128 = the colour of the thing), so a red tint gives an autumn tree.
// The stalk is at the bottom middle. Used with b.card(name, …) in a kind's real.make. All plants here are functions (b, d, options): b = Shape, d = the dice of this variant.
// A crown is not a ball with leaves painted on: it is a trunk, branches, and 40 to 150 cards with a small twig on each. Their normals point away from the middle of the crown, so the light rolls over it softly.
// ─────────────────────────────────────────────────────────────────────────────
import { DataArrayTexture, RGBAFormat, LinearFilter, LinearMipmapLinearFilter, ClampToEdgeWrapping } from 'three';
import { dice, lerp, clamp } from './kit.js';

const SIDE = 512, UNIT = 256, { sin, cos, PI, min, max, abs, sqrt } = Math, TAU = 2 * PI;
export const LEAF = { needles: 0, twig: 1, fern: 2, palm: 3, blades: 4, herb: 5, ivy: 6, wheat: 7, banana: 8, bamboo: 9, bare: 10, snowy: 11 };
const grey = (l, warm = 0) => `rgb(${[l * (1 + warm), l, l * (1 - warm)].map((v) => Math.round(clamp(v, 0, 255))).join()})`;

// one leaf: from (x, y) in direction a (0 = up), long, wide
function oval(g, x, y, a, long, wide, l, warm = 0, vein = true) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(l, warm); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-wide * 0.7, -long * 0.25, -wide * 0.6, -long * 0.75, 0, -long); g.bezierCurveTo(wide * 0.6, -long * 0.75, wide * 0.7, -long * 0.25, 0, 0); g.fill();
  if (vein) { g.fillStyle = 'rgba(0,0,0,0.14)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wide * 0.7, -long * 0.25, wide * 0.6, -long * 0.75, 0, -long); g.fill(); g.strokeStyle = 'rgba(255,255,220,0.3)'; g.lineWidth = Math.max(0.8, wide * 0.05); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -long * 0.93); g.stroke(); } g.restore();
}
// the same with a shadow on whatever lies below it, a light tip and a dark foot: a spray of these has depth, not only an outline
function leaf(g, x, y, a, long, wide, l, warm) {
  g.save(); g.translate(x + 2.2, y + 3.2); g.rotate(a); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(0,0,0,0.34)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-wide * 0.8, -long * 0.25, -wide * 0.6, -long * 0.8, 0, -long * 1.04); g.bezierCurveTo(wide * 0.6, -long * 0.8, wide * 0.8, -long * 0.25, 0, 0); g.fill(); g.restore();
  oval(g, x, y, a, long, wide, l, warm); g.save(); g.translate(x, y); g.rotate(a); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,225,0.10)'; g.beginPath(); g.ellipse(-wide * 0.14, -long * 0.62, wide * 0.2, long * 0.27, 0, 0, 7); g.fill(); g.restore();
}
const stroke = (g, w, l, pts, warm = 0.15) => { g.strokeStyle = grey(l, warm); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]); g.stroke(); };
// A spruce branch, about 1 m long: a crooked stem, side twigs of uneven length with gaps between them, small twigs on those, and thin needles of 2 cm on everything.
// Dark near the stem, light at the tips. One side of each twig is lit and the other dark, so it looks round. Needles of one twig are drawn in four strokes (one per shade), or the page would open noticeably later.
function needles(g, d, snow) {
  let k = 0;
  const twig = (pts, tone, needle, wood) => { // pts: the line it follows
    stroke(g, wood, 46, pts, 0.3); for (let q = 0; q < 4; q++) { ++k; g.strokeStyle = snow ? `rgb(${20 + 4 * q},${32 + 7 * q},${24 + 5 * q})` : grey(clamp(tone + [-34, 40, -14, 16][q], 20, 225), 0.02 + 0.03 * d(k)); g.lineWidth = 0.9; g.beginPath(); for (let s = 0; s < pts.length - 1; s++) { const [x, y] = pts[s], [X, Y] = pts[s + 1], l = Math.hypot(X - x, Y - y), a = Math.atan2(X - x, y - Y); for (let i = (q >> 1) * 1.05; i < l; i += 2.1) { const t = i / l, r = d(++k), end = (s + t) / (pts.length - 1), n = needle * (1.05 - 0.4 * end) * (0.75 + 0.5 * r); { const e = q % 2 ? -1 : 1, b = a + e * (0.98 - 0.4 * end) + (r - 0.5) * 0.5, px = lerp(x, X, t), py = lerp(y, Y, t); g.moveTo(px, py); g.lineTo(px + sin(b) * n, py - cos(b) * n); } } } g.stroke(); }
    if (snow) for (let s = 0; s < pts.length - 1; s++) for (let i = 0; i < 4; i++) { if (d(++k) < 0.1) continue; const t = i / 4 - 0.06, u = min(1, t + 0.34), [x, y] = pts[s], [X, Y] = pts[s + 1]; stroke(g, needle * (0.8 + 1.0 * d(++k)), 205 + 45 * d(++k), [[lerp(x, X, t), lerp(y, Y, t) - 1], [lerp(x, X, u), lerp(y, Y, u) - 1]], -0.02); }      // snow lies along the twigs, in pieces
  };
  const X = (t) => 128 + 5 * sin(t * 5 + 1) * t, Y = (t) => 254 - 243 * t;
  for (const layer of [0, 1]) for (let i = 0; i < 15; i++) for (const e of [-1, 1]) { // two layers: the lower one darker, with only a few twigs that show through the gaps
    const t = (i + 0.35 + 0.6 * d(++k) + (layer ? 0 : 0.5)) / 15.6, r = d(++k), torn = d(++k) < 0.13, l = (100 * (1 - t) ** 0.72 * min(1, 0.45 + t * 3.2) + 9) * (torn ? 0.3 : 0.68 + 0.46 * r) * (layer ? 1 : 0.86); if (!layer && d(++k) < 0.75) continue;
    const a = e * (1.08 - 0.45 * t + 0.42 * (d(++k) - 0.5)), droop = e * 0.24 * (d(++k) - 0.3), tone = (layer ? 80 : 42) + 36 * t + 34 * (d(++k) - 0.5), P = [[X(t), Y(t)]]; for (let q = 1; q <= 3; q++) { const w = a + droop * (q - 1), [x, y] = P[q - 1]; P.push([x + sin(w) * l / 3, y - cos(w) * l / 3]); }
    twig(P, tone, snow ? 4 : 3.1, 1.3); if (l > 24) for (let q = 0; q < Math.round(l / 13); q++) { const u = 0.2 + 0.72 * (q + 0.6 * d(++k)) / (l / 13), s = min(2, Math.floor(u * 3)), f = u * 3 - s, x = lerp(P[s][0], P[s + 1][0], f), y = lerp(P[s][1], P[s + 1][1], f), side = q % 2 ? 1 : -1, w = a + droop * s + side * (0.75 + 0.3 * d(++k)), m = (0.3 * l * (1 - u) + 5) * (0.7 + 0.6 * d(++k)); twig([[x, y], [x + sin(w) * m, y - cos(w) * m]], tone + 26 + 22 * u, snow ? 3.6 : 2.8, 0.9); }
  }
  twig([0, 0.25, 0.5, 0.75, 1].map((t) => [X(t), Y(t)]), 104, 4.6, 3);
}
const DRAW = {
  needles: (g, d) => needles(g, d, false), snowy: (g, d) => needles(g, d, true),
  twig(g, d) { // a spray of a broad-leaved tree: a crooked stem, side twigs left and right with gaps between them, leaves in turn along all of them. What lies further back is darker
    let k = 0; const leafy = (pts, tone, long) => { // leaves along a line of points, the last one at its tip
      stroke(g, 1.7, 62, pts, 0.25); const n = Math.max(3, Math.round(Math.hypot(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1]) / 9)); for (let i = 0; i <= n; i++) { const t = 0.12 + 0.88 * i / n, s = t < 0.5 ? 0 : 1, u = t * 2 - s, [x, y] = pts[s], [X, Y] = pts[s + 1], w = Math.atan2(X - x, y - Y), r = d(++k), e = i === n ? 0 : i % 2 ? 1 : -1; leaf(g, lerp(x, X, u), lerp(y, Y, u), w + e * (0.75 + 0.5 * r) + 0.25 * (d(++k) - 0.5), long * (0.72 + 0.5 * d(++k)), long * (0.46 + 0.14 * r), tone + 62 * (d(++k) - 0.5), 0.07 * (d(++k) - 0.4)); }
    };
    const X = (t) => 128 + 16 * sin(t * 4.4 + 0.6) * t, Y = (t) => 255 - 196 * t; for (const back of [1, 0]) for (let i = 0; i < 6; i++) for (const e of [-1, 1]) {
      const r = d(++k), t = (i + 0.7 + 0.8 * r + 0.5 * back) / 6.8, l = (112 * (1 - t) ** 0.7 + 10) * (0.45 + 0.7 * d(++k)) * min(1, 0.62 + t), a = e * (1.12 - 0.5 * t + 0.5 * (d(++k) - 0.5)), x = X(t), y = Y(t), b = a - e * 0.35 * d(++k); if (d(++k) < (back ? 0.6 : 0.1)) continue; const m = [x + sin(a) * l * 0.5, y - cos(a) * l * 0.5]; leafy([[x, y], m, [m[0] + sin(b) * l * 0.5, m[1] - cos(b) * l * 0.5]], back ? 74 : 112 + 14 * t, 23);
      if (l > 45) { const w = a + e * (d(++k) < 0.5 ? -0.8 : 0.7), q = l * 0.42; leafy([m, [m[0] + sin(w) * q * 0.5, m[1] - cos(w) * q * 0.5], [m[0] + sin(w * 0.93) * q, m[1] - cos(w * 0.93) * q]], back ? 80 : 122, 20); }
    }
    stroke(g, 3.4, 66, [0, 0.25, 0.5, 0.75, 1].map((t) => [X(t), Y(t)]), 0.22); leafy([0.7, 0.85, 1.02].map((t) => [X(t), Y(t)]), 126, 22);
  },
  fern(g, d) { // two rows of narrow leaflets with air between them, each cut like a comb
    for (let i = 0; i < 19; i++) { const t = i / 19, y = 236 - 226 * t, l = 118 * sin(PI * min(1, 0.2 + t * 0.86)) ** 0.75 * (1 - 0.3 * t) + 4, w = 9.5 * (1 - 0.55 * t) + 1.2; for (const s of [-1, 1]) { const a = s * (1.36 - 0.42 * t) + 0.08 * (d(i * 2 + s + 1) - 0.5), n = Math.round(l / 6.5), tone = 88 + 50 * d(i * 7 + s + 90); g.save(); g.translate(128, y); g.rotate(a); g.fillStyle = grey(tone + 10 * t); g.beginPath(); g.moveTo(0, 0); for (const q of [-1, 1]) for (let k = 0; k <= n; k++) { const u = q < 0 ? k / n : 1 - k / n, r = w * (1 - u) ** 0.6 * 0.95 + 0.6; g.lineTo(q * r * 0.45, -l * u); g.lineTo(q * r, -l * min(1, u + 0.55 / n)); } g.fill(); g.strokeStyle = 'rgba(255,255,210,0.22)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.95); g.stroke(); g.restore(); } } stroke(g, 3, 104, [[128, 255], [128, 10]]);
  },
  palm(g, d) { for (let i = 0; i < 34; i++) { const t = i / 34, y = 250 - 236 * t, l = 122 * sin(PI * min(1, 0.22 + t * 0.8)) ** 0.7 * (1 - 0.3 * t) + 4; for (const s of [-1, 1]) { const r = d(i * 2 + (s > 0 ? 1 : 0)), a = s * (1.12 - 0.5 * t + 0.16 * (r - 0.5)); oval(g, 128, y, a, l * (0.82 + 0.26 * r), 6.4, 70 + 92 * r, 0.05 * r); } } stroke(g, 4.5, 138, [[128, 255], [128, 14]], 0.12); },
  blades(g, d) { for (let i = 0; i < 34; i++) { const x = 128 + 62 * (d(i) - 0.5), h = 130 + 118 * d(i + 40), b = (d(i + 80) - 0.5) * 150 + (x - 128) * 0.7, w = 1.9 + 2 * d(i + 120), l = 80 + 78 * d(i + 160); g.fillStyle = grey(l, 0.1 * (d(i + 200) - 0.3)); g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x - w * 0.8 + b * 0.15, 256 - h * 0.6, x + b, 256 - h); g.quadraticCurveTo(x + w * 0.9 + b * 0.18, 256 - h * 0.55, x + w, 256); g.fill(); } },
  herb(g, d) { for (let i = 0; i < 6; i++) { const x = 128 + 90 * (d(i) - 0.5), h = 150 + 90 * d(i + 9), X = x + 60 * (d(i + 19) - 0.5); stroke(g, 3, 100, [[x * 0.5 + 64, 255], [x, 255 - h * 0.5], [X, 255 - h]]); for (let k = 0; k < 9; k++) { const t = 0.12 + k * 0.1, px = lerp(x, X, t), py = 255 - h * t; for (const s of [-1, 1]) oval(g, px, py, s * (1.0 - 0.3 * t), 34 * (1 - 0.6 * t) + 6, 13 * (1 - 0.4 * t), 96 + 60 * d(i * 20 + k + s)); } } },
  ivy(g, d) { for (let i = 0; i < 105; i++) { const r = 98 * sqrt(d(i)) * (1 + 0.1 * sin(5 * d(i + 200) * TAU)), a = TAU * d(i + 200), t = i / 105; leaf(g, 128 + r * cos(a), 134 + r * sin(a) * 0.94, TAU * d(i + 400), 25 + 12 * d(i + 600), 17 + 6 * d(i + 800), 58 + 82 * t + 34 * d(i + 1000), 0.06 * (d(i + 1200) - 0.4)); } },
  wheat(g, d) { for (let i = 0; i < 15; i++) { const x = 34 + 188 * d(i), X = x + 40 * (d(i + 20) - 0.5), y = 14 + 62 * d(i + 40); stroke(g, 2.6, 112 + 30 * d(i + 9), [[lerp(128, x, 0.8), 256], [x, 140], [X, y + 44]], 0.06); for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { const Y = y + 46 - k * 5.4; oval(g, X, Y, s * 0.42, 14, 6.5, 118 + 44 * d(i * 9 + k), 0.07); stroke(g, 0.9, 150, [[X, Y - 8], [X + s * 9, Y - 30]], 0.06); } } },
  banana(g, d) { stroke(g, 6, 128, [[128, 255], [128, 6]]); for (const s of [-1, 1]) for (let i = 0; i < 22; i++) { const t = i / 22, y = 240 - 226 * t, l = 104 * sin(PI * min(1, 0.12 + t * 0.9)) ** 0.55, r = d(i * 2 + s + 1), gap = r > 0.8 ? 7 : 12.4; g.fillStyle = grey(92 + 44 * r + (s > 0 ? 14 : 0), 0.03); g.beginPath(); g.moveTo(128, y + 6); g.lineTo(128 + s * l, y - 22 - 5 * r); g.lineTo(128 + s * l * 0.97, y - 22 - gap); g.lineTo(128, y - gap + 5); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(128, y); g.lineTo(128 + s * l, y - 25); g.stroke(); } },
  bamboo(g, d) { for (let j = 0; j < 4; j++) { const X = 40 + 176 * d(j + 3), Y = 20 + 50 * d(j + 9); stroke(g, 2, 110, [[128, 255], [lerp(128, X, 0.5), 150], [X, Y]]); for (let i = 0; i < 11; i++) { const t = 0.2 + 0.075 * i, r = d(j * 40 + i), x = t < 0.5 ? lerp(128, lerp(128, X, 0.5), t * 2) : lerp(lerp(128, X, 0.5), X, t * 2 - 1), y = t < 0.5 ? lerp(255, 150, t * 2) : lerp(150, Y, t * 2 - 1); oval(g, x, y, (i % 2 ? 1 : -1) * (0.7 + 0.9 * r), 52 + 20 * r, 10, 86 + 68 * d(j * 40 + i + 20), 0.03); } } },
  bare(g, d) { const grow = (x, y, a, l, w, k) => { const X = x + sin(a) * l, Y = y - cos(a) * l; stroke(g, w, 100 + 40 * d(X), [[x, y], [X, Y]], 0.08); if (k > 0) for (const s of [-1, 1, 0.2]) grow(lerp(x, X, s === 0.2 ? 1 : 0.6 + 0.35 * d(k + X)), lerp(y, Y, s === 0.2 ? 1 : 0.6 + 0.35 * d(k + X)), a + s * (0.45 + 0.35 * d(k * 9 + s + X)), l * (0.6 + 0.2 * d(Y + s)), max(1.4, w * 0.62), k - 1); }; grow(128, 255, 0, 92, 7, 5); },
};
let made = null;
/** the stack of leaf pictures, drawn at the first call */
export function leaves() {
  if (made) return made; const names = Object.keys(LEAF), data = new Uint8Array(SIDE * SIDE * 4 * names.length), k = document.createElement('canvas'); k.width = k.height = SIDE; const g = k.getContext('2d', { willReadFrequently: true }); g.scale(SIDE / UNIT, SIDE / UNIT);
  for (const name of names) {
    g.clearRect(0, 0, UNIT, UNIT); DRAW[name](g, dice(1, name)); const I = g.getImageData(0, 0, SIDE, SIDE).data, at = LEAF[name] * SIDE * SIDE * 4, sum = [0, 0, 0]; let n = 0; for (let i = 0; i < I.length; i += 4) if (I[i + 3] > 200) { sum[0] += I[i]; sum[1] += I[i + 1]; sum[2] += I[i + 2]; n++; }
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const i = (y * SIDE + x) * 4, o = at + ((SIDE - 1 - y) * SIDE + x) * 4, a = I[i + 3]; for (let c = 0; c < 3; c++) data[o + c] = a > 60 ? I[i + c] : sum[c] / n; data[o + 3] = x === 0 || y === 0 || x === SIDE - 1 ? 0 : a; }      // the holes get the colour of the leaves, or a dark rim would show round each of them
  }
  const t = made = new DataArrayTexture(data, SIDE, SIDE, names.length); t.format = RGBAFormat; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}

// ── plants ───────────────────────────────────────────────────────────────────
/** a spruce, h metres high, r wide at the foot. leaf: 'needles' or 'snowy' */
export function spruce(b, d, { h = 5, r = 1.3, trunk = 0.17, bark = '#6b5443', leaf = 'needles', colour = 'tint', far = false } = {}) {
  const bend = 0.12 * (d(90) - 0.5); b.limb([[0, -0.1, 0], [0, 0.25, 0], [bend, h * 0.5, 0], [0, h * 0.98, 0]], trunk * (far ? 0.7 : 1.25), 0.015, far && leaf === 'snowy' ? '#5f5c58' : bark, { stuff: 'bark', sides: far ? 4 : 7, foot: 1.35 });
  const rows = far ? 8 : 14, turn = d(91) * 6; let k = 0;
  if (!far) for (let i = 0; i < 4; i++) { const a = TAU * d(i + 70), y = 0.5 + 0.16 * i * h / 5; b.limb([[0, y, 0], [0.4 * sin(a), y + 0.03, 0.4 * cos(a)]], 0.02, 0.006, bark, { stuff: 'bark', sides: 3 }); }                     // dry stubs below the crown
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), y = lerp(h * 0.17, h * 0.95, t ** 0.93), l = (r * (1 - t) ** 0.85 + 0.16) * (0.82 + 0.36 * d(100 + i)), n = Math.round((far ? 4.4 : 6.4) - (far ? 1.6 : 3) * t), lean = lerp(far ? 2.35 : 1.78, far ? 1 : 0.75, t ** 1.6);      // (far trees have few branches: they hang more, so that one sees them from the side and not only the trunk)
    for (let j = 0; j < n; j++) {
      const e = d.range(200 + ++k, -0.3, 0.3), a = turn + i * 2.4 + j / n * TAU + e, L = l * (0.74 + 0.5 * d(300 + k)), up = y + 0.12 * (d(500 + k) - 0.5), g = d(600 + k), o = { round: [0, y - 0.35 * l, 0], sway: 0.35 * (0.4 + t), shade: 0.8 + 0.2 * t, foot0: 0.3 + 0.35 * t, hue: leaf === 'snowy' ? [0.84 + 0.16 * g, 0.85 + 0.15 * g, 0.87 + 0.13 * g] : [0.7 + 0.3 * g, 0.78 + 0.2 * g, 0.62 + 0.38 * d(700 + k)] };      // (snow keeps its white)
      // the branch itself, then two smaller twigs that grow out of its outer half, one of them hanging: many small outlines instead of one large one
      b.card(leaf, L * (far ? 1.05 : 0.8), L * 1.12, colour, { ...o, at: [0.03 * sin(a), up, 0.03 * cos(a)], turn: a, lean: [lean, 0.6 * (d(400 + k) - 0.5)], bend: -0.45 * (1 - t), cup: 0.2 * L });
      if (t < 0.85 && (!far || j % 2)) for (const s of far ? [1] : [-1, 1]) { const w = d(800 + k * 2 + s), q = 0.3 + 0.3 * w, S = L * (0.46 + 0.22 * w); b.card(leaf, S * 0.95, S, colour, { ...o, at: [L * q * sin(a), up + L * 0.1 * (1 - s) - 0.05 * L, L * q * cos(a)], turn: a + s * (0.45 + 0.5 * w), lean: [s > 0 ? 1.95 + 0.6 * w : 1.35, 0.5 * s], shade: o.shade * (s > 0 ? 0.72 : 1), foot0: 0.55, hue: [min(1, o.hue[0] + 0.12), min(1, o.hue[1] + 0.08), o.hue[2]] }); }
    }
  }
  b.card(leaf, 0.42, 0.62, colour, { at: [0, h * 0.9, 0], turn: turn, round: [0, h * 0.8, 0] }); b.card(leaf, 0.42, 0.62, colour, { at: [0, h * 0.9, 0], turn: turn + 1.57, round: [0, h * 0.8, 0] });
}
/** a broad-leaved tree. crown: [[x, y, z, radius], …] balls of leaves; the branches find their way to them */
export function broadleaf(b, d, { trunk = 0.2, fork = 1.7, crown, bark = '#75614c', leaf = 'twig', colour = 'tint', cards = 34, size = 0.8, far = false } = {}) {
  const mid = [0, 0, 0], low = min(...crown.map((q) => q[1] - q[3])), high = max(...crown.map((q) => q[1] + q[3])); for (const q of crown) for (let i = 0; i < 3; i++) mid[i] += q[i] / crown.length; mid[1] -= 0.4;
  const sx = 0.14 * (d(1) - 0.5), top = [sx, fork, 0.1 * (d(2) - 0.5)]; b.limb([[0, -0.1, 0], [0, 0.2, 0], [sx * 0.4, fork * 0.55, 0], top], trunk * 1.25, trunk * 0.72, bark, { stuff: 'bark', foot: 1.5, sides: far ? 5 : 10, knob: 0.05 });
  crown.forEach(([x, y, z, r], i) => {
    const k = i * 100, h = [lerp(top[0], x, 0.45) + 0.2 * (d(k + 3) - 0.5), lerp(top[1], y, 0.55) + 0.1, lerp(top[2], z, 0.45) + 0.2 * (d(k + 4) - 0.5)]; b.limb([top, h, [x, y + r * 0.2, z]], trunk * 0.55, 0.025, bark, { stuff: 'bark', sides: far ? 3 : 6 });
    if (!far) for (let j = 0; j < 3; j++) { const a = TAU * d(k + 10 + j), u = r * 0.75; b.limb([h, [lerp(h[0], x + u * sin(a), 0.5), lerp(h[1], y, 0.6), lerp(h[2], z + u * cos(a), 0.5)], [x + u * sin(a), y + 0.4 * r * (d(k + 20 + j) - 0.3), z + u * cos(a)]], trunk * 0.24, 0.012, bark, { stuff: 'bark', sides: 4 }); }
    const n = Math.round(cards * r * r / 0.8 * (far ? 0.52 : 1)); for (let j = 0; j < n; j++) { // evenly round the ball (sunflower order), some of them further in
      const e = d(k + 700 + j), u = 1 - 2 * (j + 0.5) / n, a = j * 2.39996 + e, f = sqrt(1 - u * u), R = r * (e < 0.25 ? 0.45 : 0.72) * (1 + 0.12 * sin(a * 3)), X = f * sin(a), Z = f * cos(a), s = size * (0.75 + 0.5 * d(k + 900 + j)) * (far ? 1.42 : 1), P = [x + X * R, y + u * R * 0.86, z + Z * R];
      const tip = Math.acos(clamp(u * 0.8 + 0.25, -1, 1)) + 0.5 * (d(k + 1100 + j) - 0.5), light = clamp(0.38 + 0.4 * (P[1] - low) / (high - low) + 0.32 * (R / r) * (0.4 + 0.6 * max(0, u))); b.card(leaf, s, s, colour, { at: [P[0] - 0.25 * s * X, P[1] - 0.25 * s * u, P[2] - 0.25 * s * Z], turn: a, lean: [tip, 0.7 * (d(k + 1300 + j) - 0.5)], round: mid, sway: 0.4, shade: light, bend: far ? 0 : 0.35 }); }
  });
}
/** a palm top at (x, y, z) with n leaves, each `long` metres */
export function palmTop(b, d, { at = [0, 4, 0], n = 15, long = 2.1, colour = 'tint', far = false } = {}) {
  for (let i = 0; i < n; i++) { const a = i * 2.39996 + 0.3 * d(i), t = i / (n - 1), up = lerp(0.25, 1.75, t ** 0.8), l = long * (0.85 + 0.3 * d(i + 30)); b.card('palm', l * 0.5, l, colour, { at: [at[0], at[1] - 0.12 * t, at[2]], turn: a, lean: [up, 0.3 * (d(i + 60) - 0.5)], hue: t > 0.8 ? [0.95, 0.72, 0.5] : t > 0.55 && d(i + 90) < 0.5 ? [1, 0.88, 0.5] : [0.72 + 0.28 * d(i + 90), 0.8 + 0.2 * d(i + 90), 0.7 + 0.3 * d(i + 120)], bend: 1.35 - 0.5 * t, parts: far ? 2 : 5, cup: 0.12 * l, round: [at[0], at[1] - 1.3, at[2]], sway: 0.3, shade: 1 - 0.35 * t }); }
}
/** a rosette of n leaves lying outward: fern, agave, young banana */
export function rosette(b, d, { leaf = 'fern', n = 11, long = 0.62, wide = 0.3, lean = [0.3, 0.95], bend = 1.05, colour = 'tint', sway = 0.4, far = false } = {}) {
  for (let i = 0; i < n; i++) { const a = i * 2.39996 + 0.4 * d(i), t = d(i + 20), l = long * (0.75 + 0.45 * d(i + 40)); b.card(leaf, l * wide / 0.62, l, colour, { turn: a, lean: [lerp(lean[0], lean[1], t), 0], bend, parts: far ? 1 : 3, round: [0, -0.35 * long, 0], sway, shade: 0.62 + 0.38 * (1 - t), cup: 0.05 }); }
}
/** a tuft of standing pictures: grass, reed, wheat, herbs */
export function tuft(b, d, { leaf = 'blades', n = 3, h = 0.32, w = 0.34, colour = 'tint', sway = 0.6, spread = 0.05 } = {}) {
  for (let i = 0; i < n; i++) { const s = 0.8 + 0.4 * d(i + 5); b.card(leaf, w * s, h * s, colour, { at: [spread * 2 * (d(i + 9) - 0.5), -0.015, spread * 2 * (d(i + 19) - 0.5)], turn: i * PI / n + 0.5 * d(i), lean: [0.22 * (d(i + 29) - 0.5), 0], round: [0, -0.7 * h, 0], sway, shade: 0.9 }); }
}
/** a dense bush out of balls [[x, y, z, r], …] */
export function bush(b, d, { balls = [[0, 0.35, 0, 0.45]], leaf = 'ivy', colour = 'tint', cards = 26, size = 0.5, far = false } = {}) {
  const low = 0, high = max(...balls.map((q) => q[1] + q[3])), mid = [0, 0, 0]; for (const q of balls) { mid[0] += q[0] / balls.length; mid[2] += q[2] / balls.length; } mid[1] = -0.1;
  balls.forEach(([x, y, z, r], i) => { const n = Math.round(cards * (r / 0.45) ** 2 * (far ? 0.4 : 1)), k = i * 100; for (let j = 0; j < n; j++) { const u = 1 - 1.55 * (j + 0.5) / n, a = j * 2.39996 + i, f = sqrt(max(0, 1 - u * u)), R = r * (0.6 + 0.25 * d(k + j)), s = size * (0.75 + 0.5 * d(k + j + 300)) * (far ? 1.5 : 1), P = [x + f * sin(a) * R, y + u * R, z + f * cos(a) * R]; b.card(leaf, s, s, colour, { at: [P[0] - 0.3 * s * f * sin(a), P[1] - 0.35 * s, P[2] - 0.3 * s * f * cos(a)], turn: a, lean: [Math.acos(clamp(u * 0.6 + 0.4, -1, 1)) * 0.8 + 0.4 * (d(k + j + 500) - 0.5), 0.8 * (d(k + j + 600) - 0.5)], round: mid, sway: 0.15, shade: clamp(0.4 + 0.6 * (P[1] - low) / (high - low)) }); } });
}
