// ─────────────────────────────────────────────────────────────────────────────
// looks-3.js — what the cave, the dungeon, the islands, the moon and the volcano need for the new look and nobody else has:
//   MATERIALS   more material pictures (stuff.js adds them to its stack)        LAVA   the glowing river (shade.js builds the material from it)
//   the rest    shapes that several of these places use, for `real.make`. b = Shape, d = the dice of the variant (shape.js)
// Only plain data and functions here, no Three.js, so that every file may import it.
// ─────────────────────────────────────────────────────────────────────────────
import { noise, lerp, sin, cos, PI, TAU, max, min, hypot, clamp } from './kit.js';

// name: [metres until it repeats, strength of the relief, [roughness from, to], options as in STUFF, depth of the relief in metres, how it is drawn (GLSL: uv 0..1 → c colour factor, h height)]
export const MATERIALS = {
  // limestone that water has run over for ages: folds and runs downwards, small "popcorn", ochre streaks
  flowstone: [2.1, 1, [0.28, 0.75], { wear: 0.15 }, 0.075, `
    float w = fbm(uv, ivec2(3), 4, 1); vec2 q = uv + vec2(0.06 * w, 0.0); float run = fbm(q, ivec2(9, 2), 5, 3), fold = 1.0 - 2.2 * abs(fbm(q, ivec2(6, 2), 3, 9)), big = fbm(uv, ivec2(4), 4, 14); vec4 k = cells(uv * 26.0 + 1.2 * w, ivec2(26), 5, 1.0); float pop = max(0.0, 0.55 - k.x) * smoothstep(0.02, 0.3, fbm(uv, ivec2(4), 3, 21));
    h = 0.4 + 0.22 * run + 0.12 * max(fold, 0.0) + 0.2 * big + 0.34 * pop + 0.03 * bumps(uv * 90.0, ivec2(90), 8); c = mix(vec3(0.66, 0.63, 0.6), vec3(1.22, 1.18, 1.1), clamp(h * 1.5 - 0.2, 0.0, 1.0)) * (1.0 + 0.2 * big);
    c = mix(c, vec3(1.12, 0.78, 0.48) * (0.7 + 0.5 * h), 0.55 * smoothstep(0.08, 0.34, fbm(q, ivec2(11, 1), 4, 31))); c = mix(c, vec3(0.42, 0.42, 0.43), 0.5 * smoothstep(0.18, 0.4, fbm(q, ivec2(7, 1), 4, 41)));`],
  // moon dust: craters of a hand's width and less, clods, fine powder. Never any wind or water, so nothing runs in a direction
  regolith: [2.7, 1, [0.85, 1], { wear: 0.3 }, 0.06, `
    float a = fbm(uv, ivec2(4), 5, 3), f = fbm(uv, ivec2(18), 4, 11); h = 0.5 + 0.2 * a + 0.09 * f; float dust = 0.0;
    for (int i = 0; i < 3; i++) { int n = i == 0 ? 4 : i == 1 ? 9 : 21; vec4 k = cells(uv * float(n), ivec2(n), 30 + 7 * i, 0.9); if (k.z < 0.45) continue; float r = 0.13 + 0.24 * fract(k.z * 37.0), q = k.x / r, m = (i == 0 ? 0.2 : i == 1 ? 0.13 : 0.07) * r / 0.3 * (0.6 + 0.6 * fract(k.z * 91.0)); h += m * ((q < 1.0 ? q * q - 1.0 : 0.0) + 0.42 * exp(-14.0 * (q - 1.05) * (q - 1.05))); dust += 0.1 * exp(-8.0 * (q - 1.05) * (q - 1.05)) - 0.08 * smoothstep(1.0, 0.0, q); }
    vec4 b = cells(uv * 64.0, ivec2(64), 9, 1.0), s = cells(uv * 17.0, ivec2(17), 17, 1.0); h += 0.05 * max(0.0, 0.5 - b.x) * step(0.4, b.z); c = vec3(1.0) * (0.96 + 0.16 * a + 0.16 * f + dust) * (0.94 + 0.12 * rnd(ivec2(uv * 1024.0), 3));
    if (s.z > 0.8) { float r = 0.05 + 0.13 * fract(s.z * 53.0), y = 1.0 - s.x / (r * (1.0 + 0.16 * sin(s.w * 3.0 + s.z * 60.0))); if (y > 0.0) { h += 0.16 * sqrt(y); c *= mix(1.0, 0.86 + 0.4 * fract(s.z * 77.0), smoothstep(0.0, 0.2, y)); } }`],
  // cooled lava, broken into sharp cinders full of small holes, rusty where it was hottest
  clinker: [2.3, 1, [0.5, 0.95], { wear: 0.15 }, 0.1, `
    vec2 q = uv + 0.05 * vec2(fbm(uv, ivec2(5), 4, 1), fbm(uv, ivec2(5), 4, 6)); float a = fbm(uv, ivec2(3), 5, 3), pit = fbm(uv, ivec2(44), 3, 9); h = 0.38 + 0.25 * a; float tone = 0.0;
    for (int i = 0; i < 3; i++) { int n = i == 0 ? 6 : i == 1 ? 13 : 29; vec4 k = cells(q * float(n), ivec2(n), 20 + 9 * i, 1.0); float m = i == 0 ? 0.2 : i == 1 ? 0.14 : 0.07; h += m * ((k.z - 0.5) + 0.8 * k.x * cos(k.w + 40.0 * k.z)) * smoothstep(0.0, 0.1, k.y - k.x) - m * 0.35 * (1.0 - smoothstep(0.0, 0.1, k.y - k.x)); tone += (k.z - 0.5) * (i == 2 ? 0.25 : 0.4); }
    vec4 o = cells(uv * 75.0, ivec2(75), 44, 1.0); float hole = o.z > 0.55 ? 1.0 - smoothstep(0.1, 0.32, o.x) : 0.0; h += 0.05 * pit - 0.09 * hole; c = vec3(0.95, 0.97, 1.02) * (0.62 + 0.75 * h + 0.5 * tone) * (1.0 - 0.45 * hole) * (1.0 + 0.3 * pit); c = mix(c, vec3(1.7, 1.02, 0.7) * (0.45 + 0.8 * h), 0.6 * smoothstep(0.1, 0.34, fbm(uv, ivec2(4), 5, 33)));`],
  // gold foil round a spacecraft: thin, crumpled, every small face a mirror of its own
  foil: [0.62, 1, [0.16, 0.4], { metal: 1, wear: 0, vary: 0.6 }, 0.022, `
    vec2 q = uv + 0.05 * vec2(fbm(uv, ivec2(4), 3, 1), fbm(uv, ivec2(4), 3, 6)); vec4 a = cells(q * 7.0, ivec2(7), 3, 1.0), b = cells(q * 17.0, ivec2(17), 9, 1.0); h = 0.4 + 0.5 * a.x * cos(a.w + 30.0 * a.z) + 0.24 * b.x * cos(b.w + 30.0 * b.z) + 0.1 * fbm(uv, ivec2(5), 3, 21); c = vec3(0.9 + 0.2 * a.z);`],
  // the skin of a space station: insulated panels of 60 cm, sewn seams, rows of small bolts, stains where dust ran off
  hull: [1.2, 1, [0.42, 0.72], { wear: 0.35, vary: 0.85 }, 0.016, `
    vec2 p = uv * 2.0; p.x += 0.5 * mod(floor(p.y), 2.0); vec2 f = fract(p), m = min(f, 1.0 - f); float e = min(m.x, m.y), a = fbm(uv, ivec2(4), 5, 3), seam = smoothstep(0.004, 0.016, e), quilt = sin(f.x * 25.13) * sin(f.y * 25.13); vec2 bolt = vec2(m.x < m.y ? m.x : m.y, fract((m.x < m.y ? f.y : f.x) * 8.0) - 0.5); float bo = smoothstep(0.014, 0.009, length(vec2(bolt.x - 0.036, bolt.y * 0.125)));
    h = (0.55 + 0.07 * smoothstep(0.0, 0.09, e) + 0.02 * quilt + 0.05 * a) * mix(0.55, 1.0, seam) + 0.12 * bo; c = vec3(1.0, 0.99, 0.97) * (0.98 + 0.1 * a + 0.07 * (rnd(wrap(ivec2(floor(p)), ivec2(2)), 8) - 0.5)) * mix(0.5, 1.0, seam) * (1.0 - 0.25 * bo); c *= 1.0 - 0.16 * smoothstep(0.05, 0.4, fbm(uv, ivec2(14, 2), 4, 31));`],
  // solar cells, 16 cm across, thin silver lines between them
  cells: [0.64, 0.3, [0.12, 0.3], { wear: 0 }, 0.002, `
    vec2 p = uv * 4.0, f = abs(fract(p) - 0.5); ivec2 k = ivec2(floor(p)); float gap = smoothstep(0.485, 0.475, max(f.x, f.y)) * smoothstep(0.93, 0.915, f.x + f.y), bus = smoothstep(0.012, 0.006, abs(f.x - 0.2)), fin = smoothstep(0.35, 0.1, abs(fract(p.y * 22.0) - 0.5)); h = 0.5 + 0.1 * gap; c = mix(vec3(2.6, 2.4, 2.2), vec3(0.85, 0.92, 1.1) * (0.8 + 0.4 * rnd(wrap(k, ivec2(4)), 4)) * (1.0 + 0.12 * fin), gap); c = mix(c, vec3(3.6, 3.3, 2.9), bus * gap * 0.8);`],
  // what is inside a crystal: milky veils, healed cracks, a cloudy foot. CRYSTAL below looks at it at two depths
  crystal: [0.7, 0.5, [0.07, 0.3], { wear: 0, vary: 0.25 }, 0.006, `
    vec2 q = uv + 0.09 * vec2(fbm(uv, ivec2(3), 4, 1), fbm(uv, ivec2(3), 4, 5)); float a = fbm(q, ivec2(3, 2), 6, 9), v = 1.0 - smoothstep(0.0, 0.05, abs(fbm(q, ivec2(4, 2), 4, 19))), s = strokes(uv, ivec2(18, 3), 1, 60, 0.06).x; h = 0.42 + 0.35 * a + 0.3 * v * smoothstep(-0.1, 0.3, a) + 0.1 * s; c = vec3(0.55 + 0.9 * h);`],
};
// A crystal is not painted, one looks into it: the ray is bent at the surface, goes on, and meets veils at two depths and the far faces, which throw the light back in bands. One picture is read twice more
export const CRYSTAL = /* glsl */`
  vec3 crystal(vec2 at, float layer, mat2x3 TB, vec3 n, vec3 tint, float lit) {
    vec3 ray = -normalize(vViewPosition), r = refract(ray, n, 0.65), w = (vec4(r, 0.0) * viewMatrix).xyz; vec2 go = vec2(dot(r, TB[0]), dot(r, TB[1])) / max(0.25, -dot(r, n)); float v1 = texture(uColour, vec3(at + go * 0.09, layer)).a, v2 = texture(uColour, vec3(at * 0.8 + 0.37 + go * 0.22, layer)).a;
    float band = 0.0; for (int i = 0; i < 3; i++) { float a = float(i) * 1.0472 + 0.4, d = abs(dot(w, vec3(sin(a), 0.35, cos(a)))); band += smoothstep(0.55, 0.62, d) * (0.4 + 0.25 * float(i)); }
    float veil = smoothstep(0.42, 0.8, v1) * 0.6 + smoothstep(0.4, 0.75, v2) * 0.5; vec3 deep = tint * tint * 0.55, pale = mix(tint, vec3(1.0), 0.35); return mix(deep, pale, clamp(0.12 + 0.55 * veil + 0.42 * band, 0.0, 1.0)) * (0.35 + 0.75 * veil + 0.5 * band) * lit;
  }`;

