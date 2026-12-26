// visit.cjs — every place, by touch, from the menu: three slider positions, two seeds, tall or wide. Writes a picture of each and a table of what it costs.
// NODE_PATH=$(npm root -g) node places/test/visit.cjs [ids|all] [tall|wide] [folder for the pictures] [seeds=1,7]
const open = require('./open.cjs'), fs = require('fs'), path = require('path');
(async () => {
  const [, , which = 'all', way = 'tall', out = path.resolve(__dirname, '../../out/visit'), seeds = '1,7'] = process.argv, [w, h] = way === 'tall' ? [360, 740] : [740, 360]; fs.mkdirSync(out, { recursive: true });
  const g = await open({ w, h }), { js, wait } = g, all = await js(() => [...document.querySelectorAll('#menu a')].map((a) => a.hash.slice(1))), ids = which === 'all' ? all : which.split(','); let bad = 0; const is = (ok, t) => { if (!ok) { console.log('WRONG ' + t); bad++; } };
  const slide = async (sel, k) => { const [x, y, sw] = await g.middle(sel), at = await js((s) => { const e = document.querySelector(s); return +e.value; }, sel); await g.drag(x - sw / 2 + 8 + (sw - 16) * at, y, x - sw / 2 + (k === 0 ? -3 : k === 1 ? sw + 3 : 8 + (sw - 16) * k), y, 4); await wait(60); };
  const real = () => js(() => !!places.scene.real);      // (the new look may cost more. The three slider pictures are counted together with the big shadow, which is drawn once)
  const info = () => js(() => { const r = places.view.renderer.info; return [r.render.calls, r.render.triangles, r.memory.geometries, r.memory.textures]; });
  const count = () => js(() => new Promise((ok) => { const f = () => { places.onframe.splice(places.onframe.indexOf(f), 1); places.scene.dirty = true; setTimeout(() => { const r = places.view.renderer.info.render; ok([r.calls, r.triangles]); }); }; places.onframe.push(f); }));
  for (const id of ids) {
    const errors = g.log.length; await g.tap(`#menu a[href="#${id}"]`); await g.page.waitForFunction((i) => places.place?.world.id === i, id, { timeout: 30000 }); await wait(500); const opened = await js(() => Math.round(places.buildTime)), row = [];
    const cut = await js(() => { const a = document.getElementById('name').getBoundingClientRect(), b = document.getElementById('read').getBoundingClientRect(); return a.right > b.left + 0.5 || document.getElementById('name').scrollWidth > a.width + 1; }); is(!cut, `${id}: the name runs under the counter`);
    const lamps = await js(() => { const S = places.scene; return !S.real || (S.lamps ?? []).every((l) => Math.abs(l.intensity - l.userData.power * S.real.lamp) < 0.01) && S.real.lamp === (places.place.world.real.air?.lamp ?? 0.25); }); is(lamps, `${id}: its lamps have the strength of the place before`);
    for (const seed of seeds.split(',')) {
      await g.page.fill('#seed', seed); await js(() => document.activeElement.blur()); await wait(300);
      for (const [n, k] of [['0', 0], ['half', 0.5], ['full', 1]]) {
        await slide('#rich', k); await slide('#hard', k); await wait(450); const r = await js(() => places.place.recipe); is(Math.abs(r.rich - k) < 0.05 && Math.abs(r.hard - k) < 0.05 && r.seed === +seed, `${id}: the sliders say ${JSON.stringify(r)}, wanted ${k}`);
        const i = await count(); // the shadows are drawn again in just that picture
        row.push(`${i[0]}/${(i[1] / 1000).toFixed(0)}k`); is(i[0] < 150 && i[1] < (await real() ? 290000 : 120000), `${id} ${n}: ${i} is over the budget`); await g.shot(path.join(out, `${id}_${way}_${seed}_${n}.png`));
      }
    }
    let top = [0, 0]; await g.tap('#walk'); await g.page.waitForFunction('places.walking', null, { timeout: 60000 }); await wait(900); for (let q = 0; q < 8; q++) { await js((q) => { places.view.yaw += 0.8; }, q); await wait(120); const n = await count(); top = top.map((v, k) => Math.max(v, n[k])); } row.push(`walking ${top[0]}/${(top[1] / 1000).toFixed(0)}k`); is(top[0] < 150 && top[1] < (await real() ? 215000 : 120000), `${id} while walking: ${top} is over the budget`); await g.shot(path.join(out, `${id}_${way}_walk.png`)); await g.tap('#stop');
    await g.tap('#back'); await wait(150); const m = await info(); console.log(id.padEnd(9), 'opened', String(opened).padStart(4), 'ms, calls/triangles with shadows', row.join('  '), ' left behind', m.slice(2).join('/')); is(g.log.length === errors, `${id}: ${g.log.slice(errors).join(' | ').slice(0, 400)}`);
  }
  await g.close(); console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
