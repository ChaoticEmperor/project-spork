// menu.cjs — takes the little menu pictures (shots/<id>.jpg) of all places again, and larger ones if a folder is given. NODE_PATH=$(npm root -g) node places/test/menu.cjs [ids|all] [folder]
const open = require('./open.cjs'), path = require('path');
(async () => {
  const [, , which = 'all', big] = process.argv, g = await open({ w: 480, h: 300, scale: big ? 2 : 1 }), ids = which === 'all' ? await g.js(() => [...document.querySelectorAll('#menu a')].map((a) => a.hash.slice(1))) : which.split(',');
  await g.page.addStyleTag({ content: '.hud,#say{visibility:hidden!important}' }); await g.js(() => { document.getElementById('bar').style.display = 'none'; places.view.easeOff = () => {}; });
  for (const id of ids) {
    await g.js((i) => { places.menu(); location.hash = i + '/1/60/40'; }, id); await g.page.waitForFunction((i) => places.place?.world.id === i, id); await g.js(() => { const w = places.place.world, c = w.camera ?? {}; places.look.reset({ ...c, ...(w.portrait ?? { dist: (c.dist ?? 34) * 0.72, pitch: 0.48 }) }); }); await g.wait(big ? 1800 : 1000);
    if (big) await g.page.screenshot({ path: path.join(big, id + '.png') }); await g.page.screenshot({ path: path.resolve(__dirname, `../shots/${id}.jpg`), type: 'jpeg', quality: big ? 60 : 74, scale: 'css' });
  }
  await g.close(); console.log(ids.length + ' pictures');
})().catch((e) => { console.error(e); process.exit(1); });
