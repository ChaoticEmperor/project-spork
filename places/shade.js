// ─────────────────────────────────────────────────────────────────────────────
// shade.js — how the chip paints the new look. Four materials for everything, made out of Three.js' own physical material with a few steps exchanged:
//   thing   whatever Model builds: a picture and a relief from stuff.js, worn edges, dirt at the foot, light that comes from inside
//   leaf    cards with a leaf or a twig cut out (leaves.js), light through them, wind
//   land    the ground: up to two materials per spot, the higher one wins at the border; wet, under water, steep
//   water   depth, waves, foam
// Every one of them shares: the sun with TWO shadow pictures (the place, drawn once; and him, drawn small in every picture), the light of the sky (scene.environment),
// the dark of corners (bake.js) and the haze (air.js).
//
// Reads of pictures per pixel, the number a phone pays for (a soft shadow is 9 taps, his own 4):
//   thing 3 + corners 1 + sky light 2 + haze 1 + shadows 9 + 4 near him = 16 to 20      leaf 1 less      land 9 to 14 + the same      water 7 + 9
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { SKY } from './air.js';
import { NAMES, number } from './stuff.js';
import { LAVA, CRYSTAL } from './looks-3.js';
import { GUST } from './wind.js';
import { BRUSH, WADE, PRINTS } from './trace.js';

const N = NAMES.length, chunk = THREE.ShaderChunk;
export const cost = { lean: false };                           // the cheaper Phone (LEVELS.lean in real.js): 4 reads instead of 9 for the soft shadow of the place
export const PAINTS = 26;                                     // so many paints fit into the table of the ground: a place may have 14 of its own, 12 are the same everywhere. (It was 40. Many phones hand a shader only 224 numbers of four, and these tables take most of them)

// one sun, two shadows: replaces the loop over directional lights
const SUN = /* glsl */`
#if NUM_DIR_LIGHTS > 0
  float sunSeen = 1.0; getDirectionalLightInfo(directionalLights[0], directLight);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow) { DirectionalLightShadow ds = directionalLightShadows[0]; 
    #ifdef LEAF
    ds.shadowBias -= 0.0016;      // a leaf must not lie in its own shadow: 20 cm further towards the sun
    #endif
    #ifdef LEAN
    #define SOFT_SHADOW shadow4
    #else
    #define SOFT_SHADOW shadow9
    #endif
    sunSeen = SOFT_SHADOW(directionalShadowMap[0], ds.shadowMapSize, vDirectionalShadowCoord[0].xyz + vec3(0.0, 0.0, ds.shadowBias)); { vec2 e = abs(vDirectionalShadowCoord[0].xy - 0.5); sunSeen = mix(sunSeen, 1.0, smoothstep(0.44, 0.5, max(e.x, e.y))); }      // where the picture of the shadows ends they fade out, or a low sun draws a line across the land
    #if NUM_DIR_LIGHT_SHADOWS > 1
    vec3 him = vDirectionalShadowCoord[1].xyz; if (him.x > 0.0 && him.x < 1.0 && him.y > 0.0 && him.y < 1.0) { ds = directionalLightShadows[1]; sunSeen *= mix(1.0, shadow4(directionalShadowMap[1], ds.shadowMapSize, him + vec3(0.0, 0.0, ds.shadowBias)), ds.shadowIntensity); }
    #endif
  }
  #endif
  vec3 sunLight = directLight.color; directLight.color *= sunSeen; RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
#else
  float sunSeen = 0.0; vec3 sunLight = vec3(0.0);
#endif
`;
const from = chunk.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), to = chunk.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
if (from < 0 || to < 0) throw new Error('Three.js has changed: shade.js cannot find the loop over the sun');
const LIGHTS = chunk.lights_fragment_begin.slice(0, from) + SUN + chunk.lights_fragment_begin.slice(to);

// What moves by itself (wind.js) and what gives way to him (trace.js). fx.z = how freely a corner swings, fx.w below 0 = a tree that bends as a whole, trunk and crown alike (real.js, #bends).
// Everything leans the way the wind blows, whichever way the thing itself is turned: so a gust can be seen running over a field
const WIND = /* glsl */`
  #ifdef USE_INSTANCING
  if (sway > 0.0 || fx.w < -0.5) {
    vec3 foot = instanceMatrix[3].xyz, here = mat3(instanceMatrix) * transformed, scale2 = max(vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)), 1e-6);
    float gust = gustAt(foot.xz), a = uTime * 1.6 + foot.x * 0.5 + foot.z * 0.3, front = gustFront(foot.xz), high = max(0.0, here.y);
    #ifndef LEAF
    if (vStuff == CLOTH && fx.w != 0.0) { // cloth is tied along one edge and bellies away from the wind, with folds running through it
      float across = dot(uWind.xy, instanceMatrix[2].xz) / sqrt(scale2.z); transformed.z += sway * (gust * (0.24 * across + 0.05 * sin(a)) + (0.02 + 0.075 * gust) * sin(position.x * 5.0 + position.y * 2.5 - uTime * (4.0 + 1.5 * uWind.z) + foot.x + foot.z));
    } else
    #endif
    {
      vec2 push = uWind.xy * (sway * gust * (0.11 + 0.12 * front) + (fx.w < -0.5 ? 0.04 * high * high / (high + 6.0) * gust * (0.75 + 0.35 * sin(a * 0.8)) : 0.0)) + sway * gust * vec2(0.065 * (sin(a) + 0.4 * sin(a * 2.7 + position.y)), 0.04 * cos(a * 1.3)); float down = 0.0;
      if (sway > 0.0 && uTrack.z > 0.5) { vec3 b = brushed(foot.xz + 0.5 * here.xz); float reach = min(0.5, 0.85 * abs(here.y)) * min(1.0, sway * 2.2) * smoothstep(1.7, 1.0, abs(foot.y + here.y - uFocus.y)); push += b.xy * reach; down = reach * (0.5 * dot(b.xy, b.xy) + 0.7 * b.z); }
      transformed += vec3(push.x, -down, push.y) * mat3(instanceMatrix) / scale2;
      #ifdef LEAF
      transformed += normal * (0.01 + 0.02 * sway) * gust * sin(uTime * 5.0 + position.x * 9.0 + position.z * 7.0 + foot.x); vCol *= 1.0 + 0.55 * min(sway, 0.7) * min(gust, 1.0) * front;      // bent leaves show their pale side
      #endif
    }
  }
  vec4 spot = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vBase = spot.y - instanceMatrix[3].y;
  #else
  vec4 spot = modelMatrix * vec4(transformed, 1.0); vBase = spot.y;
  #endif
  vW = spot.xyz;`;

