// publish.mjs — copies exactly what the page needs into a folder that any plain web server can host. node places/publish.mjs <folder>
// index.html goes to the root, places/ and src/ beside it. Three.js, Rapier and the fonts still come from their CDNs. The folder is emptied first.
import { readFileSync, mkdirSync, writeFileSync, copyFileSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs'; import { dirname, join, normalize, relative, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { PLACES } from './list.js';
const root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2] && resolve(process.argv[2]); if (!out) { console.error('Which folder?'); process.exit(1); }
if (existsSync(out) && readdirSync(out).length && !existsSync(join(out, 'places/main.js'))) { console.error(`${out} holds something else, so I leave it alone`); process.exit(1); }
const files = new Set(), follow = (f) => { if (files.has(f)) return; files.add(f); for (const [, , p] of readFileSync(join(root, f), 'utf8').matchAll(/(?:from\s*|import\s*\(\s*|import\s+)(['"])(\.{1,2}\/[^'"`]+)\1/g)) follow(normalize(join(dirname(f), p))); };
follow('places/main.js'); for (const p of PLACES) { follow(`places/worlds/${p.id}.js`); files.add(`places/shots/${p.id}.jpg`); }
rmSync(out, { recursive: true, force: true }); for (const f of files) { mkdirSync(dirname(join(out, f)), { recursive: true }); copyFileSync(join(root, f), join(out, f)); }
const html = readFileSync(join(root, 'places/index.html'), 'utf8'), here = /const here = .*;\n/; if (!here.test(html)) throw new Error('index.html has changed: I cannot find the line with the path'); writeFileSync(join(out, 'index.html'), html.replace(/\/\/ The page works from.*\n/, '').replace(here, "const here = './places/';\n"));
let all = 0; const walk = (d) => readdirSync(d).sort().forEach((n) => { const f = join(d, n), s = statSync(f); if (s.isDirectory()) walk(f); else { all += s.size; console.log(String(s.size).padStart(8), relative(out, f)); } }); walk(out); console.log(String(all).padStart(8), 'bytes together');
