// ─────────────────────────────────────────────────────────────────────────────
// stuff.js — what things are made of. All pictures of materials are drawn once by the graphics chip when the page starts and shared by all places.
//
// There are two stacks of pictures, one layer per material, each layer repeats without a seam:
//   colour   red, green, blue as a FACTOR on the colour of the thing (its average is worked out and divided away, so a thing keeps its tint), and height
//   relief   slope of the surface in x and y, roughness, and how deep a spot lies (a crack is darker)
//
// STUFF is the list the places use by name. One layer can serve several: 'plastic' is painted metal with less relief.
//   layer     which picture        size   metres until it repeats     bump   strength of the relief
//   rough     [lowest, highest]    metal  0..1                        wear   0..1 how much edges are rubbed off and the foot gets dirty
//   vary      0..1 how much of the picture's own light and dark comes through (1 = all)      grain: true = the picture has a direction, it is laid along the longest side
// A new material: draw it in `picture()` under a new number, add a line to STUFF. Nothing else.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { MORE } from './looks-2.js';
import { MATERIALS } from './looks-3.js';

// Pictures drawn in this file come first, then those of other files (looks-2.js, looks-3.js), each with its own small program and only when a place first needs it
const OWN = 26, EXTRA = [...Object.entries(MORE).filter(([, m]) => m.glsl).map(([name, m]) => ({ name, deep: m.deep, glsl: m.glsl })), ...Object.entries(MATERIALS).map(([name, m]) => ({ name, deep: m[4], glsl: m[5] }))];
export const LAYERS = OWN + EXTRA.length;
const layerOf = (name) => OWN + EXTRA.findIndex((e) => e.name === name);
const S = (layer, size, bump, rough, o = {}) => ({ layer, size, bump, rough, metal: 0, wear: 0.4, vary: 1, grain: false, ...o });
export const STUFF = {
  plain: S(9, 1.6, 0.25, [0.55, 0.8], { vary: 0.45 }),            // whatever nobody named: matt, a little uneven
  grass: S(0, 1.0, 1, [0.75, 1]), soil: S(1, 1.7, 1, [0.8, 1]), sand: S(2, 1.9, 0.8, [0.8, 1]), rock: S(3, 2.2, 1, [0.6, 0.95]), gravel: S(4, 1.3, 1, [0.6, 0.95]), snow: S(5, 2.4, 0.7, [0.45, 0.85], { wear: 0 }),
  bark: S(6, 0.9, 1, [0.8, 1], { grain: true, wear: 0.2 }), wood: S(7, 1.1, 0.7, [0.55, 0.85], { grain: true, wear: 0.7 }), lacquer: S(7, 1.1, 0.25, [0.22, 0.4], { grain: true, wear: 0.35, vary: 0.8 }), painted: S(7, 1.1, 0.5, [0.45, 0.7], { grain: true, wear: 0.9, vary: 0.45 }),
  boards: S(20, 1.2, 1, [0.6, 0.9], { grain: true, wear: 0.5 }), brick: S(8, 0.96, 1, [0.75, 0.95]), plaster: S(9, 2.2, 0.8, [0.75, 0.95], { wear: 0.6 }), concrete: S(10, 2.4, 0.8, [0.65, 0.95], { wear: 0.6 }),
  metal: S(11, 1.2, 0.6, [0.3, 0.55], { wear: 0.8 }), steel: S(11, 1.2, 0.5, [0.25, 0.5], { metal: 1, wear: 0 }), plastic: S(11, 1, 0.15, [0.28, 0.42], { vary: 0.3, wear: 0 }), rust: S(12, 1.1, 1, [0.65, 1]),
  cloth: S(13, 0.2, 0.6, [0.8, 1], { wear: 0 }), tiles: S(14, 1.2, 1, [0.35, 0.75]), asphalt: S(15, 1.4, 1, [0.7, 0.95]), litter: S(16, 1.15, 1, [0.7, 1]), moss: S(19, 0.55, 1, [0.85, 1]), straw: S(21, 0.8, 1, [0.75, 1], { grain: true }), roof: S(22, 1.2, 1, [0.6, 0.9]), ice: S(23, 3, 0.6, [0.12, 0.42]),
  skin: S(5, 0.5, 0.12, [0.4, 0.6], { vary: 0.4, wear: 0 }),       // fruit, shells, wax: smooth and a bit glossy
  patchy: S(19, 0.55, 1, [0.85, 1]),                                // moss, but as a `top` it covers only about half: for stone that people walk on
  lava: S(24, 2.6, 1, [0.7, 1]),                                     // dark crust, glowing cracks: needs `glow` or `hot` on the paint
  palmtrunk: S(25, 0.95, 1, [0.8, 1], { wear: 0.1 }),              // rings of old leaves, across the trunk
  room: S(9, 1, 0, [0.08, 0.08], { vary: 0, wear: 0 }),            // a window with a room behind it (scene draws the room, there is no picture)
  waves: S(17, 3, 1, [0.05, 0.1]), noise: S(18, 8, 0, [1, 1]),
  ...Object.fromEntries(Object.entries(MATERIALS).map(([name, [size, bump, rough, o]]) => [name, S(layerOf(name), size, bump, rough, o)])),
};
for (const [n, { from, glsl, deep, size, bump, rough, ...o }] of Object.entries(MORE)) STUFF[n] = S(glsl ? layerOf(n) : STUFF[from].layer, size, bump, rough, o);
export const NAMES = Object.keys(STUFF), number = (name) => { const i = NAMES.indexOf(name); if (i < 0) throw new Error(`there is no material called "${name}"`); return i; };