const SPILL = /* glsl */`
  // Soft shadows without any grain. Three.js turns its five taps by a pattern on the screen, and that pattern shows as a weave on sand and leaves. Here the taps lie so that
  // the chip's own blending adds up to a smooth hill 5 dots wide (9 taps) or 3 dots wide (4 taps): the weights Castano worked out for The Witness, 2013
  #ifdef USE_SHADOWMAP
  float shadow9(sampler2DShadow m, vec2 size, vec3 c) {
    if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z > 1.0) return 1.0; vec2 p = c.xy * size, b = floor(p + 0.5), f = p + 0.5 - b, k = 1.0 / size; b = (b - 0.5) * k;
    vec3 wx = vec3(4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x), wy = vec3(4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y), x = b.x + k.x * vec3((3.0 - 2.0 * f.x) / wx.x - 2.0, (3.0 + f.x) / 7.0, f.x / wx.z + 2.0), y = b.y + k.y * vec3((3.0 - 2.0 * f.y) / wy.x - 2.0, (3.0 + f.y) / 7.0, f.y / wy.z + 2.0);
    return (wy.x * (wx.x * texture(m, vec3(x.x, y.x, c.z)) + wx.y * texture(m, vec3(x.y, y.x, c.z)) + wx.z * texture(m, vec3(x.z, y.x, c.z))) + wy.y * (wx.x * texture(m, vec3(x.x, y.y, c.z)) + wx.y * texture(m, vec3(x.y, y.y, c.z)) + wx.z * texture(m, vec3(x.z, y.y, c.z))) + wy.z * (wx.x * texture(m, vec3(x.x, y.z, c.z)) + wx.y * texture(m, vec3(x.y, y.z, c.z)) + wx.z * texture(m, vec3(x.z, y.z, c.z)))) / 144.0;
  }
  float shadow4(sampler2DShadow m, vec2 size, vec3 c) {
    vec2 p = c.xy * size, b = floor(p + 0.5), f = p + 0.5 - b, k = 1.0 / size; b = (b - 0.5) * k; vec2 wx = vec2(3.0 - 2.0 * f.x, 1.0 + 2.0 * f.x), wy = vec2(3.0 - 2.0 * f.y, 1.0 + 2.0 * f.y), x = b.x + k.x * vec2((2.0 - f.x) / wx.x - 1.0, f.x / wx.y + 1.0), y = b.y + k.y * vec2((2.0 - f.y) / wy.x - 1.0, f.y / wy.y + 1.0);
    return (wy.x * (wx.x * texture(m, vec3(x.x, y.x, c.z)) + wx.y * texture(m, vec3(x.y, y.x, c.z))) + wy.y * (wx.x * texture(m, vec3(x.x, y.y, c.z)) + wx.y * texture(m, vec3(x.y, y.y, c.z)))) / 16.0;
  }
  #endif
  // light that all the lamps, windows and lanterns throw around, gathered once on a map of the place (real.js). It fades with height
  vec3 spill(vec3 w, vec3 n) { return texture2D(uSpill, w.xz / 34.0 + 0.5).rgb * smoothstep(17.0, 13.5, max(abs(w.x), abs(w.z))) * (0.72 + 0.28 * n.y) / (1.0 + 0.045 * w.y * w.y); }
`;
// what every fragment shader of the new look knows
const SHARED = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray uColour, uRelief; uniform highp sampler2D uTable; uniform sampler2D uCorners, uSpill; uniform float uTime, uGlow; uniform vec4 uBody[3]; uniform vec4 uHole; uniform vec3 uFocus;
  varying vec3 vW; varying float vBase; ${SKY}
  // how much of the sky a spot still sees: corners and the foot of things (bake.js), and right under him
  float corners(vec3 w, vec3 n) {
    vec2 c = texture2D(uCorners, w.xz / 34.0 + 0.5).rg; float a = mix(c.r, 1.0, clamp((w.y - c.g) * 0.9, 0.0, 1.0)); if (max(abs(w.x), abs(w.z)) > 17.0) a = 1.0;
    for (int i = 0; i < 3; i++) { vec3 d = uBody[i].xyz - w; float l = length(d) + 0.001, r = min(uBody[i].w, l); a *= 1.0 - 0.85 * max(0.0, dot(n, d / l)) * r * r / (l * l); }
    return a;
  }
  // which way the picture runs on this surface, from how it moves across the screen
  mat2x3 along(vec3 n, vec2 uv) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 a = dFdx(uv), b = dFdy(uv); vec3 x = cross(q1, n), y = cross(n, q0), T = x * a.x + y * b.x, B = x * a.y + y * b.y; float k = max(dot(T, T), dot(B, B)); k = k > 0.0 ? inversesqrt(k) : 0.0; return mat2x3(T * k, B * k); }
  ${SPILL}
  // water drinks the light on its way down and up again, red first: what stands in it or lies on its bottom takes the colour of the water with depth (real.js, water). Above the line a hand of wet stone
  uniform float uSea; uniform vec3 uDrink; uniform vec4 uPool;
  bool pool(vec2 p) { return all(lessThan(abs(p - uPool.xy), uPool.zw)); }
  float noise3(vec2 p) { return texture(uColour, vec3(p, 18.0)).r * 2.5 - 1.0; }
`;
const END = /* glsl */`outgoingLight = hazed(outgoingLight, vW, cameraPosition);\n#include <opaque_fragment>`;
// the colour of what settles on things, and how eagerly it does
const TOPS = { moss: [0.055, 0.075, 0.018, 0.02], patchy: [0.055, 0.075, 0.02, -0.62], snow: [0.6, 0.65, 0.7, 0.35], sand: [0.5, 0.38, 0.23, 0.05], litter: [0.13, 0.07, 0.03, -0.1], soil: [0.12, 0.08, 0.05, 0] }, LIDS = `const vec4 LIDS[${N}] = vec4[${N}](${NAMES.map((n) => `vec4(${(TOPS[n] ?? [0.1, 0.1, 0.1, 0]).map((x) => x.toFixed(3)).join()})`).join()});`;
const HOLE = /* glsl */`
  #ifdef HOLE
  // whatever stands between the eye and him becomes thinner and thinner towards the middle: glass made of the four samples of each dot (alphaToCoverage), so nothing has to be sorted. What reaches only to his knees may stay
  if (vViewPosition.z < uHole.z && vW.y > uFocus.y + 0.55) { vec2 h = (gl_FragCoord.xy - uHole.xy) / uHole.w; float gone = smoothstep(1.35, 0.6, length(h)) * smoothstep(0.55, 0.85, vW.y - uFocus.y); diffuseColor.a = 1.0 - gone * 1.3 + 0.2 * (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) - 0.5); if (diffuseColor.a < 0.12) discard; }
  #endif`;
const occlude = (more = '') => `#include <lights_fragment_maps>\n vec3 around = spill(vW, (vec4(normal, 0.0) * viewMatrix).xyz); seen = 0.13 + 0.87 * seen; irradiance += around; irradiance *= seen; iblIrradiance *= seen * mix(vec3(1.0), vec3(1.12, 1.0, 0.86), 1.0 - seen); float dull = clamp(seen * 1.2 - 0.1, 0.05, 1.0); radiance = radiance * dull + around * 0.06 * dull; ${more}`;

// The lists of materials and paints are 5 × 40 numbers of four. As plain uniforms they do not fit into the 224 that many phones allow per fragment shader (counted: 243 to 250 for the ground), and the
// ground would not be drawn at all there. So the fragment shaders read them from a tiny picture, one row per list: `uA[i]` in the texts of this file becomes a read of row 0, uB row 1 …
export const TABLE = 64; const listed = (text) => text.replace(/\bu([ABCPQ])\[([^\]]+)\]/g, (_, l, i) => `texelFetch(uTable, ivec2(${i}, ${'ABCPQ'.indexOf(l)}), 0)`);
function patch(mat, name, uniforms, vertex, fragment, defines = {}) {
  mat.defines = { ...mat.defines, ...defines, ...(cost.lean ? { LEAN: 1 } : {}) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); for (const [a, b] of vertex) { if (!sh.vertexShader.includes(a)) throw new Error('shade.js: ' + a); sh.vertexShader = sh.vertexShader.replace(a, () => b); }
    for (const [a, b] of fragment) { if (!sh.fragmentShader.includes(a)) throw new Error('shade.js: ' + a); sh.fragmentShader = sh.fragmentShader.replace(a, () => listed(b)); }
  };
  mat.customProgramCacheKey = () => 'real ' + name + JSON.stringify(mat.defines); return mat;
}
const std = (o) => new THREE.MeshStandardMaterial({ fog: false, roughness: 1, ...o });

