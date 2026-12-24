// write tuned numbers from a best_*.json back into src/config.js
import { readFileSync, writeFileSync } from 'node:fs';
const [,, file, which] = process.argv; const d = JSON.parse(readFileSync(file))[which]; let src = readFileSync('src/config.js', 'utf8');
const start = src.indexOf(`export const ${which} = {`); let end = src.indexOf('\n};', start); let block = src.slice(start, end);
const f = (v) => { const s = Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(3); return String(+s); };
d.table.forEach((r) => { const re = new RegExp(`\\{ v: ${r.v.toFixed(1)}, [^}]*\\}`); block = block.replace(re, `{ v: ${r.v.toFixed(1)}, ` + Object.keys(r).filter((k) => k !== 'v').map((k) => `${k}: ${f(r[k])}`).join(', ') + ' }'); });
block = block.replace(/width: \[[^\]]*\]/, `width: [${d.width.map(f).join(', ')}]`);
for (const k in d) { if (k === 'width' || typeof d[k] !== 'number') continue; block = block.replace(new RegExp(`\\b${k}: -?[\\d.]+`), `${k}: ${f(d[k])}`); }
writeFileSync('src/config.js', src.slice(0, start) + block + src.slice(end));
