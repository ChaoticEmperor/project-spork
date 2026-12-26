// look.cjs — pictures of one place in the new look, from the distances that matter. NODE_PATH=$(npm root -g) node places/test/look.cjs <id> [phone|high|simple] [folder] [views=over,near,low,close] [seed/rich/hard] [scale=1]
// A view can also be numbers: x/z/dist/pitch/yaw (degrees), for example 2/-4/5/12/180. 'walk' starts him and lets him go a few seconds.
const open = require('./open.cjs'), fs = require('fs'), path = require('path');
const VIEWS = { over: null, near: [0, 0, 12, 22, 200], low: [0, -6, 5, 9, 190], close: [0.5, -5, 1.6, 24, 215] };
(async () => {
  const [, , id, look = 'phone', out = path.resolve(__dirname, '../../out/look'), views = 'over,near,low,close', recipe = '1/60/40', scale = 1, size = '400x640'] = process.argv; fs.mkdirSync(out, { recursive: true }); const [w, h] = size.split('x').map(Number);
  const t0 = Date.now(), g = await open({ w, h, scale: +scale, look, hash: `${id}/${recipe}` }), info = () => g.js(() => { const r = places.view.renderer.info; return `${r.render.calls} calls, ${(r.render.triangles / 1000).toFixed(0)}k triangles, ${r.memory.textures} pictures, opened in ${Math.round(places.buildTime)} ms`; }); await g.page.addStyleTag({ content: '.hud,#say{visibility:hidden!important}' });
  const bad = () => { const l = [...new Set(g.log.filter((l) => !/ERR_FAILED|404/.test(l)))]; if (l.length) { console.log('PROBLEMS\n' + l.slice(0, 5).join('\n').slice(0, 4000)); g.log.length = 0; } }; await g.js(() => { places.view.easeOff = () => {}; });
  for (const [i, name] of views.split(',').entries()) {
    if (name === 'walk') { await g.js(() => places.startWalk()); await g.page.waitForFunction('places.walking', null, { timeout: 90000 }); await g.wait(1500); await g.js(() => { places.steering = setInterval(() => { places.walk.hero.input.move.set(0, 0, 1.3); }, 5); }); await g.wait(+(process.env.WALK ?? 6000)); }
    else { const v = VIEWS[name] ?? (name.includes('/') ? name.split('/').map(Number) : null); await g.js((v) => { const c = places.place.world.camera ?? {}; places.look.reset(v ? { x: v[0], z: v[1], dist: v[2], pitch: v[3] * Math.PI / 180, yaw: v[4] * Math.PI / 180, y: v[5] ?? 0.8 } : { ...c, ...(places.place.world.portrait ?? {}) }); }, v); }
    await g.wait(1300); await g.shot(path.join(out, `${id}_${look}_${name.replace(/\//g, '_')}.png`)); console.log(name.padEnd(8), await info()); bad();
  }
  console.log('all in', Date.now() - t0, 'ms'); await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