/** u: all shared uniforms. flags: { CUT, ROOMS, clear } */
// soft: smoke, cloud, flame, spray. Seen through more and more towards its outline, torn by noise, so a plain ball has no edge any more
export function thing(u, { cut = false, rooms = false, clear = 0, soft = 0, flow = 0, gems = false, spin = false, split = false, day = false, either = false } = {}) {
  const mat = std({ ...(cut ? { side: THREE.DoubleSide, shadowSide: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -4 } : {}), ...(clear ? { transparent: true, depthWrite: false, opacity: 1 - clear } : {}) });
  return patch(mat, 'thing', u, [
    ['#include <common>', `#include <common>
      attribute float made; attribute vec4 fx, tex, col; attribute vec3 kind; uniform float uTime; uniform vec4 uA[${N}]; varying vec3 vW, vCol; varying float vBase, vGlow, vCut, vShade, vTorn; varying vec2 vUv2; varying vec4 vEdge; flat varying int vStuff, vLid; flat varying float vDie; varying vec4 vSoil; uniform vec4 uP[${PAINTS}]; uniform vec3 uFocus; const int CLOTH = ${number('cloth')};\n${LAND}${GUST}${BRUSH}`],
    ['#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      #if defined(SPIN) && defined(USE_INSTANCING)
      float half1 = fract(sin(dot(instanceMatrix[3].xz, vec2(39.35, 11.14))) * 317.7) < 0.5 ? -1.0 : 1.0; objectNormal.xz *= half1;      // every other one stands the other way round: four pieces of wall look like eight
      #endif`],
    ['#include <begin_vertex>', `#include <begin_vertex>
      #if defined(SPIN) && defined(USE_INSTANCING)
      transformed.xz *= half1;
      #endif
      #if defined(EITHER) && defined(USE_INSTANCING)
      if (kind.y < 0.0 && int(mod(floor(instanceMatrix[3].z / 5.0) + step(0.0, instanceMatrix[3].x) * 2.0, floor(-kind.y / 10.0)) + 0.5) != int(mod(-kind.y, 10.0) + 0.5)) transformed = vec3(0.0);      // another one of the signs hangs here (one, in shape.js)
      #endif
      float sway = fx.z; vStuff = int((made >= 0.0 && fx.y > 0.5 ? mod(made, 100.0) : kind.x) + 0.5); vTorn = made > 99.0 ? 1.0 : 0.0; vLid = int(kind.z + (kind.z < 0.0 ? -0.5 : 0.5)); vGlow = fx.x; vCut = fx.w; vCol = pow(col.rgb, vec3(2.2)); vShade = col.a; vEdge = tex; vDie = 0.0;
      #ifdef USE_INSTANCING_COLOR
      vCol *= mix(vec3(1.0), instanceColor.rgb, fx.y);
      #endif
      #ifdef USE_INSTANCING
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      if (kind.y >= 100.0) { int ax = int(kind.y - 99.5); vEdge *= vec4(sc[ax % 3], sc[ax / 3], sc[ax % 3], sc[ax / 3]); } else vEdge *= sc.y;      // things that are stretched keep the picture at its real size
      vDie = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)) + (kind.y >= 100.0 ? instanceMatrix[3].y * 7.1 : floor(kind.y) * 3.7)) * 437.5453);
      #endif
      if (uA[vStuff].w > 0.5 && vEdge.z > vEdge.w) vEdge = vEdge.yxwz;             // grain runs along the longest side
      vUv2 = vEdge.xy + vec2(fract(vDie * 7.13), fract(vDie * 3.71)) * 5.0;
      #if defined(CUT) && defined(USE_INSTANCING)
      if (fx.w > 1.5) transformed.y += 0.04 / length(instanceMatrix[1].xyz);
      #endif
      ${WIND}
      vSoil = vec4(0.0, 0.0, 0.0, 99.0); if (uCorner > 1.0 && max(abs(vW.x), abs(vW.z)) < 14.9) vSoil = vec4(uP[int(texelFetch(uLand, ivec2((vW.xz + 15.0) / uCell + 0.5), 0).r + 0.5)].rgb, vW.y - highAt(vW.xz));`],
  ], [
    ['#include <common>', `#include <common>\n${SHARED}
      varying vec4 vSoil; varying vec3 vCol; varying float vGlow, vCut, vShade, vTorn; varying vec2 vUv2; varying vec4 vEdge; flat varying int vStuff, vLid; flat varying float vDie; uniform vec2 uLook; uniform float uKnee, uWet; ${LIDS}
      #ifdef HOLE
      uniform vec4 uTrack; ${PRINTS}
      #endif
      ${rooms ? ROOM : ''}${gems ? CRYSTAL : ''}`],
    ['#include <clipping_planes_fragment>', `
      #ifdef CUT
      if (vCut > 0.5) { float near = dot(vW.xz - uFocus.xz, uLook); if (vW.y - uFocus.y > mix(max(9.0, uKnee), uKnee, smoothstep(-1.2, 0.5, near))) discard; }
      #endif
      ${HOLE}
      vec4 A = uA[vStuff], B = uB[vStuff], C = uC[vStuff]; B.w = min(B.w, 1.0); vec2 at = vUv2 * A.y; float joint = 0.0; vec2 slope = vec2(0.0); float piece = 1.0;
      #ifdef SPLIT
      if (vEdge.z > 0.2 && vEdge.w > 0.12) { // a square slab becomes two or three stones of its own, so the floor is no chessboard. The joint wavers a little
        float k = fract(vDie * 17.31); vec2 e = vEdge.xy / vEdge.zw, wob = 0.05 * vec2(noise3(vW.xz * 0.5 + vDie), noise3(vW.zx * 0.5 + vDie * 3.0)); bool turned = fract(vDie * 9.73) < 0.5; if (turned) { e = e.yx; }
        if (k < 0.72) { float c = 1.1 * (fract(vDie * 5.17) - 0.5), a = (e.x - c - wob.x) * (turned ? vEdge.w : vEdge.z), s = sign(a), b = 9.0; joint = smoothstep(0.026, 0.01, abs(a)); vec2 na = turned ? vec2(0.0, 1.0) : vec2(1.0, 0.0), nb = na.yx; slope = na * s * smoothstep(0.05, 0.0, abs(a));
          float id = s; if (k < 0.45 && s * (c > 0.0 ? -1.0 : 1.0) > 0.0) { b = (e.y - 0.8 * (fract(vDie * 3.3) - 0.5) - wob.y) * (turned ? vEdge.z : vEdge.w); joint = max(joint, smoothstep(0.026, 0.01, abs(b))); slope += nb * sign(b) * smoothstep(0.05, 0.0, abs(b)); id += 3.0 * sign(b); }
          piece = 0.8 + 0.4 * fract(sin(id * 12.9 + vDie * 78.0) * 437.5); at += id * 0.37; } }
      #endif
      vec4 pic = texture(uColour, vec3(at, A.x)), rel = texture(uRelief, vec3(at, A.x)); float stain = noise3(vW.xz * 0.13 + vW.y * 0.17 + vDie);
      vec2 toEdge = vEdge.zw - abs(vEdge.xy); float rim = vEdge.z > 0.0 ? min(toEdge.x, toEdge.y) : 1.0, small = min(vEdge.z, vEdge.w);
      if (vTorn > 0.5 && rim < 0.13 + 0.12 * noise3(vW.xz * 0.9) + 0.09 * noise3(vW.zx * 3.1) - 0.1 * pic.a) discard;      // a trodden path has no straight edge (real.js, made)
      vec3 paint = vCol * mix(vec3(1.0), pic.rgb * C.rgb, C.w) * (1.0 + 0.22 * stain) * piece; paint = mix(paint, vec3(0.03, 0.026, 0.02), 0.85 * joint); rel.a *= 1.0 - 0.6 * joint;
      float rub = B.w * smoothstep(0.014 * (0.7 + 1.3 * stain + rel.b), 0.0, rim) * step(0.02, small); paint = mix(paint, paint * 1.35 + 0.03, 0.55 * rub);                                    // edges are rubbed lighter
      float dirt = B.w * smoothstep(0.42 + 0.4 * stain, 0.0, vBase) * (1.0 - 0.4 * rel.b); paint = mix(paint, paint * vec3(0.52, 0.47, 0.4), 0.75 * dirt);                                      // the foot of things is dirty
      float mud = B.w * smoothstep(0.09 + 0.14 * stain + 0.05 * noise3(vW.xz * 1.9 + vW.y), -0.02, vSoil.a); paint = mix(paint, vSoil.rgb * (0.55 + 0.6 * rel.b), min(1.0, 1.6 * mud));                                                                           // earth splashed up from what it stands on
      float lid = 0.0; vec2 dx = dFdx(vW.xz), dy = dFdy(vW.xz); if (vLid >= 0) { // moss or snow on what looks upward, thicker in the hollows
        vec4 L = uA[vLid]; vec3 up = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); vec2 q = vW.xz * L.y; vec4 a = textureGrad(uColour, vec3(q, L.x), dx * L.y, dy * L.y), r = textureGrad(uRelief, vec3(q, L.x), dx * L.y, dy * L.y);
        lid = smoothstep(-0.1, 0.12, (up.y - 0.62) * 1.3 + 0.5 * stain + 0.45 * (a.a - 0.5) - 0.3 * (rel.b - 0.5) + LIDS[vLid].a); paint = mix(paint, LIDS[vLid].rgb * mix(vec3(1.0), a.rgb * uC[vLid].rgb, uC[vLid].w), lid); rel = mix(rel, r, lid); }
      float soaked = 0.0;
      #ifdef HOLE
      if (uTrack.z > 1.5) { soaked = printAt(vW.xz, length(vec4(dx, dy)) * 0.7, false).in1 * smoothstep(0.8, 0.95, (vec4(normalize(vNormal), 0.0) * viewMatrix).y); paint *= 1.0 - 0.5 * soaked; }      // he comes out of the water and leaves wet soles on stone and wood (trace.js)
      #endif
      float dip = 0.0; if (vW.y < uSea + 0.12 && pool(vW.xz)) { float d = uSea - vW.y; dip = smoothstep(-0.07 - 0.04 * stain, -0.01, d); paint *= (1.0 - 0.45 * dip) * exp(-max(0.0, d) * 1.6 * uDrink); }
      diffuseColor.rgb = paint; float glowing = vGlow * uGlow;
      ${soft ? `{ float e = abs(dot(normalize(vNormal), normalize(vViewPosition))); vec2 q = (vW.xz + (vW.y + uTime * ${flow.toFixed(2)}) * ${flow ? 'vec2(0.25, 0.35)' : 'vec2(0.7, 1.1)'}) * ${(soft === 1 ? 0.35 : soft).toFixed(3)}; float wisp = noise3(q) + 0.55 * noise3(q.yx * 2.9 + 0.3);
        diffuseColor.a *= smoothstep(0.2, 1.05, e + ${flow || soft >= 0.5 ? '0.5' : '0.75'} * wisp) * clamp((length(vViewPosition) - 0.9) / 2.4, 0.0, 1.0); diffuseColor.rgb = vCol; rel = vec4(0.5, 0.5, 0.5, 1.0); }` : ''}`],
    ['#include <color_fragment>', ''],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(B.y, B.x, rel.b), 0.95, dirt * 0.6); float wet = uWet * clamp(0.65 + 0.6 * stain, 0.0, 1.0); roughnessFactor = mix(roughnessFactor, 0.16, wet * 0.75); diffuseColor.rgb *= 1.0 - 0.32 * wet * step(B.z, 0.5); roughnessFactor = mix(roughnessFactor, 0.25, 0.7 * max(soaked, dip));'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = B.z * (1.0 - dirt);'],
    ['#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
      #ifdef DOUBLE_SIDED
      normal *= faceDirection;
      #endif
      vec3 nonPerturbedNormal = normal; mat2x3 TB = along(normal, vUv2); vec2 tilt = (rel.xy * 2.0 - 1.0) * A.z; float bev = min(0.02, small * 0.45);
      if (vEdge.z > 0.0) tilt += sign(vEdge.xy) * smoothstep(vec2(bev), vec2(0.0), toEdge) * 0.8;                                                                                                // rounded edges, without a single extra triangle
      normal = normalize(normal + TB * (tilt - slope * 0.7));`],
    ['#include <normal_fragment_maps>', `float seen = vShade * rel.a * corners(vW, (vec4(normal, 0.0) * viewMatrix).xyz);`],
    ['#include <emissivemap_fragment>', `diffuseColor.rgb *= 1.0 - 0.75 * glowing; totalEmissiveRadiance += vCol * glowing * vGlow * ${day ? 'uFaint' : 'uLamp'} * (0.5 + 0.7 * saturate(dot(nonPerturbedNormal, normalize(vViewPosition)))) * (0.75 + 0.5 * rel.b);
      ${rooms ? `if (vStuff == ${number('room')}) { vec4 r = room(vEdge, TB, nonPerturbedNormal, vDie, vCol, vGlow); totalEmissiveRadiance = r.rgb * uLampRoom; diffuseColor.rgb = vec3(0.012); }` : ''}
      ${gems ? `if (vStuff == ${number('crystal')}) { totalEmissiveRadiance = crystal(at, A.x, TB, normal, vCol, vGlow * uGlow * uLamp); diffuseColor.rgb = vCol * 0.12; }` : ''}
      #ifdef CUT
      if (!gl_FrontFacing && vCut > 0.5) { diffuseColor.rgb = vec3(0.085, 0.074, 0.062); totalEmissiveRadiance = vec3(0.0); roughnessFactor = 1.0; seen = 0.5; }
      #endif`],
    ['#include <lights_fragment_begin>', LIGHTS], ['#include <lights_fragment_maps>', occlude()], ['#include <opaque_fragment>', END], ['uniform float opacity;', 'uniform float opacity; uniform float uLamp, uLampRoom, uFaint;'],
  ], { ...(cut ? { CUT: 1 } : {}), ...(rooms ? { ROOMS: 1 } : {}), ...(soft ? { SOFT: soft, FLOW: flow } : {}), ...(gems ? { GEMS: 1 } : {}), ...(spin ? { SPIN: 1 } : {}), ...(day ? { DAY: 1 } : {}), ...(either ? { EITHER: 1 } : {}), ...(split ? { SPLIT: 1 } : {}) });
}