const NOISE = /* glsl */`
  float rnd(ivec2 c, int s) { uvec3 p = uvec3(c + 4096, s) * uvec3(1597334677u, 3812015801u, 2798796415u); uint n = p.x ^ p.y ^ p.z; n = (n ^ (n >> 15)) * 747796405u; n = (n ^ (n >> 12)) * 2891336453u; return float((n ^ (n >> 16)) >> 8) / 16777215.0; }
  ivec2 wrap(ivec2 c, ivec2 n) { return ((c % n) + n) % n; }
  // soft bumps that repeat after n cells, -1..1
  float bumps(vec2 p, ivec2 n, int s) {
    ivec2 c = ivec2(floor(p)); vec2 f = p - vec2(c), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float v[4];
    for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1); float a = 6.2832 * rnd(wrap(c + o, n), s); v[k] = dot(vec2(cos(a), sin(a)), f - vec2(o)); }
    return 1.45 * mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
  }
  float fbm(vec2 uv, ivec2 n, int octaves, int s) { float a = 0.5, r = 0.0; for (int i = 0; i < octaves; i++) { r += a * bumps(uv * vec2(n), n, s + i); n *= 2; a *= 0.5; } return r; }
  // scattered points: x = metres to the nearest (in cells), y = second nearest, z = its number, w = which way
  vec4 cells(vec2 p, ivec2 n, int s, float loose) {
    ivec2 c = ivec2(floor(p)); vec2 f = p - vec2(c); vec4 r = vec4(9.0, 9.0, 0.0, 0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 o = ivec2(x, y), w = wrap(c + o, n); vec2 d = vec2(o) + 0.5 + loose * (vec2(rnd(w, s), rnd(w, s + 1)) - 0.5) - f; float l = length(d); if (l < r.x) { r.y = r.x; r.x = l; r.z = rnd(w, s + 2); r.w = atan(d.y, d.x); } else if (l < r.y) r.y = l; }
    return r;
  }
  // thin strokes (blades, needles, straw). n: how many across and along, lean: whole numbers only, or it would not repeat. → height, number
  vec2 strokes(vec2 uv, ivec2 n, int lean, int s, float thin) {
    vec2 p = vec2(uv.x + float(lean) * uv.y, uv.y) * vec2(n); ivec2 c = ivec2(floor(p)); float shift = rnd(wrap(ivec2(c.x, 0), n), s + 7); p.y += shift; c.y = int(floor(p.y)); vec2 f = p - vec2(c); ivec2 w = wrap(c, n);
    float k = rnd(w, s), bend = 0.3 * (rnd(w, s + 1) - 0.5) * sin(f.y * 3.14), across = abs(f.x - 0.5 - bend) / (thin * 0.5 * sin(3.14 * pow(f.y, 0.7)) + 0.001); return vec2(max(0.0, 1.0 - across * across) * (0.35 + 0.65 * k), rnd(w, s + 3));
  }`;

