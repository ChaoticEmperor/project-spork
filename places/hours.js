// ─────────────────────────────────────────────────────────────────────────────
// hours.js — the time of day of the outdoor places: '' (as the place was designed), morning, noon, evening, night.
// It only gives other numbers to air.js: sun, haze, brightness. The sky, the shadows, the light and the mist follow from them, once per change.
// The numbers are measured from the design of the place, so a foggy harbour stays foggy and a forest keeps its mist.
// ─────────────────────────────────────────────────────────────────────────────
import { clamp } from './kit.js';
const { min, max } = Math;
export const HOURS = ['', 'morning', 'noon', 'evening', 'night'], HOUR_NAMES = { '': 'As made', morning: 'Morning', noon: 'Noon', evening: 'Evening', night: 'Night' };
/** places without a day: rooms, the inside of the earth, the moon, a volcano under its own smoke */
const NONE = new Set(['house', 'cave', 'metro', 'dungeon', 'moon', 'volcano']);
export const hasHours = (world) => !!world?.real?.air && !NONE.has(world.id);
const NIGHT = ['#1a2536', '#101a2a', '#0a1220', '#070d18'];                    // moonlight, from the horizon up

/** → { light, air } for air.js. light: the place's `light`, air: its `real.air` */
export function atHour(world, light, hour) {
  const air = world.real?.air ?? {}; if (!hour || !hasHours(world)) return { light, air };
  const [az] = air.sun ?? light.sun?.slice(2) ?? [235, 40], rain = !!world.real.rain, day = { ...air, own: 0, sky: undefined, sunColour: undefined, sunlight: 1, skylight: max(1.4, air.own ? 1.5 : air.skylight ?? 1.5), light: 1, exposure: air.exposure, clouds: air.own ? 0.5 : air.clouds, grey: rain ? 0.75 : air.grey ?? 0, haze: air.own ? 2 : air.haze ?? 1.3 }, F = air.fog ?? [8, 140, 14]; let o;
  if (hour === 'morning') o = { ...day, sun: [az - 118, 19], haze: day.haze + 0.7, light: 0.82, grey: day.grey * 0.8, fog: [F[0] * 0.7, F[1] * 0.72, F[2] * 0.8] };      // the sun on the other side, mist in the low places
  else if (hour === 'noon') o = { ...day, sun: [az + (az > 180 ? -30 : 30), 64], haze: max(0.5, day.haze * 0.7), light: 1.04, grey: day.grey * 0.7, fog: [F[0] * 1.3, F[1] * 1.35, F[2]] };
  else if (hour === 'evening') o = { ...day, sun: [az + 22, 11], haze: day.haze + 0.5, light: 0.62, grey: day.grey * 0.7, clouds: max(0.45, day.clouds ?? 0), sunlight: 1.2, fog: [F[0], F[1] * 0.85, F[2]] };
  else o = { ...day, own: 1, sky: NIGHT, sun: [az - 24, 44], sunColour: '#9db8e8', light: min(0.36, air.light ?? 1), sunlight: 0.7, skylight: 1.9, grey: 0, clouds: 0, haze: 1.3, fog: [F[0], F[1] * 0.9, F[2]] };
  // lamps: hardly anything at noon, everything at night. What a dark place had already stays
  const k = hour === 'night' ? 1 : hour === 'evening' ? 0.75 : 0.35; const lit = { morning: 0.45, noon: 0.3, evening: 0.85, night: 1 }[hour]; o.glow = max(air.glow ?? 1.2, hour === 'night' ? 2.2 : 0) * lit; o.stars = hour === 'night'; o.faint = (air.glow ?? 1.2) * min(1, howBright(o, air)); o.rooms = hour === 'night' ? max(2.2, air.rooms ?? 1) : (air.rooms ?? 1) * clamp(k + 0.1, 0, 1); o.lamp = (air.lamp ?? 0.25) * k;
  const faint = howBright(o, air); return { light: { ...light, lit, faint, stars: hour === 'night' && !rain ? max(1, light.stars ?? 0) : 0 }, air: o };
}
/** how bright all of it is, compared with the design: the simple look has its own brightness and only needs to know by how much */
export const howBright = (air, design) => min(1.7, ((air.light ?? 1) / (design?.light ?? 1)) ** (air.stars ? 0.95 : 0.7));