// A room behind a window: the ray goes on behind the glass until it meets a wall, the floor or the ceiling of a box ("interior mapping", van Dongen 2008). No picture, no geometry
const ROOM = /* glsl */`
  float die(float a) { return fract(sin(a * 91.7) * 4375.85); }
  vec4 room(vec4 e, mat2x3 TB, vec3 n, float k, vec3 lit, float on) {
    vec3 ray = -normalize(vViewPosition), d = vec3(dot(ray, TB[0]), dot(ray, TB[1]), max(0.03, -dot(ray, n))); vec2 up = normalize(vec2(dot(TB[0], viewMatrix[1].xyz), dot(TB[1], viewMatrix[1].xyz)) + 1e-5);
    vec2 p = vec2(e.x * up.y - e.y * up.x, dot(e.xy, up)), hs = abs(up.y) > 0.5 ? e.zw : e.wz; d.xy = vec2(d.x * up.y - d.y * up.x, dot(d.xy, up));
    float id = floor(k * 97.0), deep = 2.2 + 1.6 * die(id); vec2 a = vec2(-hs.x - 0.35 - die(id + 1.0), hs.x + 0.35 + die(id + 2.0)), b = vec2(-hs.y - 0.75, hs.y + 0.45);
    float tx = ((d.x > 0.0 ? a.y : a.x) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ty = ((d.y > 0.0 ? b.y : b.x) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), tz = deep / d.z, t = min(tx, min(ty, tz)); vec3 h = vec3(p, 0.0) + d * t;
    vec3 wall = mix(vec3(0.75, 0.62, 0.45), vec3(0.55, 0.5, 0.46), die(id + 3.0)), c = t == ty ? (d.y > 0.0 ? vec3(0.8) : vec3(0.3, 0.2, 0.13)) : wall; if (t == tz) { vec2 q = vec2(h.x + die(id + 4.0) - 0.4, h.y - b.x); if (abs(q.x) < 0.5 && q.y < 1.9 && die(id + 5.0) > 0.4) c = vec3(0.16, 0.1, 0.07) * (0.7 + 0.5 * step(0.5, fract(q.y * 3.1))); else if (abs(q.x + 0.9) < 0.32 && abs(q.y - 1.5) < 0.25) c = vec3(0.5, 0.25, 0.18); }
    if (hs.x > 0.9) { // a wide one is a shop: shelves full of goods on its walls, a counter in front
      if (t != ty) { vec2 s = vec2(t == tz ? h.x : h.z + 7.0, h.y - b.x) / vec2(0.19, 0.43), q = floor(s), f = fract(s); float g = die(q.x * 3.1 + q.y * 17.0 + id), k1 = die(g * 31.0); vec3 goods = mix(vec3(0.5, 0.13, 0.08), mix(vec3(0.1, 0.27, 0.25), vec3(0.62, 0.45, 0.16), step(0.66, k1)), step(0.4, k1)) * (0.6 + 0.8 * die(g * 7.0)); c = f.y < 0.09 ? vec3(0.3, 0.19, 0.11) : f.y < 0.38 + 0.45 * g && abs(f.x - 0.5) < 0.28 + 0.2 * k1 ? goods : wall * 0.3; }
      float tc = 0.75 / d.z; vec3 hc = vec3(p, 0.0) + d * tc; if (tc < t && hc.y < b.x + 1.12) { h = hc; t = tc; c = hc.y > b.x + 1.06 ? vec3(0.5, 0.36, 0.22) : vec3(0.23, 0.14, 0.09) * (0.8 + 0.3 * step(0.08, fract(hc.x * 2.2))); }
    }
    vec3 lamp = vec3(mix(a.x, a.y, 0.35 + 0.3 * die(id + 6.0)), b.y - 0.28, deep * 0.5); vec3 l = lamp - h; float I = 1.5 / (0.5 + dot(l, l)) + 0.22; c *= I * lit;
    if (length(cross(lamp - vec3(p, 0.0), d)) < 0.14 && lamp.z < t * d.z) c = lit * 2.6;                                                   // the lamp itself
    float cur = die(id + 7.0), edge = hs.x * (0.25 + 0.5 * cur); if (cur > 0.35 && abs(p.x) > hs.x - edge) c = mix(c, lit * mix(vec3(0.5, 0.2, 0.14), vec3(0.62, 0.52, 0.36), die(id + 8.0)) * (0.35 + 0.2 * sin(p.x * 70.0)), 0.88);      // curtains
    return vec4(c * on, 1.0);
  }`;

/** see-through without sorting: the four samples of each dot are switched on and off. The picture's own alpha must stay 1, or the page behind it shines through: that is what the odd blending says */
export function sieve(m, on) { m.alphaToCoverage = !!on; m.blending = on ? THREE.CustomBlending : THREE.NormalBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m; }