// ── lava as a surface of its own: plates of dark crust that drift, tear and glow where they part. The colour follows the heat as it does in a forge: dark red, orange, yellow ──
export const LAVA = /* glsl */`
  float t = uTime * 0.02; vec2 at = vW.xz + uFlow * uTime, bent = 0.5 * vec2(noise3(vW.xz * 0.05 + t * 0.3), noise3(vW.zx * 0.06 + 0.4 - t * 0.2)); vec4 a = texture(uColour, vec3((at + bent) * 0.27, 24.0)), b = texture(uColour, vec3((at.yx * 0.93 + bent * 1.6) * 0.62 + t, 24.0)), rl = texture(uRelief, vec3((at + bent) * 0.27, 24.0));
  float depth = max(0.0, vW.y - highAt(vW.xz)), shore = smoothstep(0.02, 0.22, depth), slow = noise3(vW.xz * 0.035 + t * 0.15), crack = pow(1.0 - a.a, 3.4) * 1.5 + 0.22 * pow(1.0 - b.a, 4.0), heat = clamp(crack * (0.62 + 0.75 * slow) + 0.3 * smoothstep(0.25, 0.8, slow + 0.5 * (0.5 - a.a)), 0.0, 1.0); heat *= mix(0.55, 1.0, shore); heat = max(heat, 0.55 * smoothstep(0.03, 0.0, abs(depth - 0.05)) * (0.6 + 0.5 * slow));
  vec3 fire = mix(mix(vec3(0.12, 0.004, 0.0), vec3(1.0, 0.1, 0.008), smoothstep(0.08, 0.42, heat)), mix(vec3(1.5, 0.36, 0.03), vec3(2.0, 1.05, 0.28), smoothstep(0.7, 1.0, heat)), smoothstep(0.38, 0.75, heat)) * smoothstep(0.03, 0.3, heat);
  vec3 crust = vec3(0.022, 0.019, 0.02) * (0.6 + 1.2 * a.a);`;

