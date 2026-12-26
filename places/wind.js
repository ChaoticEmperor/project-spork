// ─────────────────────────────────────────────────────────────────────────────
// wind.js — the one wind of a place. Everything that sways, hangs, bends or howls asks here, so a gust one hears is the gust one sees.
//
//   gust(time, place)          how hard it blows in the middle of the place, 0 to 1.5. time: scene.t in seconds. place: the open Place, or its id. For the sound
//   gust(time, place, x, z)    the same at a spot. A gust crosses the 30 m in about 6 seconds: it is the same curve everywhere, only later down the wind
//   GUST                       the same formula for the shaders: gustAt(vec2 xz). Change both together
//
// A place may say more in its own file: real: { wind: { strong: 0.8, from: 230, fast: 5 } }. from: where it comes from, degrees like the sun in `air`
// ─────────────────────────────────────────────────────────────────────────────
const { sin, cos, min, max, PI } = Math;
// 1 = a breezy day outside. Rooms have a little draught, the moon has no air at all
const STRONG = { forest: 0.8, jungle: 0.55, lake: 0.7, beach: 1.1, canyon: 0.85, rice: 0.95, farm: 1.05, islands: 1.15, roofs: 1, site: 1, harbour: 1.1, market: 0.45, volcano: 0.9, house: 0.6, metro: 0.15, cave: 0.1, dungeon: 0.25, moon: 0 };
const known = new Map();
/** → { x, z: which way it blows, strong, fast: metres a gust travels in a second } */
export function wind(place) {
  const id = typeof place === 'string' ? place : place?.world?.id ?? '', own = place?.world?.real?.wind; let w = known.get(id);
  if (!w || w.own !== own && typeof place !== 'string') { const a = ((own?.from ?? 232) + 180) * PI / 180; known.set(id, w = { own, x: sin(a), z: cos(a), strong: own?.strong ?? STRONG[id] ?? 0.7, fast: own?.fast ?? 5 }); }
  return w;
}
const soft = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// three slow waves that never meet the same way twice: calm for a while, then a gust. 0.2 to 1.4
const blow = (t) => 0.2 + 1.2 * soft(-0.9, 2.0, sin(t * 0.61) + 0.8 * sin(t * 0.37 + 1.9) + 0.55 * sin(t * 1.27 + 0.7));
export function gust(time, place, x = 0, z = 0) { const w = wind(place), a = x * w.x + z * w.z, b = z * w.x - x * w.z; return min(1.5, w.strong * blow(time - a / w.fast + 0.4 * sin(b * 0.45))); }

// uWind: which way it blows (x, z), strong, fast. `gustFront`: the short waves inside a gust that roll over a field of wheat, 4.5 m from one to the next. -1 to 1
export const GUST = /* glsl */`
  uniform vec4 uWind;
  float gustAt(vec2 p) { float a = dot(p, uWind.xy), b = p.y * uWind.x - p.x * uWind.y, t = uTime - a / uWind.w + 0.4 * sin(b * 0.45);
    return min(1.5, uWind.z * (0.2 + 1.2 * smoothstep(-0.9, 2.0, sin(t * 0.61) + 0.8 * sin(t * 0.37 + 1.9) + 0.55 * sin(t * 1.27 + 0.7)))); }
  float gustFront(vec2 p) { float a = dot(p, uWind.xy), b = p.y * uWind.x - p.x * uWind.y; return sin(a * 1.4 - uTime * 1.4 * uWind.w * 0.8 + 1.3 * sin(b * 0.38) + 0.6 * sin(b * 0.9 + uTime * 0.3)); }
`;