export function leaf(u) {
  return patch(sieve(std({ side: THREE.DoubleSide }), true), 'leaf', u, [
    ['#include <common>', '#include <common>\nattribute vec4 fx, tex, col; attribute vec3 kind; uniform float uTime; uniform vec3 uFocus; varying vec3 vW, vCol; varying float vBase, vShade; varying vec3 vUv3;' + GUST + BRUSH],
    ['#include <begin_vertex>', `#include <begin_vertex>
      float sway = fx.z; vCol = pow(col.rgb, vec3(2.2)); vShade = col.a; vUv3 = vec3(tex.xy, kind.x);
      #ifdef USE_INSTANCING_COLOR
      vCol *= mix(vec3(1.0), instanceColor.rgb, fx.y);
      #endif
      ${WIND}`],
  ], [
    ['#include <common>', `#include <common>\n${SHARED}\n varying vec3 vCol; varying float vShade; varying vec3 vUv3; uniform sampler2DArray uLeaves; uniform float uWet;`],
    ['#include <clipping_planes_fragment>', `
      vec4 pic = texture(uLeaves, vUv3, -1.3); vec2 dot1 = fwidth(vUv3.xy) * 512.0; float small = clamp(log2(max(max(dot1.x, dot1.y), 1.0)) * 0.25, 0.0, 1.0), sharp = max(fwidth(pic.a), 0.02), a = clamp((pic.a - (vUv3.z < 0.5 ? 0.5 : mix(0.5, 0.4, small))) / sharp + 0.5, 0.0, 1.0); if (a < 0.1) discard; diffuseColor.a = a;
      float thin = smoothstep(2.9, 1.3, length(vW - cameraPosition));      // a branch right in front of the eye loses its leaves one after the other, or it would fill the picture
      #ifdef HOLE
      if (vViewPosition.z < uHole.z && vW.y > uFocus.y + 0.35) thin = max(thin, smoothstep(1.75, 0.7, length((gl_FragCoord.xy - uHole.xy) / uHole.w)) * smoothstep(0.35, 0.9, vW.y - uFocus.y));      // and so does one that hides him
      #endif
      if (thin > 0.0) { vec2 bit = floor(vUv3.xy * 19.0 + 0.8 * vec2(noise3(vUv3.xy * 1.7), noise3(vUv3.yx * 1.9 + 0.4))); diffuseColor.a *= smoothstep(-0.07, 0.07, fract(sin(dot(bit + floor(vCol.rg * 97.0), vec2(12.9898, 78.233))) * 43758.5453) - thin * 1.15 + 0.07); if (diffuseColor.a < 0.1) discard; }
      float stain = noise3(vW.xz * 0.09 + vW.y * 0.05); diffuseColor.rgb = vCol * pic.rgb * 2.0 * (1.0 + 0.3 * stain);`],
    ['#include <color_fragment>', ''], ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.55, 0.3, uWet);'],
    ['#include <normal_fragment_begin>', `float faceDirection = 1.0; vec3 nonPerturbedNormal = normalize(vNormal); float lies = pic.g * 34.0 + pic.r * 9.0; vec3 normal = normalize(nonPerturbedNormal + 0.62 * (1.0 - small) * vec3(cos(lies), sin(lies), 0.0));`],      // every leaf has its own shade in the picture, so its shade also says which way it lies: the two halves of a leaf, and each of its neighbours, catch the light differently
    ['#include <normal_fragment_maps>', 'float seen = vShade * corners(vW, (vec4(nonPerturbedNormal, 0.0) * viewMatrix).xyz);'],
    ['#include <lights_fragment_begin>', LIGHTS],
    ['#include <lights_fragment_maps>', occlude(`radiance *= 0.6;
      #if NUM_DIR_LIGHTS > 0
      { vec3 L = directionalLights[0].direction; float through = 0.55 * saturate(-dot(normal, L) * 0.7 + 0.3) + 0.9 * pow(saturate(-dot(geometryViewDir, L)), 4.0); reflectedLight.directDiffuse += sunLight * sunSeen * vShade * through * diffuseColor.rgb * vec3(1.15, 1.1, 0.5) * RECIPROCAL_PI; }      // the sun shines through a leaf, and that light is yellower
      #endif`)], ['#include <opaque_fragment>', END],
  ], { LEAF: 1 });
}
/** the shadow of leaves has their holes too */
export function leafShadow(u) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { sh.uniforms.uLeaves = u.uLeaves; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tex; attribute vec3 kind; varying vec3 vUv3;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vUv3 = vec3(tex.xy, kind.x);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uLeaves; varying vec3 vUv3;').replace('#include <clipping_planes_fragment>', 'if (texture(uLeaves, vUv3).a < 0.45) discard;'); }; m.customProgramCacheKey = () => 'real leaf shadow'; return m;
}

// ── the ground ───────────────────────────────────────────────────────────────
// uLand: one dot per corner of the ground: number of the paint, height, how firmly locked. uFar: the same for 150 m around, coarser
export const LAND = /* glsl */`
  uniform sampler2D uLand, uFar; uniform float uCell, uCorner;
  vec4 landAt(vec2 xz, out vec4 id) { // the four corners round a spot: numbers in id, their share is returned
    bool in30 = max(abs(xz.x), abs(xz.y)) < 15.0; vec2 p = in30 ? (xz + 15.0) / uCell : (xz + 75.0) / 150.0 * 95.0; int n = in30 ? int(uCorner) - 1 : 95; p = clamp(p, vec2(0.0), vec2(float(n)) - 0.001); ivec2 c = ivec2(p); vec2 f = fract(p);
    if (in30) id = vec4(texelFetch(uLand, c, 0).r, texelFetch(uLand, c + ivec2(1, 0), 0).r, texelFetch(uLand, c + ivec2(0, 1), 0).r, texelFetch(uLand, c + ivec2(1, 1), 0).r); else id = vec4(texelFetch(uFar, c, 0).r, texelFetch(uFar, c + ivec2(1, 0), 0).r, texelFetch(uFar, c + ivec2(0, 1), 0).r, texelFetch(uFar, c + ivec2(1, 1), 0).r);
    return vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  }
  float highAt(vec2 xz) { return max(abs(xz.x), abs(xz.y)) < 15.0 ? texture2D(uLand, ((xz + 15.0) / uCell + 0.5) / uCorner).g : texture2D(uFar, ((xz + 75.0) / 150.0 * 95.0 + 0.5) / 96.0).g; }`;

