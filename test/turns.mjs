import { scenario, go } from './scen.mjs';
for (const v of [0.8, 1.3, 2.6, 3.4]) {
  scenario('turn 90 @' + v, 8, (t, i) => go(i, v, t < 3 ? 0 : Math.PI / 2));
  scenario('turn 180 @' + v, 8, (t, i) => go(i, v, t < 3 ? 0 : Math.PI));
  scenario('circle @' + v, 10, (t, i) => go(i, v, t < 2 ? 0 : (t - 2) * 0.8));
  scenario('stop&go @' + v, 10, (t, i) => go(i, (t % 4) < 2.2 ? v : 0, 0));
}
scenario('turn in place 90', 5, (t, i) => go(i, 0, t < 1 ? 0 : Math.PI / 2));
scenario('turn in place 180', 6, (t, i) => go(i, 0, t < 1 ? 0 : Math.PI));
scenario('strafe', 6, (t, i) => { i.heading = 0; i.move.set(0.7, 0, 0); });
scenario('backwards', 6, (t, i) => { i.heading = 0; i.move.set(0, 0, -0.8); });
scenario('walk-run-walk', 14, (t, i) => go(i, t < 3 ? 1.2 : t < 8 ? 3.4 : 1.2, 0));