const PICTURE = /* glsl */`
  vec4 picture(int id, vec2 uv) { // colour factor, height 0..1
    vec3 c = vec3(1.0); float h = 0.5;
    if (id == 0) { // grass seen from above: strokes over each other, dark soil between them
      h = 0.1 + 0.12 * fbm(uv, ivec2(12), 3, 5); c = vec3(0.42, 0.36, 0.24); float big = fbm(uv, ivec2(3), 4, 9);
      for (int i = 0; i < 9; i++) { int n = 13 + 2 * i; vec2 p = uv * float(n) + vec2(0.37, 0.71) * float(i); ivec2 k = ivec2(floor(p));
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = k + ivec2(x, y), w = wrap(q, ivec2(n)); float t = 6.2832 * rnd(w, 90 + i), z = rnd(w, 60 + i); vec2 f = p - vec2(q) - 0.5 - 0.9 * (vec2(rnd(w, 40 + i), rnd(w, 50 + i)) - 0.5); f = mat2(cos(t), sin(t), -sin(t), cos(t)) * f;
          float l = f.x / (0.6 + 0.35 * z); f.y += 0.22 * l * l * (z - 0.5); float wd = 0.055 * (1.0 - l * l) * (0.7 + 0.6 * z) * (1.0 + 0.4 * l), v = 1.0 - abs(f.y) / max(wd, 0.0005); if (abs(l) >= 1.0 || v <= 0.0) continue; float hh = 0.2 + 0.06 * float(i) + 0.22 * z * (0.5 + 0.5 * l) + 0.06 * v; if (hh <= h) continue;
          h = hh; c = mix(vec3(0.66, 0.8, 0.46), vec3(1.25, 1.24, 0.98), fract(z * 11.0)) * (0.35 + 0.9 * hh) * (1.0 + 0.4 * big); if (fract(z * 7.0) > 0.88) c = vec3(1.5, 1.22, 0.78) * (0.4 + 0.7 * hh); } }
    } else if (id == 1) { // soil: crumbs of many sizes, a few stones
      float a = fbm(uv, ivec2(4), 6, 3); vec4 k = cells(uv * 26.0, ivec2(26), 4, 0.9), m = cells(uv * 60.0, ivec2(60), 8, 1.0), st = cells(uv * 9.0, ivec2(9), 12, 0.9);
      h = 0.4 + 0.35 * a + 0.16 * (0.6 - k.x) + 0.1 * (0.6 - m.x); c = vec3(1.0) * (0.75 + 0.5 * h + 0.18 * (k.z - 0.5)) * (1.0 + 0.3 * a);
      if (st.z > 0.72) { float r = (0.07 + 0.13 * fract(st.z * 37.0)) * (1.0 + 0.2 * sin(st.w * 2.0 + st.z * 40.0) + 0.06 * sin(st.w * 5.0 + st.z * 9.0)), y = 1.0 - st.x / r; if (y > 0.0) { h = max(h, 0.5 + 0.35 * sqrt(y)); c = mix(c, vec3(1.15, 1.18, 1.2) * (0.7 + 0.5 * fract(st.z * 91.0)), smoothstep(0.0, 0.2, y)); } }
    } else if (id == 2) { // sand: soft ripples, grains
      float w = fbm(uv, ivec2(3), 3, 2), r = sin(6.2832 * (uv.y * 11.0 + uv.x * 2.0 + 1.6 * w)), g = rnd(ivec2(uv * 1024.0), 5), g2 = bumps(uv * 170.0, ivec2(170), 6), e = fbm(uv, ivec2(9), 4, 12);
      h = 0.5 + 0.13 * (r * 0.5 + 0.5 * r * abs(r)) * (0.6 + 0.8 * w) + 0.14 * w + 0.1 * e + 0.05 * g2; c = vec3(1.0) * (0.96 + 0.1 * r * 0.4 + 0.12 * e + 0.09 * g2) * (0.93 + 0.14 * g); if (g > 0.985) c *= 0.62; if (g < 0.012) c *= 1.3; c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.94), w + 0.5);
    } else if (id == 3) { // rock: layers of ridges, cracks
      vec2 q = uv + 0.06 * vec2(fbm(uv, ivec2(4), 4, 1), fbm(uv, ivec2(4), 4, 5)); float a = fbm(q, ivec2(3), 7, 2), r1 = abs(fbm(q, ivec2(3, 5), 6, 9)), r2 = abs(fbm(q, ivec2(8), 5, 19)), pit = fbm(uv, ivec2(30), 4, 27); vec4 k = cells(q * 5.0, ivec2(5), 7, 1.0); float crack = smoothstep(0.0, 0.045, r1 + 0.02) * mix(1.0, smoothstep(0.0, 0.03, k.y - k.x), step(0.55, k.z)), fine = smoothstep(0.0, 0.05, r2 + 0.01);
      h = 0.38 + 0.42 * a + 0.2 * r1 + 0.12 * r2 + 0.1 * pit + 0.1 * (k.z - 0.5); h *= mix(0.7, 1.0, crack) * mix(0.92, 1.0, fine); c = mix(vec3(0.78, 0.8, 0.85), vec3(1.18, 1.12, 1.02), clamp(0.9 * a + 0.5 + 0.35 * (k.z - 0.5), 0.0, 1.0)) * (0.7 + 0.55 * h) * mix(0.6, 1.0, crack) * mix(0.88, 1.0, fine) * (1.0 + 0.25 * pit); float li = fbm(uv, ivec2(6), 6, 31); c = mix(c, vec3(1.3, 1.32, 1.12), 0.5 * smoothstep(0.2, 0.3, li + 0.15 * pit)); c = mix(c, vec3(0.5, 0.5, 0.48), 0.5 * smoothstep(0.2, 0.36, -li));
    } else if (id == 4) { // gravel: two sizes of pebbles
      vec4 a = cells(uv * 13.0, ivec2(13), 3, 0.8), b = cells(uv * 34.0, ivec2(34), 6, 0.9); float ya = clamp(min((a.y - a.x) * 2.2, 1.25 - 2.0 * a.x), 0.0, 1.0), yb = clamp(min((b.y - b.x) * 2.0, 1.3 - 2.0 * b.x), 0.0, 1.0), big = step(0.42, a.z); ya = sqrt(ya) * big; yb = sqrt(yb) * 0.42;
      h = max(ya * (0.7 + 0.3 * a.z), yb); float z = ya > yb ? a.z : b.z; c = mix(vec3(0.72, 0.74, 0.78), vec3(1.3, 1.24, 1.12), fract(z * 17.3)) * (0.3 + 0.8 * smoothstep(0.0, 0.5, h)); c *= 1.0 + 0.2 * fbm(uv, ivec2(40), 2, 14);
    } else if (id == 5) { // snow
       // blown by the wind: soft mounds, low torn ridges, clumps, grains. Bluish in the hollows
      float a = fbm(uv, ivec2(3), 5, 4), g = rnd(ivec2(uv * 512.0), 3), w = fbm(uv, ivec2(4), 3, 21), ridge = 1.0 - abs(fbm(uv + 0.05 * w, ivec2(3, 9), 4, 33)) * 2.6; vec4 k = cells(uv * 34.0 + 0.8 * a, ivec2(34), 9, 1.0); float clump = max(0.0, 0.5 - k.x) * step(0.55, k.z) * smoothstep(-0.15, 0.3, w);
      h = clamp(0.4 + 0.3 * a + 0.16 * max(ridge, 0.0) + 0.22 * clump + 0.05 * bumps(uv * 110.0, ivec2(110), 8), 0.0, 1.0); c = mix(vec3(0.74, 0.82, 0.93), vec3(1.05, 1.04, 1.02), smoothstep(0.25, 0.68, h)) * (0.93 + 0.12 * g);
    } else if (id == 6) { // bark: long plates with deep furrows, runs along y
      vec2 q = uv + vec2(0.05 * fbm(uv, ivec2(4, 3), 4, 2), 0.03 * fbm(uv, ivec2(6), 2, 8)); vec4 k = cells(vec2(q.x * 11.0, q.y * 2.0), ivec2(11, 2), 5, 1.0), k2 = cells(vec2(q.x * 23.0, q.y * 6.0), ivec2(23, 6), 9, 1.0); float rg = abs(fbm(q, ivec2(9, 2), 4, 33)), fi = fbm(q, ivec2(48, 7), 4, 12), f = smoothstep(0.0, 0.34, k.y - k.x + 0.25 * fi) * smoothstep(0.0, 0.13, rg + 0.05), f2 = smoothstep(0.0, 0.3, k2.y - k2.x + 0.3 * fi);
      h = 0.1 + 0.5 * f * (0.6 + 0.4 * f2) + 0.34 * fi * (0.4 + 0.6 * f) + 0.1 * k.z; c = mix(vec3(0.4, 0.36, 0.33), vec3(1.25, 1.2, 1.12), smoothstep(0.08, 0.72, h)) * (0.85 + 0.3 * k2.z) * (1.0 + 0.3 * fi); c = mix(c, vec3(0.85, 1.05, 0.68) * (0.6 + 0.8 * h), 0.5 * smoothstep(0.1, 0.35, fbm(uv, ivec2(4), 5, 40)));
    } else if (id == 7 || id == 20) { // wood: year rings cut lengthwise along y, pores, a knot here and there. 20: boards with gaps between them
      float board = 0.0, gap = 1.0, off = 0.0; vec2 q = uv; if (id == 20) { float n = 6.0; board = floor(uv.x * n); float f = fract(uv.x * n); gap = smoothstep(0.0, 0.05, min(f, 1.0 - f)); off = rnd(ivec2(int(board), 3), 5); q.y = fract(q.y + off); float e = abs(fract(q.y) - 0.5); gap *= smoothstep(0.497, 0.488, e); }
      ivec2 kc = ivec2(0); float wx = fbm(q, ivec2(3, 1), 3, 2 + int(board)), a = q.x * 9.0 + 2.2 * wx; vec4 k = cells(vec2(q.x * 3.0, q.y * 2.0), ivec2(3, 2), 14, 0.8); float kn = k.z > 0.72 ? exp(-k.x * k.x * 70.0) : 0.0; a += 3.0 * kn;
      float ring = 0.5 + 0.5 * sin(6.2832 * a * 2.0), fib = bumps(q * vec2(130.0, 5.0), ivec2(130, 5), 21), fib2 = bumps(q * vec2(60.0, 3.0), ivec2(60, 3), 25); ring = pow(ring, 1.8); h = 0.62 - 0.16 * ring + 0.1 * fib + 0.07 * fib2 - 0.25 * kn; c = mix(vec3(1.06, 1.04, 1.0), vec3(0.82, 0.76, 0.68), ring * 0.6 + 0.12) * (1.0 + 0.16 * fib + 0.1 * fib2) * mix(1.0, 0.4, kn); c *= 1.0 + 0.24 * fbm(uv, ivec2(3), 3, 50);
      if (id == 20) { c *= 0.82 + 0.36 * off; h = mix(0.05, h, gap); c *= mix(0.3, 1.0, gap); }
    } else if (id == 8) { // bricks, 24 × 8 cm with their joints
      vec2 p = uv * vec2(4.0, 12.0); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0); ivec2 b = wrap(ivec2(floor(p)), ivec2(4, 12)); vec2 f = fract(p), m = min(f, 1.0 - f) * vec2(0.24, 0.08); float wob = 0.0016 * fbm(uv, ivec2(24), 3, 4), e = smoothstep(0.004, 0.0085, min(m.x, m.y) + wob), r = rnd(b, 5), a = fbm(uv, ivec2(20), 4, 9);
      h = mix(0.25 + 0.08 * a, 0.7 + 0.12 * (r - 0.5) + 0.12 * a, e); c = mix(vec3(1.05, 1.15, 1.2) * (0.95 + 0.4 * a), mix(vec3(0.72, 0.66, 0.68), vec3(1.2, 1.08, 1.0), r) * (1.0 + 0.45 * a), e);
    } else if (id == 9) { // plaster: trowel marks, stains, a hair crack
      float a = fbm(uv, ivec2(3), 6, 3), b = fbm(uv + 0.04 * a, ivec2(14, 9), 4, 8); vec4 k = cells((uv + 0.06 * a) * 2.0, ivec2(2), 6, 1.0); float cr = smoothstep(0.0, 0.012, k.y - k.x) + step(0.5, fbm(uv, ivec2(4), 2, 30) + 0.5); cr = min(cr, 1.0); h = 0.55 + 0.16 * a + 0.13 * b; h *= mix(0.75, 1.0, cr); c = vec3(1.0) * (0.98 + 0.13 * a + 0.07 * b) * mix(0.72, 1.0, cr); c *= mix(vec3(1.0), vec3(1.0, 0.95, 0.86), clamp(a, 0.0, 1.0));
    } else if (id == 10) { // concrete: clouds, small holes, the line of the formwork
      float a = fbm(uv, ivec2(2), 6, 5), b = fbm(uv, ivec2(30), 3, 7); vec4 k = cells(uv * 22.0, ivec2(22), 3, 1.0); float hole = k.z > 0.8 ? smoothstep(0.12 * fract(k.z * 53.0), 0.14 * fract(k.z * 53.0) + 0.02, k.x) : 1.0; float seam = smoothstep(0.0, 0.006, abs(fract(uv.y * 2.0) - 0.5) + 0.002 * b);
      h = (0.6 + 0.12 * a + 0.07 * b) * mix(0.55, 1.0, hole) * mix(0.82, 1.0, seam); c = vec3(1.0) * (0.97 + 0.28 * a + 0.1 * b) * mix(0.5, 1.0, hole) * mix(0.78, 1.0, seam);
    } else if (id == 11) { // paint on metal: dents, thin scratches
      float a = fbm(uv, ivec2(3), 5, 6), p = bumps(uv * 80.0, ivec2(80), 3), s1 = strokes(uv, ivec2(23, 3), 2, 60, 0.05).x, s2 = strokes(uv.yx, ivec2(19, 4), 1, 70, 0.05).x; float s = max(s1, s2); h = 0.6 + 0.09 * a + 0.02 * p - 0.12 * s; c = vec3(1.0) * (1.0 + 0.12 * a) * (1.0 - 0.16 * s);
    } else if (id == 12) { // rust
      float a = fbm(uv, ivec2(4), 6, 4), b = fbm(uv, ivec2(22), 4, 9); vec4 k = cells(uv * 30.0, ivec2(30), 5, 1.0); h = 0.45 + 0.3 * a + 0.2 * b + 0.08 * k.z; c = mix(vec3(0.5, 0.42, 0.42), vec3(1.5, 1.12, 0.72), smoothstep(-0.25, 0.35, a + 0.4 * b)) * (0.8 + 0.4 * k.z);
    } else if (id == 13) { // cloth: threads over and under
      vec2 p = uv * 64.0, f = fract(p) - 0.5; ivec2 k = ivec2(floor(p)); bool over = ((k.x + k.y) & 1) == 0; float u = over ? f.x : f.y, w = over ? f.y : f.x, a = fbm(uv, ivec2(2), 4, 4); h = 0.35 + 0.5 * (1.0 - 3.2 * u * u) * (0.6 + 0.4 * cos(w * 3.14)) + 0.12 * a; c = vec3(1.0) * (0.62 + 0.5 * h) * (0.94 + 0.12 * rnd(over ? ivec2(k.x, 0) : ivec2(0, k.y), 3)) * (1.0 + 0.15 * a);
    } else if (id == 14) { // paving slabs 40 × 40 cm
      vec2 p = uv * 3.0; p.x += 0.5 * mod(floor(p.y), 2.0) * 0.0; ivec2 b = wrap(ivec2(floor(p)), ivec2(3)); vec2 f = fract(p); float a = fbm(uv, ivec2(6), 5, 6), e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.4 + 0.0035 * a, r = rnd(b, 8), j = smoothstep(0.004, 0.011, e); h = mix(0.2, 0.66 + 0.1 * (r - 0.5) + 0.1 * a + 0.05 * smoothstep(0.0, 0.03, e), j); c = mix(vec3(0.42, 0.4, 0.37), vec3(1.0) * (0.84 + 0.32 * r) * (1.0 + 0.3 * a), j);
    } else if (id == 15) { // asphalt: grit in tar, a crack
      vec4 a = cells(uv * 120.0, ivec2(120), 5, 0.9), b = cells(uv * 190.0, ivec2(190), 9, 1.0); float w = fbm(uv, ivec2(3), 5, 7); vec4 k = cells((uv + 0.09 * w) * 2.0, ivec2(2), 21, 1.0); float cr = max(smoothstep(0.001, 0.007, k.y - k.x), step(-0.12, w)); float g = clamp(1.0 - 1.7 * a.x, 0.0, 1.0); h = 0.42 + 0.24 * g * a.z + 0.08 * (1.0 - b.x) + 0.22 * w; c = mix(vec3(0.8, 0.81, 0.84), vec3(1.34, 1.32, 1.28), g * step(0.74, a.z)) * (0.85 + 0.3 * b.z) * (1.0 + 0.35 * w) * mix(0.42, 1.0, cr);      // the crack is only dark: as a groove its wet rims shone white
    } else if (id == 16) { // fallen leaves and needles
      h = 0.1 + 0.1 * fbm(uv, ivec2(14), 3, 5); c = vec3(0.4, 0.34, 0.28);
      for (int i = 0; i < 4; i++) { int n = 34 + 7 * i; vec2 b = strokes(i % 2 == 0 ? uv : uv.yx, ivec2(n, 11 + i), i - 1, 30 + i * 11, 0.2); if (b.x * 0.4 > h) { h = b.x * 0.4; c = mix(vec3(0.75, 0.55, 0.38), vec3(1.15, 0.85, 0.55), b.y); } }
      for (int i = 0; i < 5; i++) { int n = 7 + 2 * i; vec2 p = uv * float(n) + vec2(0.37, 0.71) * float(i); ivec2 k = ivec2(floor(p));
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = k + ivec2(x, y), w = wrap(q, ivec2(n)); if (rnd(w, 80 + i) < 0.22) continue; float t = 6.2832 * rnd(w, 90 + i), z = rnd(w, 60 + i); vec2 f = p - vec2(q) - 0.5 - 0.8 * (vec2(rnd(w, 40 + i), rnd(w, 50 + i)) - 0.5); f = mat2(cos(t), sin(t), -sin(t), cos(t)) * f;
          float l = f.x / (0.36 + 0.14 * z), wd = (0.13 + 0.1 * z) * (1.0 - l * l) * (1.0 + 0.2 * sin(l * 16.0)) * (0.8 + 0.35 * l), v = 1.0 - abs(f.y) / max(wd, 0.001); if (abs(l) >= 1.0 || v <= 0.0) continue; float hh = 0.28 + 0.1 * float(i) + 0.05 * rnd(w, 70) + 0.1 * (z - 0.5) * l + 0.09 * sqrt(v); if (hh <= h) continue;
          h = hh; c = mix(mix(vec3(0.62, 0.46, 0.36), vec3(1.45, 1.05, 0.62), z), vec3(1.05, 0.66, 0.4), step(0.8, fract(z * 7.0))) * (0.72 + 0.3 * sqrt(v)) * (0.75 + 0.08 * float(i)); if (abs(f.y) < 0.012) c *= 0.7; } }
    } else if (id == 17) { // water: height of small waves; red holds the net of light on the bottom
      float a = 0.0; for (int i = 0; i < 9; i++) { vec2 k = floor(vec2(rnd(ivec2(i, 1), 3), rnd(ivec2(i, 2), 3)) * 9.0 - 4.0) + vec2(1.0, float(i) - 3.0); a += sin(6.2832 * (dot(k, uv) + rnd(ivec2(i, 3), 3)) + 1.2 * bumps(uv * 4.0, ivec2(4), i)) / (2.0 + length(k)); } h = 0.5 + 0.3 * a + 0.12 * fbm(uv, ivec2(8), 4, 40);
      vec2 q = uv + 0.05 * vec2(bumps(uv * 5.0, ivec2(5), 2), bumps(uv * 5.0, ivec2(5), 3)); vec4 k = cells(q * 6.0, ivec2(6), 8, 0.9); float n = 1.0 - smoothstep(0.0, 0.22, k.y - k.x); c = vec3(0.25 + 2.4 * n * n * n);
    } else if (id == 18) { // plain noise for clouds, stains and borders: three kinds
      c = 1.0 + 1.5 * vec3(fbm(uv, ivec2(4), 7, 3), fbm(uv, ivec2(9), 6, 23), fbm(uv, ivec2(2), 4, 43)); h = 0.5 + 0.75 * fbm(uv, ivec2(24), 4, 63);
    } else if (id == 19) { // moss: cushions of tiny stars
      vec4 a = cells(uv * 9.0, ivec2(9), 4, 1.0), b = cells(uv * 55.0, ivec2(55), 7, 1.0); float w = fbm(uv, ivec2(5), 4, 3); h = 0.35 + 0.3 * (0.7 - a.x) + 0.25 * (0.6 - b.x) + 0.25 * w; c = mix(vec3(0.5, 0.56, 0.4), vec3(1.25, 1.25, 0.95), clamp(h * 1.3 - 0.1, 0.0, 1.0)) * (0.8 + 0.4 * b.z);
    } else if (id == 21) { // straw, thatch: stalks along y
      h = 0.1; c = vec3(0.35, 0.3, 0.22); for (int i = 0; i < 6; i++) { vec2 b = strokes(uv, ivec2(34 + 6 * i, 3 + i), i % 3 == 0 ? 1 : 0, 20 + i * 9, 0.75); float y = b.x * (0.5 + 0.1 * float(i)); if (y > h) { h = y; c = mix(vec3(0.75, 0.68, 0.55), vec3(1.35, 1.25, 1.0), b.y) * (0.55 + 0.6 * y); } }
    } else if (id == 22) { // roof tiles, each lying on the one below
      vec2 p = uv * vec2(5.0, 4.0); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0); ivec2 b = wrap(ivec2(floor(p)), ivec2(5, 4)); vec2 f = fract(p); float a = fbm(uv, ivec2(14), 4, 6), r = rnd(b, 8), arc = f.y - 0.12 * (1.0 - pow(abs(f.x * 2.0 - 1.0), 2.0)), gap = smoothstep(0.0, 0.04, min(f.x, 1.0 - f.x)); h = (0.85 - 0.5 * f.y + 0.05 * r + 0.08 * a) * mix(0.6, 1.0, gap) * smoothstep(-0.02, 0.05, f.y); c = mix(vec3(0.74, 0.68, 0.68), vec3(1.2, 1.12, 1.04), r) * (1.0 + 0.4 * a) * mix(0.55, 1.0, gap) * mix(0.45, 1.0, smoothstep(0.0, 0.1, f.y));
    } else if (id == 24) { // lava: plates of crust, drifting apart, and what shows between them
      vec2 q = uv + 0.09 * vec2(fbm(uv, ivec2(4), 4, 1), fbm(uv, ivec2(4), 4, 5)); vec4 k = cells(q * 4.0, ivec2(4), 7, 1.0), k2 = cells(q * 11.0, ivec2(11), 17, 1.0); float a = fbm(uv, ivec2(6), 5, 9), r = abs(fbm(q, ivec2(9, 7), 4, 13)), heat = max(1.0 - smoothstep(0.0, 0.13 + 0.12 * a, k.y - k.x), 0.7 * (1.0 - smoothstep(0.0, 0.07, k2.y - k2.x)) * smoothstep(-0.1, 0.25, a));
      h = mix(0.55 + 0.25 * a + 0.25 * r + 0.1 * (k.z - 0.5), 0.12, heat); c = mix(vec3(0.045, 0.08, 0.13) * (0.7 + 0.8 * a + 0.5 * k2.z), vec3(1.5, 1.9, 1.5) * (0.35 + 0.65 * heat), smoothstep(0.1, 0.75, heat));
    } else if (id == 25) { // trunk of a palm: the scars of old leaves, not quite level, not equally far apart
      float w = fbm(uv, ivec2(3, 4), 4, 3), y = uv.y * 9.0 + 0.55 * w, f = fract(y), n = rnd(wrap(ivec2(0, int(floor(y))), ivec2(1, 9)), 4), fib = bumps(uv * vec2(70.0, 9.0), ivec2(70, 9), 21), split = smoothstep(0.0, 0.05, abs(bumps(uv * vec2(14.0, 9.0), ivec2(14, 9), 27)) + 0.02), line = smoothstep(0.0, 0.16, f) * smoothstep(1.0, 0.93, f);
      h = (0.35 + 0.3 * f * (0.5 + 0.5 * n) + 0.12 * fib + 0.14 * w) * mix(0.55, 1.0, line) * mix(0.75, 1.0, split); c = mix(vec3(0.5, 0.45, 0.4), vec3(1.14, 1.1, 1.04), smoothstep(0.12, 0.6, h)) * (0.86 + 0.28 * n) * (1.0 + 0.25 * fib);
    } else { // ice: white cracks in clear blue, scratches
      vec2 q = uv + 0.07 * vec2(fbm(uv, ivec2(3), 4, 1), fbm(uv, ivec2(3), 4, 5)); vec4 k = cells(q * 3.0, ivec2(3), 7, 1.0), k2 = cells(q * 7.0, ivec2(7), 17, 1.0); float a = fbm(uv, ivec2(3), 5, 9), cr = 1.0 - smoothstep(0.0, 0.03, k.y - k.x), c2 = 1.0 - smoothstep(0.0, 0.02, k2.y - k2.x), s = strokes(uv, ivec2(20, 3), 2, 60, 0.05).x; h = 0.6 - 0.2 * cr - 0.07 * c2 - 0.06 * s + 0.08 * a; c = mix(vec3(0.72, 0.86, 0.95), vec3(1.05), clamp(a + 0.4, 0.0, 1.0)) + 0.75 * cr + 0.3 * c2 + 0.2 * s;
    }
    return vec4(max(c, 0.0), clamp(h, 0.0, 1.0));
  }`;

