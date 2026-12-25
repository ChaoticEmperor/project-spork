// Every kind of test run the gate knows, behind one door: one(group, name, seed) → { fell, froze, stuck, speed, … }
import { playSituation } from './compare.mjs'; import { SITUATIONS, random } from './situations.mjs'; import { playStick, GATE } from './stick.mjs'; import { playSprint } from './sprint.mjs';
import { STATIONS, playStation } from './obstacles.mjs'; import { S as YARD } from './level.mjs';
// The steady ones have nothing random in them and npm test walks them already. The others start at slightly different moments, or some seeds would play the very same run twice
const situations = (mode) => ({ names: SITUATIONS[mode].flatMap(([, steady], i) => (steady ? [] : [String(i)])), play: (name, seed) => playSituation(mode, +name, seed, {}, 0.35 + random(seed * 31)() * 0.2) });
const yard = Object.fromEntries(Object.entries(YARD).filter(([k]) => k !== 'aim'));   // the shooting range is about hits, not falls
export const GROUPS = {
  stick: { names: GATE, play: playStick },
  walk: situations('walk'), run: situations('run'),
  sprint: { names: ['long sprint'], play: (_, seed) => playSprint(seed) },
  obstacles: { names: Object.keys(STATIONS), play: (name, seed) => playStation(STATIONS[name], seed) },
  yard: { names: Object.keys(yard), play: (name, k) => playStation(yard[name], k) },
};
export const one = (group, name, seed) => GROUPS[group].play(name, seed);
