// node film.mjs <name> <from> <dur> <n> <cols> <view>   → /tmp/film.png
import { execSync } from 'node:child_process'; import { scenario, go } from './scen.mjs';
const OUT = new URL('../out/', import.meta.url).pathname;
const P = Math.PI, push = (s, x, z) => s.brain.push({ x, y: 0, z });
const S = {
  crouch: (t, i) => { go(i, t > 1 ? 0.8 : 0, 0); i.crouch = t > 0.3; }, walk: (t, i) => go(i, 1.3, 0), run: (t, i) => go(i, 3.2, 0), sprint: (t, i) => go(i, 5.0, 0),
  pushstand: (t, i, s, n) => { go(i, 0, 0); if (n === 120) push(s, 40, 0); }, pushback: (t, i, s, n) => { go(i, 0, 0); if (n === 120) push(s, 0, -42); },
  jump: (t, i) => { go(i, 0, 0); if (t > 0.5 && t < 0.51) i.jump = true; }, jumpf: (t, i) => { go(i, t > 0.45 ? 1.0 : 0, 0); if (t > 0.5 && t < 0.51) i.jump = true; },
  leap: (t, i) => { go(i, 3.4, 0); if (t > 3 && t < 3.01) i.jump = true; }, vault: (t, i, s) => { go(i, 3.2, 0); if (t > 1 && !s.vd && s.brain.skills.vault.wants()) { i.jump = true; s.vd = 1; } }, vaultslow: (t, i, s) => { go(i, 1.2, 0); if (t > 1 && !s.vd && s.brain.skills.vault.wants()) { i.jump = true; s.vd = 1; } }, fall: (t, i, s, n) => { go(i, 0, 0); if (n === 120) push(s, 0, 130); }, fallback: (t, i, s, n) => { go(i, 0, 0); if (n === 120) push(s, 0, -130); }, fallside: (t, i, s, n) => { go(i, 0, 0); if (n === 120) push(s, 130, 0); },
  aim: (t, i, s) => { go(i, 0, 0); i.aim = s.brain.fwd.clone().set(1.5 * Math.sin(t), 1.2, 8); },
};
const B = { vault: [{ p: [0, 0.45, 6.4], s: [3, 0.9, 0.35] }], vaultslow: [{ p: [0, 0.45, 3.2], s: [3, 0.9, 0.35] }] };
const [,, name, from, dur, n, cols = 12, view = 'side'] = process.argv;
const env = JSON.parse(process.env.V ?? '{}'); if (env.top) { B.vault = [{ p: [0, env.top / 2, env.z ?? 6.4], s: [4, env.top, env.d ?? 0.35] }]; }
if (env.v) S.vault = (t, i, s) => { go(i, env.v, 0); if (t > 1 && !s.vd && s.brain.skills.vault.wants()) { i.jump = true; s.vd = 1; } };
scenario(name, +from + +dur + 0.1, S[name], { film: [+from, +dur, +n], boxes: B[name] ?? [], setup: (s) => Object.assign(s.brain.skills.vault, env.set ?? {}) });
execSync(`python3 ${new URL('./film.py', import.meta.url).pathname} ${OUT}f.json ${OUT}film.png ${cols} ${view}`);