// how deep the relief of each layer is, in metres, and for how many metres one picture stands: together they give the slopes
const DEEP = [0.05, 0.03, 0.022, 0.09, 0.05, 0.12, 0.035, 0.004, 0.02, 0.01, 0.014, 0.006, 0.012, 0.003, 0.018, 0.0045, 0.03, 0.22, 0, 0.04, 0.014, 0.02, 0.05, 0.03, 0.07, 0.022, ...EXTRA.map((m) => m.deep)];
const WIDE = Array.from({ length: LAYERS }, (_, i) => Object.values(STUFF).find((s) => s.layer === i)?.size ?? 1.2);

let made = null;
/** the two stacks, made at the first call for this renderer → { colour, relief, mean } */
export function stuff(renderer, side = 512) {
  if (made?.side === side && made.renderer === renderer) return made; made?.free();
  const target = (name) => { const t = new THREE.WebGLArrayRenderTarget(side, side, LAYERS, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4 }); t.texture.name = name; t.texture.mipmapsAutoUpdate = false; return t; };
  const colour = target('stuff colour'), relief = target('stuff relief'), scene = new THREE.Scene(), camera = new THREE.Camera(), tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); tri.frustumCulled = false; scene.add(tri);
  const vertexShader = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const draw = mat(`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform int id; ${NOISE} ${PICTURE} void main() { vec4 p = picture(id, vUv); o = vec4(p.rgb * 0.4, p.a); }`, { id: { value: 0 } });
  const slope = mat(`precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv; out vec4 o; uniform int id; uniform float deep; uniform sampler2DArray from;
    float h(vec2 d) { return texture(from, vec3(vUv + d / ${side.toFixed(1)}, float(id))).a; }
    void main() { vec2 g = vec2(h(vec2(1, 0)) - h(vec2(-1, 0)), h(vec2(0, 1)) - h(vec2(0, -1))) * 0.5 * deep; vec3 n = normalize(vec3(-g, 1.0)); float m = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; m += h(6.0 * vec2(cos(a), sin(a))) + h(14.0 * vec2(cos(a), sin(a))); }
      float c = h(vec2(0)); o = vec4(n.xy * 0.5 + 0.5, c, clamp(0.85 + 1.6 * (c - m / 16.0), 0.25, 1.0)); }`, { id: { value: 0 }, deep: { value: 1 }, from: { value: colour.texture } });
  const mean = mat(`precision highp float; precision highp sampler2DArray; out vec4 o; uniform sampler2DArray from; void main() { o = textureLod(from, vec3(0.5, 0.5, floor(gl_FragCoord.x)), 20.0); }`, { from: { value: colour.texture } });
  const render = renderer.plain ?? renderer.render.bind(renderer), px = new Uint8Array(LAYERS * 4), S = made = { side, renderer, colour: colour.texture, relief: relief.texture, mean: [], free() { colour.dispose(); relief.dispose(); tri.geometry.dispose(); draw.dispose(); slope.dispose(); mean.dispose(); made = null; } };
  // draw some layers, then work out the average colour of each, so that a tint stays the tint
  const paint = (layers, picture) => {
    const before = renderer.getRenderTarget(), tone = renderer.toneMapping, last = layers.length - 1; renderer.toneMapping = THREE.NoToneMapping;
    layers.forEach((l, i) => { tri.material = picture(l); tri.material.uniforms.id.value = l; colour.texture.mipmapsAutoUpdate = i === last; renderer.setRenderTarget(colour, l); render(scene, camera); });
    tri.material = slope; layers.forEach((l, i) => { slope.uniforms.id.value = l; slope.uniforms.deep.value = DEEP[l] * side / WIDE[l]; relief.texture.mipmapsAutoUpdate = i === last; renderer.setRenderTarget(relief, l); render(scene, camera); });
    const one = new THREE.WebGLRenderTarget(LAYERS, 1, { depthBuffer: false }); tri.material = mean; renderer.setRenderTarget(one); render(scene, camera); renderer.readRenderTargetPixels(one, 0, 0, LAYERS, 1, px); one.dispose(); S.mean = Array.from({ length: LAYERS }, (_, i) => new THREE.Vector3(...[0, 1, 2].map((k) => Math.max(px[i * 4 + k], 8) / 255)));
    renderer.setRenderTarget(before); renderer.toneMapping = tone;
  };
  paint(Array.from({ length: OWN }, (_, i) => i), () => draw);
  // the pictures from other files are drawn when a place first uses them, each with a small program of its own: whoever never opens the cave does not wait for dripstone
  const there = new Set(); S.need = (layers) => {
    const list = [...new Set(layers)].filter((l) => l >= OWN && !there.has(l)); if (!list.length) return false; const mats = new Map(list.map((l) => [l, mat(`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform int id; ${NOISE} vec4 picture(vec2 uv) { vec3 c = vec3(1.0); float h = 0.5; ${EXTRA[l - OWN].glsl}\n return vec4(max(c, 0.0), clamp(h, 0.0, 1.0)); } void main() { vec4 p = picture(vUv); o = vec4(p.rgb * 0.4, p.a); }`, { id: { value: 0 } })]));
    paint(list, (l) => mats.get(l)); for (const [l, m] of mats) { there.add(l); m.dispose(); } return true; };
  return S;
}
/** the graphics memory was taken away: draw all of it again at the next call */
stuff.lost = () => { made?.free(); };
/** the STUFF table as numbers for the shaders */
export function table(mean) {
  const A = [], B = [], C = []; for (const n of NAMES) { const s = STUFF[n], m = mean[s.layer]; A.push(new THREE.Vector4(s.layer, 1 / s.size, s.bump, s.grain ? 1 : 0)); B.push(new THREE.Vector4(s.rough[0], s.rough[1], s.metal, s.wear)); C.push(new THREE.Vector4(1 / m.x, 1 / m.y, 1 / m.z, s.vary)); } return { A, B, C };
}