export function land(u) {
  return patch(std({}), 'land', u, [
    ['#include <common>', '#include <common>\nvarying vec3 vW; varying float vBase;'], ['#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vBase = 0.0;'],
  ], [
    ['#include <common>', `#include <common>\n${SHARED}${LAND}${WADE}${PRINTS}
      uniform float uMarks, uRain, uShore; uniform vec3 uSunE;
      #ifdef MIRROR
      uniform sampler2D uMirror; uniform vec2 uScreen;
      #endif
      struct Coat { vec3 c; float h; vec2 n; float rough, deep, wet; };
      float layered = 0.0, layerLod = 0.0;
      Coat coat(int p, vec2 xz, vec2 dx, vec2 dy, float big) { // one material of the ground at one spot
        vec4 P = uP[p]; int s = int(P.w + 0.5); vec4 A = uA[s], B = uB[s], C = uC[s]; Coat o; vec2 at = xz * A.y; vec4 a = textureGrad(uColour, vec3(at, A.x), dx * A.y, dy * A.y), r = textureGrad(uRelief, vec3(at, A.x), dx * A.y, dy * A.y);
        vec3 wide = textureGrad(uColour, vec3(at.yx * 0.171 + 0.37, A.x), dx.yx * A.y * 0.171, dy.yx * A.y * 0.171).rgb;                                 // the same picture six times as large breaks the repeat
        o.c = P.rgb * mix(vec3(1.0), a.rgb * C.rgb, C.w) * mix(vec3(1.0), wide * C.rgb, 0.45 * C.w) * (1.0 + 0.3 * big); o.h = a.a; o.n = (r.xy * 2.0 - 1.0) * A.z; o.rough = mix(B.y, B.x, r.b); o.deep = r.a; o.wet = uQ[p].y;
        if (uQ[p].w > 5.0) { // rock laid down in layers: thin bands by height, hard ones light and sticking out, soft ones dark and washed out (layers: true on the paint)
          float y = (vW.y + 0.16 * big + 0.05 * a.a) * 0.3, s = textureLod(uColour, vec3(0.31, y, 18.0), layerLod).r * 2.5 - 1.0, t = textureLod(uColour, vec3(0.31, y + 0.012, 18.0), layerLod).r * 2.5 - 1.0;
          o.c *= mix(vec3(0.6, 0.53, 0.52), vec3(1.32, 1.36, 1.36), smoothstep(-0.55, 0.55, s)); o.n.y += (s - t) * 1.6 * layered; o.deep *= 0.72 + 0.28 * smoothstep(-0.4, 0.1, s); }
        return o;
      }
      // how much of the paints a and b lies round a spot, from sixteen corners with soft weights (a cubic B-spline): from four corners a border goes in steps like stairs, from nine it still has small teeth
      vec2 shares(vec2 xz, float a, float b) {
        bool in30 = max(abs(xz.x), abs(xz.y)) < 15.0; vec2 p = in30 ? (xz + 15.0) / uCell : (xz + 75.0) / 150.0 * 95.0, s = vec2(0.0); ivec2 c = ivec2(floor(p)), top = ivec2(in30 ? int(uCorner) - 1 : 95); vec2 f = fract(p), g = 1.0 - f, f2 = f * f, g2 = g * g; vec4 wx = vec4(g2.x * g.x, 4.0 - 6.0 * f2.x + 3.0 * f2.x * f.x, 4.0 - 6.0 * g2.x + 3.0 * g2.x * g.x, f2.x * f.x) / 6.0, wy = vec4(g2.y * g.y, 4.0 - 6.0 * f2.y + 3.0 * f2.y * f.y, 4.0 - 6.0 * g2.y + 3.0 * g2.y * g.y, f2.y * f.y) / 6.0;
        for (int i = 0; i < 16; i++) { ivec2 o = ivec2(i % 4, i / 4), q = clamp(c + o - 1, ivec2(0), top); float n = in30 ? texelFetch(uLand, q, 0).r : texelFetch(uFar, q, 0).r, k = wx[o.x] * wy[o.y]; s += k * vec2(abs(n - a) < 0.5, abs(n - b) < 0.5); }
        return s;
      }
      float high(int p) { return uQ[p].w > 5.0 ? uQ[p].w - 10.0 : uQ[p].w; }
      vec3 rings(vec2 p, float t) { ivec2 c = ivec2(floor(p)); vec2 f = fract(p) - 0.5; float k = fract(sin(dot(vec2(c), vec2(12.9, 78.2))) * 437.5), s = fract(t + k), r = length(f + 0.3 * vec2(k - 0.5, fract(k * 7.0) - 0.5)); float w = sin((r - s * 0.42) * 60.0) * smoothstep(0.06, 0.0, abs(r - s * 0.42)) * (1.0 - s); return vec3(normalize(f + 1e-4) * w, 0.0); }`],
    ['#include <clipping_planes_fragment>', `
      float nz = noise3(vW.xz * 0.31), n2 = noise3(vW.zx * 1.3 + 0.4), big = noise3(vW.xz * 0.047 + 0.2); vec3 dX = dFdx(vW), dY = dFdy(vW); vec2 there = vW.xz + uCell * 0.9 * vec2(nz + 0.5 * n2, n2 - 0.5 * nz); vec4 id, w = landAt(there, id);
      // which paint has the largest share here, and which comes second?
      vec4 sum = w + vec4(id.y == id.x ? w.y : 0.0, id.x == id.y ? w.x : 0.0, id.x == id.z ? w.x : 0.0, id.x == id.w ? w.x : 0.0) + vec4(id.z == id.x ? w.z : 0.0, id.z == id.y ? w.z : 0.0, id.y == id.z ? w.y : 0.0, id.y == id.w ? w.y : 0.0) + vec4(id.w == id.x ? w.w : 0.0, id.w == id.y ? w.w : 0.0, id.w == id.z ? w.w : 0.0, id.z == id.w ? w.z : 0.0);
      float m = max(max(sum.x, sum.y), max(sum.z, sum.w)), one = sum.x == m ? id.x : sum.y == m ? id.y : sum.z == m ? id.z : id.w; vec4 rest = sum * vec4(notEqual(id, vec4(one))); float m2 = max(max(rest.x, rest.y), max(rest.z, rest.w)), two = m2 <= 0.0 ? one : rest.x == m2 ? id.x : rest.y == m2 ? id.y : rest.z == m2 ? id.z : id.w;
      int p1 = int(one + 0.5), p2 = int(two + 0.5); if (m2 > 0.0) { vec2 soft = shares(there, one, two); m = soft.x; m2 = soft.y; } vec3 up = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); float steep = smoothstep(0.42, 0.75, length(up.xz) / max(up.y, 0.1) + 0.25 * nz + 0.2 * n2); if (uQ[p1].z >= 0.0 && steep > m2) { p2 = int(uQ[p1].z + 0.5); m2 = steep * 1.6; m = 1.0; }      // too steep for grass: the soil shows
      // a wall of earth or rock: its picture is laid on from the side, or it would be drawn out into long streaks
      vec3 side = abs(up); int from = max(side.x, side.z) > side.y * (1.0 + 0.35 * n2) ? (side.x > side.z * (1.0 + 0.4 * nz) ? 1 : 2) : 0; vec2 spot = from == 1 ? vW.zy : from == 2 ? vW.xy : vW.xz, dx = from == 1 ? dX.zy : from == 2 ? dX.xy : dX.xz, dy = from == 1 ? dY.zy : from == 2 ? dY.xy : dY.xz; layered = from == 0 ? 0.0 : 1.0; layerLod = log2(max(1.0, max(abs(dX.y), abs(dY.y)) * 115.0));
      Coat k = coat(p1, spot, dx, dy, big); if (m2 > 0.03 && p2 != p1) { Coat q = coat(p2, spot, dx, dy, big); float soft = uP[p1].w == uP[p2].w ? 0.7 : 0.14, rough = uP[p1].w == uP[p2].w ? 0.55 : 0.8, t = smoothstep(-soft, soft, (m2 + rough * q.h + high(p2)) - (m + rough * k.h + high(p1))); k.c = mix(k.c, q.c, t); k.h = mix(k.h, q.h, t); k.n = mix(k.n, q.n, t); k.rough = mix(k.rough, q.rough, t); k.deep = mix(k.deep, q.deep, t) * (1.0 - 0.45 * t * (1.0 - t) * 4.0 * 0.5); k.wet = mix(k.wet, q.wet, t); }
      // wet: near the water, in the rain, in puddles. Water darkens what drinks it, fills the low spots and makes them a mirror
      float over = vW.y - uSea, soak = max(min(k.wet, 1.0), smoothstep(0.16 + 0.12 * nz, 0.02, over)), film = smoothstep(0.0, 0.25, soak * 1.5 - 0.62 - k.h * 0.75 + 0.35 * nz) * step(0.35, k.wet); film = max(film, 0.75 * smoothstep(0.05 + 0.03 * nz, 0.0, over) * step(-90.0, uSea)); k.c *= mix(1.0, 0.42 + 0.4 * smoothstep(1.05, 1.18, k.wet), soak * step(0.3, k.rough));      // (a flooded field, wet: 1.2, is no wet soil but muddy water, which throws light back)
      k.rough = mix(mix(k.rough, 0.35, soak * 0.8), 0.05, film); k.n *= 1.0 - 0.92 * film; k.deep = mix(k.deep, 1.0, film);
      if (uRain > 0.0 && film > 0.05) { float t = uTime * 1.3; k.n += film * uRain * 0.35 * (rings(vW.xz * 4.0, t).xy + rings(vW.zx * 5.3 + 0.5, t * 1.17 + 0.4).yx); }
      if (uTrack.z > 0.5 && from == 0) { // he walks (trace.js)
        if (film > 0.05) { vec3 r = wade(vW.xz); k.n += film * 0.5 * r.xy; k.c += film * 0.05 * max(0.0, r.z); }
        Print q = printAt(vW.xz, length(vec4(dX.xz, dY.xz)) * 0.7, true); if (q.in1 + q.wall + q.lip > 0.004) { vec4 D = DENT[q.kind]; float dry = 1.0 - film; k.n += dry * (D.x * (0.45 * q.lip - q.wall) * q.out1 + 0.35 * D.x * q.ribs * q.along); k.c *= mix(vec3(1.0), q.kind == 3 ? vec3(0.74, 0.82, 0.9) : vec3(1.0 - D.y), dry * q.in1) * (1.0 + 0.12 * dry * q.lip); k.deep *= 1.0 - dry * (0.3 * q.wall + 0.2 * q.in1) * step(0.5, D.x); k.rough = mix(k.rough, 0.22, D.w * q.in1 * dry); } }
      if (over < 0.0) { float t = uTime * 0.035; vec2 q = vW.xz * 0.42; float ca = min(texture(uColour, vec3(q + t, 17.0)).r, texture(uColour, vec3(q * 1.31 - t * 1.2 + 0.3, 17.0)).r) * 2.5; k.c *= 1.0 + (ca * 1.5 - 0.5) * smoothstep(0.0, -0.12, over) * smoothstep(-2.5, -0.4, over) * uSunE.g * 0.35; if (pool(vW.xz)) k.c *= exp(over * 1.6 * uDrink); }      // the net of light on the bottom
      if (uMarks > 0.5 && max(abs(vW.x), abs(vW.z)) < 15.0) { float lock = texelFetch(uLand, ivec2((vW.xz + 15.0) / uCell + 0.5), 0).b; if (fract((vW.x + vW.z) * 1.4) < 0.5) k.c = mix(k.c, vec3(0.9, 0.45, 0.03), lock); }
      diffuseColor.rgb = k.c;`],
    ['#include <color_fragment>', ''], ['#include <roughnessmap_fragment>', 'float roughnessFactor = k.rough;'],
    ['#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; float faceDirection = 1.0; vec3 Tx = normalize((viewMatrix * vec4(from == 1 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), 0.0)).xyz), Tz = normalize((viewMatrix * vec4(from == 0 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), 0.0)).xyz); normal = normalize(normal + Tx * k.n.x + Tz * k.n.y);'],
    ['#include <normal_fragment_maps>', 'float seen = k.deep * corners(vW, up);'],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += uQ[p1].x < 0.0 ? diffuseColor.rgb * -uQ[p1].x * 2.2 * (1.0 - k.h) * (1.0 - k.h) * uGlow : vec3(0.0);'],
    ['#include <lights_fragment_begin>', LIGHTS],
    ['#include <lights_fragment_maps>', occlude(`
      radiance *= (1.0 + 1.6 * film * smoothstep(0.6, 0.95, k.wet)) * mix(1.0, uShore * uShore, film * step(over, 0.12) * step(-90.0, uSea));      // still water mirrors the sky; the soft light of a grey day alone would leave it a black stain from above
      #ifdef MIRROR
      if (soak > 0.3) { vec2 s = gl_FragCoord.xy / uScreen, j = (vec4(normal, 0.0) * viewMatrix).xz * 0.09; s.x += j.x; float blur = 0.004 + 0.09 * k.rough; vec4 r = vec4(0.0); for (int i = 0; i < 5; i++) r += texture2D(uMirror, s + vec2(0.0, j.y + (float(i) - 1.6) * blur)); r *= 0.2; radiance = mix(radiance, r.rgb, r.a); }      // the lights of the street, drawn out downwards as on a wet road
      #endif`)], ['#include <opaque_fragment>', END],
  ]);
}