// ── shapes ──────────────────────────────────────────────────────────────────
/** A turned shape that is not quite round: rows = [[radius, height], …] from below; swell(angle, row, height) → factor on the radius (default: soft lumps). Dripstone, roots of rock, tree-like blobs */
export function lumpy(b, d, rows, colour, { at = [0, 0, 0], sides = 11, lumps = 0.12, seed = 0, bend = [0, 0], swell = null, ...o } = {}) {
  const p = [6 * d(seed + 1), 6 * d(seed + 2), 6 * d(seed + 3)], high = rows[rows.length - 1][1] - rows[0][1] || 1, spot = (i, j) => { const [r, y] = rows[i], a = (j % sides) / sides * TAU, t = (y - rows[0][1]) / high, w = r * (swell ? swell(a, i, y) : 1 + lumps * (0.6 * sin(a * 2 + p[0] + y * 2.1) + 0.5 * sin(a * 3 + p[1] - y * 3.7) + 0.35 * sin(a * 5 + p[2] + i))); return [w * sin(a) + bend[0] * t * t, y, w * cos(a) + bend[1] * t * t]; }, P = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < sides; j++) { const A = spot(i, j), B = spot(i, j + 1), D = spot(i + 1, j + 1), E = spot(i + 1, j); if (rows[i][0] > 1e-3) P.push(...A, ...B, ...D); if (rows[i + 1][0] > 1e-3) P.push(...A, ...D, ...E); }
  return b.tris(P, colour, { angle: 1.1, at, ...o });
}
/** dripstone: h > 0 stands on the floor, h < 0 hangs. Swollen rings where the drops ran, a blunt end */
export function drip(b, d, r, h, colour, o = {}) {
  const n = o.rings ?? max(4, Math.round(Math.abs(h) / 0.16)), k = o.seed ?? 0, rows = []; for (let i = 0; i <= n; i++) { const t = i / n; rows.push([i === n ? 0 : r * ((1 - t) ** 0.72 * 0.86 + 0.13) * (1 + 0.16 * (d(k + 10 + i) - 0.4)) * (i ? 1 : 1.25), t * Math.abs(h)]); }
  if (h > 0) return lumpy(b, d, rows, colour, { stuff: 'flowstone', bend: [0.12 * h * (d(k + 5) - 0.5), 0.12 * h * (d(k + 6) - 0.5)], ...o });
  return lumpy(b, d, rows.map(([q, y]) => [q, y + h]).map(([, y], i, L) => [rows[L.length - 1 - i][0], y]), colour, { stuff: 'flowstone', ...o });
}
/** a quartz crystal as it grows: six unequal sides, a point out of three large and three small faces, off the middle. lean as in model.js, foot at `at` */
export function quartz(b, d, r, h, colour, { at = [0, 0, 0], lean = [0, 0], turn = 0, seed = 0, glow = 0.4, ...o } = {}) {
  const S = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU + 0.16 * (d(seed + i) - 0.5); return [a, r * (0.86 + 0.26 * d(seed + 7 + i))]; }), tip = [0.3 * r * (d(seed + 14) - 0.5), h, 0.3 * r * (d(seed + 15) - 0.5)], neck = S.map((_, i) => h - r * (i % 2 ? 1.15 : 1.75) * (0.85 + 0.35 * d(seed + 20 + i))), spot = (i, y, k = 1) => { const [a, q] = S[i % 6]; return [q * k * sin(a), y, q * k * cos(a)]; };
  const side = [], top = []; for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, A = spot(i, 0, 0.82), B = spot(j, 0, 0.82), D = spot(j, neck[j]), E = spot(i, neck[i]); side.push(...A, ...B, ...D, ...A, ...D, ...E); top.push(...E, ...D, ...tip); }
  b.tris(side, colour, { at, lean, turn, glow, stuff: 'crystal', angle: 0.05, shade: 0.8, ...o }).tris(top, colour, { at, lean, turn, glow: min(1, glow * 1.25), stuff: 'crystal', angle: 0.05, ...o }); return b;
}
/** a rounded, chipped block of stone, w × h × d, its bottom middle at `at` */
export const block = (b, w, h, d, colour, o = {}) => b.box(w, h, d, colour, { stuff: 'rock', ...o });
/** a bar of rock through the points [[x, y, z], …], r thick, thicker and thinner by itself, both ends closed. flat: height as a share of its width. arch: true for a bar that stands up in the x-y plane, also straight up */
export function rockbar(b, d, points, r, colour, { sides = 12, flat = 0.75, lumps = 0.2, seed = 0, ends = 1.25, arch = false, ...o } = {}) {
  const n = points.length, p = [0, 1, 2, 3, 4].map((i) => 6 * d(seed + i)), ring = points.map((q, i) => { const a = points[max(0, i - 1)], c = points[min(n - 1, i + 1)], l = hypot(c[0] - a[0], c[2] - a[2]) || 1, ux = (c[2] - a[2]) / l, uz = -(c[0] - a[0]) / l, e = Math.abs(i / (n - 1) * 2 - 1), R = r * lerp(1, ends, e ** 3) * (1 + 0.6 * lumps * sin(i * 1.7 + p[0])) * (i === 0 || i === n - 1 ? 0.7 : 1);
    return Array.from({ length: sides }, (_, j) => { const w = j / sides * TAU, k = R * (1 + lumps * (0.55 * sin(w * 2 + p[1] + i * 0.9) + 0.45 * sin(w * 3 + p[2] - i * 1.3) + 0.3 * sin(w * 5 + p[3] + i * 2.1))); if (arch) { const m = hypot(c[0] - a[0], c[1] - a[1]) || 1; return [q[0] - (c[1] - a[1]) / m * sin(w) * k, q[1] + (c[0] - a[0]) / m * sin(w) * k, q[2] + -cos(w) * k * flat]; } return [q[0] + ux * cos(w) * k, q[1] + sin(w) * k * flat, q[2] + uz * cos(w) * k]; }); }), P = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; P.push(...ring[i][j], ...ring[i][k], ...ring[i + 1][k], ...ring[i][j], ...ring[i + 1][k], ...ring[i + 1][j]); } for (const [i, s] of [[0, 1], [n - 1, -1]]) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; P.push(...points[i], ...ring[i][s > 0 ? k : j], ...ring[i][s > 0 ? j : k]); }
  return b.tris(P, colour, { angle: 1.1, stuff: 'rock', ...o });
}
/** a miner's or a ship's lamp: foot, glass with the light in it, cage, hood, ring. `at`: bottom middle, s: size (1 = 26 cm high) */
export function lamp(b, [x, y, z], s = 1, light = '#ffc27a', iron = '#3a3633') {
  b.lathe([[0.075, 0], [0.08, 0.012], [0.08, 0.03], [0.05, 0.04]].map((q) => q.map((v) => v * s)), iron, { at: [x, y, z], sides: 9, stuff: 'metal' }).lathe([[0.045, 0.036], [0.058, 0.07], [0.058, 0.13], [0.045, 0.16]].map((q) => q.map((v) => v * s)), light, { at: [x, y, z], sides: 9, glow: 0.95, stuff: 'plastic' }).lathe([[0.05, 0.158], [0.084, 0.168], [0.05, 0.195], [0.024, 0.215], [0, 0.22]].map((q) => q.map((v) => v * s)), iron, { at: [x, y, z], sides: 9, stuff: 'metal' });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; b.box(0.007 * s, 0.13 * s, 0.007 * s, iron, { at: [x + 0.064 * s * sin(a), y + 0.036 * s, z + 0.064 * s * cos(a)], stuff: 'metal' }); }
  return b;
}
/** a stretch of an old wall, 1 × 1 × 1 (thickness, height, length), laid stone by stone in six uneven courses. Two sides, one stone through the whole wall */
export function stones(b, d, v) {
  for (const x of [-0.43, 0.43]) { const q = (y, z) => [x, y, z], [f, g] = x > 0 ? [0.4975, -0.4975] : [-0.4975, 0.4975]; b.tris([...q(0, f), ...q(0, g), ...q(0.985, g), ...q(0, f), ...q(0.985, g), ...q(0.985, f)], '#4d463d', { cut: true, stuff: 'concrete', shade: 0.55 }); }      // the mortar behind the joints
  let y = 0, k = 0; const rows = 6;
  for (let i = 0; i < rows; i++) { const h = (i === rows - 1 ? 1 - y : (1 / rows) * (0.86 + 0.3 * d(i + 1))), n = (i + v) % 3 ? 2 : 3, cuts = [0]; for (let j = 1; j < n; j++) cuts.push((j + 0.3 * (d(i * 9 + j + 20) - 0.5)) / n); cuts.push(1);
    for (let j = 0; j < n; j++) { const e = d(++k + 100), l = cuts[j + 1] - cuts[j], out = 0.97 + 0.12 * d(k + 200), g = 0.78 + 0.22 * d(k + 300); b.box(out, h - 0.007, l - 0.011, e < 0.7 ? 'tint' : e < 0.86 ? '#857a68' : '#625c54', { at: [0.05 * (d(k + 400) - 0.5), y, (cuts[j] + cuts[j + 1]) / 2 - 0.5], cut: true, stuff: 'rock', hue: [g, g * (0.97 + 0.03 * e), g * (0.92 + 0.08 * e)] }); } y += h; }
  return b;
}
/** a fire about 40 cm high: tongues in one another, white-yellow inside, red outside. Needs real: { soft: 1, clear: 0.1 }, then its outline is soft */
export function flame(b, d) {
  const tongue = (r, h, x, z, c, g, k) => lumpy(b, d, [[0, -0.03], [r * 0.7, 0], [r, h * 0.2], [r * 0.82, h * 0.42], [r * 0.45, h * 0.7], [r * 0.16, h * 0.9], [0, h]], c, { at: [x, 0, z], sides: 7, lumps: 0.2, seed: k, bend: [0.05 * (d(k) - 0.5), 0.05 * (d(k + 4) - 0.5)], glow: g, stuff: 'plastic' });
  tongue(0.078, 0.4, 0, 0, '#ff7a26', 0.9, 1); tongue(0.055, 0.27, 0.045, 0.02, '#ff6a1c', 0.85, 11); tongue(0.045, 0.23, 0, 0.005, '#ffd27a', 1, 31); return b;
}
/** a rope 1 m long in a stretched thing (z from -0.5 to 0.5): it hangs through by `sag`. rx, ry: half its thickness in the measures of the thing */
export function rope(b, y, rx, ry, sag, colour) {
  const P = [], n = 10, k = 5, at = (i, j) => { const z = i / n - 0.5, a = j / k * TAU; return [rx * sin(a), y - sag * (1 - 4 * z * z) + ry * cos(a), z]; }; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) P.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1)); return b.tris(P, colour, { angle: 1.4, stuff: 'cloth' });
}
/** a soft ball for clouds and smoke: 84 triangles, its outline is hidden by `soft` anyway. Radius r, stretched by [x, y, z] */
export const puff = (b, d, r, [sx, sy, sz], colour, o) => lumpy(b, d, [0, 0.2, 0.42, 0.65, 0.86, 1].map((t) => [r * sin(PI * t), -r * sy * cos(PI * t)]), colour, { sides: 9, swell: (a) => hypot(sx * sin(a), sz * cos(a)), angle: 1.6, stuff: 'plain', ...o });
/** a small round-headed tree whose twigs stand on edge as well as flat, so that it is full from every side. crown: [[x, y, z, radius], …], fork: where the trunk divides */
export function roundtree(b, d, { trunk = 0.13, fork = 1.2, crown, bark = '#6b5846', leaf = 'twig', colour = 'tint', cards = 84, size = 0.37, far = false } = {}) {
  const low = min(...crown.map((q) => q[1] - q[3])), high = max(...crown.map((q) => q[1] + q[3])), mid = crown.reduce((m, q) => m.map((v, i) => v + q[i] / crown.length), [0, 0, 0]); mid[1] -= 0.3; const top = [0.1 * (d(1) - 0.5), fork, 0.1 * (d(2) - 0.5)];
  b.limb([[0, -0.1, 0], [0, 0.12, 0], [0.06 * (d(3) - 0.5), fork * 0.55, 0.05 * (d(4) - 0.5)], top], trunk * 1.2, trunk * 0.7, bark, { stuff: 'bark', foot: 1.45, sides: far ? 5 : 9, knob: 0.05 });
  crown.forEach(([x, y, z, r], i) => {
    const k = i * 200 + 10; for (let j = 0; j < (far ? 1 : 4); j++) { const a = j * 1.9 + 6 * d(k + j), u = far ? 0 : r * 0.62; b.limb([top, [lerp(top[0], x, 0.5) + 0.3 * u * sin(a), lerp(top[1], y, 0.5), lerp(top[2], z, 0.5) + 0.3 * u * cos(a)], [x + u * sin(a), y + r * (0.45 * d(k + 9 + j) - 0.05), z + u * cos(a)]], trunk * 0.42, 0.01, bark, { stuff: 'bark', sides: far ? 3 : 4 }); }
    const n = Math.round(cards * r * r / 0.5 * (far ? 0.4 : 1)); for (let j = 0; j < n; j++) {
      const e = d(k + 20 + j), f = d(k + 600 + j), g = d(k + 1200 + j), u = 1 - 2 * (j + 0.5) / n, a = j * 2.39996 + e, h = Math.sqrt(1 - u * u), R = r * (e < 0.3 ? 0.5 : 0.8) * (1 + 0.16 * sin(a * 2 + i) * h), s = size * (0.7 + 0.6 * f) * (far ? 1.7 : 1), X = h * sin(a), Z = h * cos(a), hang = u < -0.1 || f < 0.25 && u < 0.6, lean = hang ? 2.25 + 0.6 * (g - 0.5) : 0.15 + 0.75 * (1 - max(u, 0)) + 0.7 * (g - 0.5), P = [x + X * R, y + u * R * 0.9, z + Z * R];
      b.card(leaf, s, s, colour, { at: [P[0] - 0.3 * s * X, P[1] + (hang ? 0.35 : -0.45) * s, P[2] - 0.3 * s * Z], turn: a + 1.6 * (e - 0.5), lean: [lean, 1.2 * (g - 0.5)], round: mid, sway: 0.4, bend: far ? 0 : 0.4, shade: clamp(0.42 + 0.34 * (P[1] - low) / (high - low) + 0.3 * (R / r) * (0.35 + 0.65 * max(0, u))), hue: [0.8 + 0.2 * f, 0.84 + 0.16 * f, 0.7 + 0.3 * g] });
    } }); return b;
}
/** the Earth as a disc of 1 m radius that looks to -z, half in the night. sun: where the light comes from. Seas, land, ice and weather are worked out here for each small face; the colours are light already, so it needs glow */
export function planet(b, sun) {
  const N = noise(5, 'land'), W = noise(9, 'weather'), f3 = (n, x, y, z, k) => 0.5 * n(x * k + 7 * z, y * k - 3 * z) + 0.3 * n(y * k * 2.1 + 4, z * k * 2.1 + x * 2) + 0.2 * n(x * k * 4.3 - z * 5, y * k * 4.3 + 9), L = hypot(...sun), S = sun.map((v) => v / L), sets = new Map(), rings = 30, sides = 84, mix3 = (a, c, t) => a.map((v, i) => lerp(v, c[i], clamp(t))), P = (i, j) => { const r = sin(i / rings * PI / 2), a = j / sides * TAU; return [r * sin(a), r * cos(a), -Math.sqrt(max(0, 1 - r * r))]; };
  const see = (x, y, z) => { const lat = y * 0.92 - z * 0.38, land = f3(N, x, lat, z, 1.7) + 0.1, wet = f3(N, x + 5, lat, z, 3); let c = mix3([0.012, 0.045, 0.12], [0.02, 0.09, 0.17], land * 3 + 0.8); if (land > 0.09) c = mix3([0.05, 0.085, 0.03], [0.24, 0.17, 0.09], clamp(2.2 * wet + 1.2 - 3.4 * Math.abs(Math.abs(lat) - 0.42))); if (Math.abs(lat) > 0.86 + 0.12 * wet) c = [0.7, 0.75, 0.8];
    const swirl = f3(W, x + 0.35 * W(x * 2, lat * 3), lat * 1.8 + 0.3 * W(lat * 2.4, x * 1.6), z, 2.4); c = mix3(c, [0.78, 0.8, 0.83], (swirl - 0.02) * 3.4); const e = clamp((x * S[0] + y * S[1] + z * S[2]) * 1.15 + 0.06), rim = (1 + z) ** 3; c = mix3(c, [0.24, 0.42, 0.75], 0.2 + 0.7 * rim); return c.map((v) => v * e ** 0.8 * 1.15 + 0.0015); };
  const put = (T, m) => { const c = see(...m), hex = '#' + c.map((v) => Math.round(255 * clamp(v) ** 0.4545 / 7) * 7).map((v) => min(255, v).toString(16).padStart(2, '0')).join(''); if (!sets.has(hex)) sets.set(hex, []); sets.get(hex).push(...T); };
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const A = P(i, j), B = P(i, j + 1), D = P(i + 1, j + 1), E = P(i + 1, j), m = [0, 1, 2].map((k) => (A[k] + B[k] + D[k] + E[k]) / 4), l = hypot(...m), q = m.map((v) => v / l); put(i ? [...A, ...D, ...B, ...A, ...E, ...D] : [...A, ...E, ...D], q); }
  for (const [hex, T] of sets) b.tris(T, hex, { glow: 1, stuff: 'plastic', angle: 0.01 }); return b;
}
/** a small angular stone for places that need hundreds of them: 26 triangles (sides 5) or more */
export const chip = (b, d, r, colour, o = {}) => lumpy(b, d, [[0.55, -0.45], [1, -0.1], [0.86, 0.38], [0, 0.62]].map(([q, y], i) => [q * r * (0.85 + 0.3 * d((o.seed ?? 0) + 11 + i)), y * r]), colour, { sides: 5, lumps: 0.35, angle: 0.5, stuff: 'rock', ...o });
/** a print in dust, 1 × 1 × 1: soft ribs across it, round ends */
export function print(b) {
  const n = 22, P = [], at = (i, s) => { const t = i / n - 0.5, w = 0.5 * Math.sqrt(max(0, 1 - Math.abs(2 * t) ** 6)); return [s * w, 0.72 + 0.28 * cos(t * TAU * 5.5), t]; }; for (let i = 0; i < n; i++) { const A = at(i, -1), B = at(i + 1, -1), D = at(i + 1, 1), E = at(i, 1); P.push(...A, ...B, ...D, ...A, ...D, ...E); } return b.tris(P, 'tint', { angle: 0.9, stuff: 'regolith' });
}
/** a volcano: a cone with gullies that widen downwards, a torn rim, a glowing throat, thin streams of lava in the gullies that face -z. rings: [[radius, height], …] from the foot */
export function volcano(b, d) {
  const N = noise(3, 'slope'), n = 56, K = 13, foot = 17, spot = (k, i) => { const t = k / K, j = i % n, a = j / n * TAU, r0 = lerp(foot, 3.9, t ** 0.62), y0 = 15.4 * t ** 1.18, x = sin(a), z = cos(a), g = N(x * 4.5 + 3, z * 4.5) * 0.6 + 0.4 * N(x * 11, z * 11 + 7), rough = N(x * 6 + t * 5, z * 6 - t * 4), r = r0 * (1 + 0.13 * g * (1 - 0.6 * t) + 0.05 * rough); return [r * x, y0 + (k === K ? 1.1 * N(x * 3 + 9, z * 3) + 0.5 * rough : k ? 0.5 * rough : 0), r * z]; }, sets = [[], [], []], T = [], G = [];
  for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) { const A = spot(k, i), B = spot(k, i + 1), D = spot(k + 1, i + 1), E = spot(k + 1, i); sets[k > 9 ? 2 : k > 4 ? 1 : 0].push(...A, ...B, ...D, ...A, ...D, ...E); }
  sets.forEach((S, i) => b.tris(S, ['#403a39', '#463c39', '#4d3d38'][i], { angle: 0.9, stuff: 'clinker', shade: 0.95 }));
  for (let i = 0; i < n; i++) { const A = spot(K, i), B = spot(K, i + 1), q = (p, f, y) => [p[0] * f, y, p[2] * f]; T.push(...A, ...B, ...q(B, 0.78, 13.6), ...A, ...q(B, 0.78, 13.6), ...q(A, 0.78, 13.6)); G.push(...q(A, 0.8, 13.7), ...q(B, 0.8, 13.7), 0, 13.6, 0); } b.tris(T, '#7a3a22', { angle: 0.9, stuff: 'clinker', glow: 0.35 }).tris(G, '#ff8a34', { glow: 1, stuff: 'plastic' });
  for (const [f, w, last] of [[27, 0.24, 0.5], [30, 0.13, 4], [23, 0.17, 3], [28.6, 0.09, 1.5], [34, 0.12, 6]]) { const S = [], at = (k, u) => { const t = k - Math.floor(k), i = f + 1.1 * N(k * 0.7 + f, 2), j = Math.floor(i), g = i - j, A = spot(Math.floor(k), j), B = spot(Math.floor(k), j + 1), D = spot(Math.min(K, Math.floor(k) + 1), j), E = spot(Math.min(K, Math.floor(k) + 1), j + 1), m = [0, 1, 2].map((q) => lerp(lerp(A[q], B[q], g), lerp(D[q], E[q], g), t)), l = hypot(B[0] - A[0], B[2] - A[2]); return [m[0] * 1.02 + u * (B[0] - A[0]) / l, m[1] + 0.16, m[2] * 1.02 + u * (B[2] - A[2]) / l]; };
    for (let k = K - 0.01; k > last; k -= 0.5) { const wide = (q) => w * (1 + 0.09 * (K - q)) * (0.45 + 1.1 * d((q * 10 | 0) + f)), a = k, c = max(last, k - 0.5), A = at(c, -wide(c)), B = at(c, wide(c)), D = at(a, wide(a)), E = at(a, -wide(a)); S.push(...A, ...B, ...D, ...A, ...D, ...E); } for (let q = 0; q < S.length; q += 18) b.tris(S.slice(q, q + 18), ['#ff7422', '#e2500f', '#ff8a38', '#b8370a'][Math.floor(4 * d(q + f * 7))], { glow: 0.62 + 0.25 * d(q + f), stuff: 'clinker' }); }
  return b;
}
