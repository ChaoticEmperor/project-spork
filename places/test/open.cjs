// open.cjs — opens the real page in headless Chrome with touch, for the other scripts in this folder.
// Needs Playwright (NODE_PATH=$(npm root -g)) and a Chromium: CHROME=/path/to/chrome if it is not found by itself.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.jpg': 'image/jpeg' }, SITE = process.env.SITE;      // SITE=http://localhost:8099/ tests a published folder on a real server instead of these files
// DOTS=0.25 draws a coarse picture: with it the new look is quick enough here for the tests that walk and edit
// LOOK=high|phone|simple fixes the quality of the picture. Without it the page decides by itself, and on a machine without a graphics card that means simple
module.exports = async function open({ w = 360, h = 740, hash = '', scale = 1, at = 'places/index.html', look = process.env.LOOK } = {}) {
  const exe = process.env.CHROME ?? (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const cx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: true, isMobile: true }), page = await cx.newPage(), log = [];
  page.on('console', (m) => { if (!/GPU stall|swiftshader/i.test(m.text())) log.push(m.type() + ': ' + m.text()); }); page.on('pageerror', (e) => log.push('PAGE ERROR ' + e.stack));
  await page.route('**/*', (r) => {
    const u = r.request().url().split('?')[0]; let f; if (SITE && u.startsWith(SITE)) return r.continue();
    if (u.startsWith('http://places.test/')) f = path.join(ROOT, u.slice(19) === 'index.html' && at === 'index.html' ? 'places/index.html' : u.slice(19)); else if (u.includes('/npm/')) f = path.join(ROOT, 'node_modules', u.split('/npm/')[1].replace(/@[\d.]+\//, '/')); else return r.abort();
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPE[path.extname(f)] ?? 'application/octet-stream', body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto((SITE ?? 'http://places.test/' + at) + (look ? '?look=' + look : '') + (hash ? '#' + hash : '')); await page.waitForFunction('!!window.places?.scene', null, { timeout: 60000 });
  if (hash) await page.waitForFunction('!!window.places.place || !document.getElementById("say").hidden && /mistake|not built/.test(document.getElementById("say").textContent)', null, { timeout: 60000 });
  if (process.env.DOTS) await page.evaluate((k) => { const v = places.view; v.easeOff = () => {}; v.renderer.setPixelRatio(k); if (v.w) v.resize(v.w, v.h); }, +process.env.DOTS);
  const cdp = await cx.newCDPSession(page), pts = new Map(), send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [...pts].map(([id, [x, y]]) => ({ id, x, y })) });
  const T = {
    async down(id, x, y) { pts.set(id, [x, y]); await send('touchStart'); }, async move(id, x, y) { pts.set(id, [x, y]); await send('touchMove'); }, async up(id) { pts.delete(id); await send(pts.size ? 'touchMove' : 'touchEnd'); }      // (a move without a finger that was there before lifts that finger)
   ,
    async two(x, y, a, b, n = 6) { pts.set(1, [x - a, y]); pts.set(2, [x + a, y]); await send('touchStart'); for (let i = 1; i <= n; i++) { const d = a + (b - a) * i / n; pts.set(1, [x - d, y]); pts.set(2, [x + d, y]); await send('touchMove'); } await T.up(1); await T.up(2); },      // two fingers, from a to b pixels from their middle
    async drag(x0, y0, x1, y1, n = 8) { await T.down(1, x0, y0); for (let i = 1; i <= n; i++) await T.move(1, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await T.up(1); },
    async middle(sel) { return page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width, b.height]; }, sel); },
    async tap(sel) { await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'nearest' }), sel); const [x, y] = await T.middle(sel); await T.down(5, x, y); await T.up(5); await page.waitForTimeout(80); },
  };
  return { browser, page, log, ...T, js: (f, a) => page.evaluate(f, a), wait: (ms) => page.waitForTimeout(ms), shot: (file) => page.screenshot({ path: file }), close: () => browser.close() };
};