// ── water ────────────────────────────────────────────────────────────────────
export function water(u, w, own) {
  return patch(std({ transparent: true, depthWrite: false }), 'water', { ...u, ...own }, [
    ['#include <common>', '#include <common>\nuniform float uTime, uWave; varying vec3 vW; varying float vBase;'],
    ['#include <begin_vertex>', `#include <begin_vertex>
      vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; transformed.y += uWave * (sin(wp.x * 1.1 + uTime * 1.3) + sin(wp.y * 1.4 - uTime * 1.1 + wp.x * 0.6) + 0.6 * sin((wp.x - wp.y) * 2.3 + uTime * 1.9)); vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vBase = 0.0;`],
  ], [
    ['#include <common>', `#include <common>\n${SHARED}${LAND}${WADE}\n uniform vec3 uShallow, uDeep; uniform vec4 uWater; uniform float see; uniform vec2 uFlow; uniform float uOpen;
      vec3 ripple(vec2 p) { vec4 a = texture(uRelief, vec3(p, 17.0)); return vec3(a.xy * 2.0 - 1.0, a.b); }`],
    ['#include <clipping_planes_fragment>', `
      float floorY = highAt(vW.xz), far = length(vW - cameraPosition), stone = max(abs(vW.x), abs(vW.z)) < 16.9 ? texture2D(uCorners, vW.xz / 34.0 + 0.5).b : -60.0; if (stone < vW.y + 0.2) floorY = max(floorY, stone);      // a rock that rises to the surface is a shallow place too, so the water thins out over it instead of ending in a line
      float depth = max(0.0, vW.y - floorY); for (int i = 0; i < 2; i++) if (uBody[i].y < vW.y + 0.5) depth = min(depth, 0.02 + max(0.0, length(uBody[i].xz - vW.xz) - 0.045) * 1.6);      // and so does his leg
      float down = (cameraPosition.y - vW.y) / far, way = depth / sqrt(1.0 - (1.0 - down * down) * 0.565);      // the way of the light through the water: bent at the surface (1.33), up to one and a half times the depth
      vec2 f = uFlow * uTime; float t = uTime * 0.05, wn = noise3(vW.xz * 0.011 + t * 0.02); vec2 bent = 9.0 * vec2(wn, noise3(vW.zx * 0.017 + 0.3));      // the picture is pushed about, or its repeat shows as stripes far out
      vec3 wave = wade(vW.xz), r1 = ripple((vW.xz + bent * 0.3) * 0.33 + f * 0.33 + vec2(t, t * 0.6)), r2 = ripple(vW.zx * 0.71 + f.yx * 0.71 + vec2(-t * 1.3, t)), r3 = ripple((vW.xz * mat2(0.83, 0.56, -0.56, 0.83) + bent) * 0.06 + vec2(t * 0.25, -t * 0.2)); vec2 near1 = vec2(1.0) / (1.0 + far * vec2(0.05, 0.012)), tilt = ((r1.xy * 0.6 + r2.xy * 0.5) * near1.x + r3.xy * 0.7 * near1.y) * uWater.x * (0.75 + 0.6 * wn) * smoothstep(0.0, 0.12, depth + 0.03) + 0.6 * wave.xy;
      vec3 body = mix(uShallow, uDeep, 1.0 - exp(-way * uWater.z)); float murk = 1.0 - exp(-way * uWater.y);
      // foam: where it runs out on the shore, a line that comes and goes, torn by noise
      float tear = noise3(vW.xz * 0.45 + t * 0.4) * 0.6 + noise3(vW.zx * 1.7 - t * 0.5) * 0.5, roll = 0.5 + 0.5 * sin(uTime * 0.8 + depth * 26.0 + 3.0 * noise3(vW.xz * 0.05)), foam = uWater.w * (smoothstep(0.055 + 0.03 * tear, 0.0, depth) * 0.9 + smoothstep(0.55, 0.95, roll + 0.35 * tear) * smoothstep(0.24, 0.05, depth) * 0.75 * smoothstep(-0.25, 0.35, tear)); foam = clamp(foam + 0.2 * wave.z * step(0.0, wave.z), 0.0, 1.0);
      diffuseColor.rgb = mix(body * murk, vec3(0.82), foam); float seeThrough = (1.0 - murk);`],
    ['#include <color_fragment>', ''], ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.07 + 0.0035 * min(far, 60.0), 0.9, foam);'],
    ['#include <normal_fragment_begin>', 'vec3 nonPerturbedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), normal = normalize((viewMatrix * vec4(tilt.x, 1.0, tilt.y, 0.0)).xyz); float faceDirection = 1.0;'],
    ['#include <normal_fragment_maps>', 'float seen = uOpen * corners(vW, vec3(0.0, 1.0, 0.0));'],      // trees and banks hide part of the sky from a brook
    ['#include <lights_fragment_begin>', LIGHTS], ['#include <lights_fragment_maps>', occlude('radiance *= 0.5 + 0.5 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.0);')],      // (the material counts with 4% straight down as for plastic, water has 2%)
    ['#include <opaque_fragment>', `float fres = 0.02 + 0.98 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0); diffuseColor.a = clamp(max(max(murk, foam), fres), 0.0, 1.0) * smoothstep(0.0, 0.03, depth); outgoingLight = (totalDiffuse + totalSpecular) / max(diffuseColor.a, 0.05); outgoingLight = min(outgoingLight, vec3(30.0));
      diffuseColor.a = mix(diffuseColor.a, 1.0, smoothstep(30.0, 90.0, far)); ${END.replace('#include <opaque_fragment>', '')} diffuseColor.a *= see;\n#include <opaque_fragment>`],
  ]);
}

