// leaf.cjs — the pictures of leaves on a sheet, half of each at full size. NODE_PATH=$(npm root -g) node places/test/leaf.cjs <file.png> [names=all]
const open = require('./open.cjs'), fs = require('fs');
(async () => {
  const [, , file, names = ''] = process.argv, g = await open({ look: 'simple' });
  const [url, ms] = await g.js(async (names) => { const { leaves, LEAF } = await import('/places/leaves.js'), t0 = performance.now(), T = leaves(), ms = performance.now() - t0, N = T.image.width, L = names ? names.split(',') : Object.keys(LEAF), c = document.createElement('canvas'), col = Math.min(4, L.length); c.width = N * col; c.height = N * Math.ceil(L.length / col); const x = c.getContext('2d'); x.fillStyle = '#8fa3b0'; x.fillRect(0, 0, c.width, c.height);
    L.forEach((n, i) => { const d = T.image.data, o = LEAF[n] * N * N * 4, I = x.getImageData((i % col) * N, Math.floor(i / col) * N, N, N); for (let y = 0; y < N; y++) for (let q = 0; q < N; q++) { const a = o + ((N - 1 - y) * N + q) * 4, b = (y * N + q) * 4; if (d[a + 3] > 115) { I.data[b] = d[a] * 0.75; I.data[b + 1] = d[a + 1] * 0.85; I.data[b + 2] = d[a + 2] * 0.5; } } x.putImageData(I, (i % col) * N, Math.floor(i / col) * N); }); return [c.toDataURL('image/png'), ms]; }, names);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log('drawn in', Math.round(ms), 'ms'); await g.close();
})().catch((e) => { console.error(e); process.exit(1); });