/** the glowing river (LAVA in looks-3.js) */
export function lava(u, own) {
  return patch(std({}), 'lava', { ...u, ...own }, [['#include <common>', '#include <common>\nvarying vec3 vW; varying float vBase;'], ['#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vBase = 0.0;']], [
    ['#include <common>', `#include <common>\n${SHARED}${LAND}\n uniform vec2 uFlow; uniform float uHeat;`], ['#include <clipping_planes_fragment>', `${LAVA}\n diffuseColor.rgb = crust;`],
    ['#include <color_fragment>', ''], ['#include <roughnessmap_fragment>', 'float roughnessFactor = 0.55;'],
    ['#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec2 tilt = (rl.xy * 2.0 - 1.0) * 0.9; vec3 nonPerturbedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), normal = normalize((viewMatrix * vec4(tilt.x, 1.0, tilt.y, 0.0)).xyz);'],
    ['#include <normal_fragment_maps>', 'float seen = corners(vW, vec3(0.0, 1.0, 0.0));'], ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += fire * uHeat * uGlow;'],
    ['#include <lights_fragment_begin>', LIGHTS], ['#include <lights_fragment_maps>', occlude()], ['#include <opaque_fragment>', END],
  ]);
}

/** he is lit by the same sun: his own shadow map and the place's. Only the pictures of this page change, not the game */
export function person(mat, u) {
  if (mat.userData.real) return; mat.userData.real = true; const old = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { old?.call(mat, sh, r); sh.uniforms.uSpill = u.uSpill;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', () => `#include <common>\nuniform sampler2D uSpill; ${SPILL}`).replace('#include <lights_fragment_begin>', () => LIGHTS + '\n irradiance += spill(cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, (vec4(normal, 0.0) * viewMatrix).xyz);'); }; mat.customProgramCacheKey = () => 'real person'; mat.needsUpdate = true;
}

/** short grass round the middle of attention. side: tufts along one edge of the patch, blades per tuft, fine: 1 or 3 triangles per blade */
export function grass(u, own) {
  const m = patch(std({ side: THREE.DoubleSide }), 'grass', { ...u, ...own }, [
    ['#include <common>', `#include <common>\nuniform float uTime, uStep, uTall, uGrow; uniform int uSide; uniform vec2 uMid; uniform vec4 uP[${PAINTS}], uQ[${PAINTS}]; uniform vec3 uG[${PAINTS}]; uniform sampler2D uCorners; varying vec3 vW, vCol; varying float vBase;\n${LAND}${GUST}${BRUSH}
      float r1(vec2 p, float s) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + s * 0.317); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`],
    ['#include <begin_vertex>', `
      vec2 cell = floor(uMid / uStep) + vec2(float(gl_InstanceID % uSide), float(gl_InstanceID / uSide)) - 0.5 * float(uSide); float blade = floor(position.z + 0.5); vec2 at = (cell + vec2(r1(cell, 1.0), r1(cell, 2.0))) * uStep, k = vec2(r1(cell, 3.0 + blade), r1(cell, 23.0 + blade)); vec3 transformed = vec3(0.0); vW = vec3(0.0); vBase = 0.0; vCol = vec3(0.0);
      at += uStep * 0.9 * (vec2(r1(cell, 43.0 + blade), r1(cell, 63.0 + blade)) - 0.5); float R = 0.5 * float(uSide) * uStep, far = length(at - uMid), tall = 0.0; vec3 lie = vec3(0.0, 1.0, 0.0);
      if (max(abs(at.x), abs(at.y)) < 15.0 && far < R) {
        int id = int(texelFetch(uLand, ivec2(clamp((at + 15.0) / uCell + 0.5 + 1.5 * (vec2(r1(cell, 83.0 + blade), r1(cell, 103.0 + blade)) - 0.5), vec2(0.0), vec2(uCorner - 1.0))), 0).r + 0.5);      // (asked a little beside the blade: so grass gets thinner towards a path and does not stop at a line)
         float y = highAt(at), patchy = 0.55 + 0.45 * sin(at.x * 0.9 + 2.0 * sin(at.y * 0.7)) * sin(at.y * 0.8 + 1.3 * sin(at.x * 0.5)); tall = uTall * (0.45 + 0.75 * k.x) * (0.6 + 0.6 * patchy) * smoothstep(R, R * 0.7, far) * uGrow;
        float much = uQ[id].x; if (much <= 0.0 || k.y > much) tall = 0.0; float top = texture2D(uCorners, at / 34.0 + 0.5).b; if (top - y > 0.012) tall *= 0.0;
        float a = 6.2832 * k.y * 7.0, t = position.y, w = position.x * uStep * 0.075 * (0.7 + 0.6 * k.x); vec2 d = vec2(sin(a), cos(a)); float gust = 0.0, front = 0.0; vec2 blown = vec2(0.0); float trod = 0.0; if (tall > 0.0) { gust = gustAt(at); front = gustFront(at); vec3 b = brushed(at); blown = uWind.xy * gust * (0.34 + 0.34 * front) + b.xy * 1.1; trod = b.z; tall *= 1.0 - min(0.8, 0.3 * dot(b.xy, b.xy) + 0.7 * b.z); } float lean = (0.25 + 0.55 * k.y) * t * t + 0.1 * t * gust * sin(uTime * 2.3 + at.x * 1.3 + at.y * 0.9 + k.x * 6.0);
        if (tall > 0.0) { vec2 tip = d * lean + blown * t * t; transformed = vec3(at.x + d.y * w * (1.0 - t * 0.85) + tip.x * tall, y - 0.01 + t * tall / sqrt(1.0 + 0.5 * dot(blown, blown)), at.y - d.x * w * (1.0 - t * 0.85) + tip.y * tall); } vW = transformed; vBase = t; lie = normalize(vec3(d.x * 0.35, 1.0, d.y * 0.35));
        vCol = uG[id] * mix(0.55, 1.55, t) * (0.75 + 0.5 * k.x) * mix(vec3(1.0), vec3(1.35, 1.12, 0.7), step(0.86, k.x) * t) * (1.0 + 0.42 * t * min(gust, 1.0) * front) * (1.0 - 0.4 * trod);
      }`],
    ['#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);'],
  ], [
    ['#include <common>', `#include <common>\n${SHARED}\n varying vec3 vCol;`], ['#include <clipping_planes_fragment>', 'diffuseColor.rgb = vCol;'], ['#include <color_fragment>', ''], ['#include <roughnessmap_fragment>', 'float roughnessFactor = 0.7;'],
    ['#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'], ['#include <normal_fragment_maps>', 'float seen = mix(0.45, 1.0, vBase) * corners(vW, vec3(0.0, 1.0, 0.0));'],
    ['#include <lights_fragment_begin>', LIGHTS], ['#include <lights_fragment_maps>', occlude(`radiance *= 0.35; reflectedLight.directSpecular *= 0.4;
      #if NUM_DIR_LIGHTS > 0
      reflectedLight.directDiffuse += sunLight * sunSeen * vBase * 0.7 * pow(saturate(-dot(geometryViewDir, directionalLights[0].direction)), 3.0) * diffuseColor.rgb * vec3(1.1, 1.1, 0.5) * RECIPROCAL_PI;
      #endif`)], ['#include <opaque_fragment>', END],
  ]); m.userData.u = own; return m;
}
export function grassPatch(side, blades, fine) {
  const g = new THREE.InstancedBufferGeometry(), P = []; for (let b = 0; b < blades; b++) if (fine) { const l = [-1, 0, b], r = [1, 0, b], l2 = [-0.8, 0.5, b], r2 = [0.8, 0.5, b], t = [0, 1, b]; P.push(...l, ...r, ...r2, ...l, ...r2, ...l2, ...l2, ...r2, ...t); } else P.push(-1.1, 0, b, 1.1, 0, b, 0, 1, b);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.instanceCount = side * side; return g;
}

/** the street seen in a wet road: only colour and light, everything upside down */
export function mirrored(u) {
  return new THREE.ShaderMaterial({ uniforms: { uGlow: u.uGlow, uLamp: u.uLamp, uLampRoom: u.uLampRoom, uSoft: u.uSoft }, vertexShader: `attribute vec4 fx, col; attribute vec3 kind; varying vec3 vC; uniform float uGlow, uLamp, uLampRoom; uniform vec3 uSoft; void main() { vec3 c = pow(col.rgb, vec3(2.2)); vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING_COLOR
      c *= mix(vec3(1.0), instanceColor.rgb, fx.y);
      #endif
      #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      #endif
      vC = int(kind.x + 0.5) == ${number('room')} ? c * fx.x * uLampRoom * 0.5 : c * (uSoft + fx.x * fx.x * uGlow * uLamp); gl_Position = projectionMatrix * modelViewMatrix * p; }`, fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }' });
}
