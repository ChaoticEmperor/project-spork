// same.mjs — did work on the look change anything he can touch? node places/test/same.mjs [git revision to compare with, default: main]
// Compares ground, paint, things with their ids, routes, colliders and the simple shapes of all places. For everybody who gives a place its `real` block.
import { createHash } from 'node:crypto'; import { readdirSync, mkdtempSync, symlinkSync, rmSync } from 'node:fs'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
const here = fileURLToPath(new URL('../..', import.meta.url)), old = mkdtempSync(join(tmpdir(), 'places-')); let bad = 0; execSync(`git archive ${process.argv[2] ?? 'main'} places src package.json | tar x -C ${old}`, { cwd: here }); symlinkSync(join(here, 'node_modules'), join(old, 'node_modules'));
const print = async (root, id) => {
  const { Place } = await import(join(root, 'places/place.js')), { makeKind } = await import(join(root, 'places/model.js')), w = (await import(join(root, `places/worlds/${id}.js`))).default, h = createHash('md5');
  for (const [seed, rich, hard] of [[1, 0.5, 0.5], [7, 1, 1], [3, 0, 0]]) { const P = new Place(w, { seed, rich, hard }); h.update(JSON.stringify([P.H, P.P, P.things.map(({ stuff, ...o }) => o), P.start, w.route?.(P.p)])); if (seed === 1) for (const k in P.kinds) h.update(JSON.stringify(makeKind(P.kinds[k]).map((x) => [x.solids, Array.from(x.geometry.attributes.position.array)]))); } return h.digest('hex');
};
for (const f of readdirSync(join(old, 'places/worlds'))) { const id = f.slice(0, -3); if (await print(old, id) !== await print(here, id)) { bad++; console.log('DIFFERENT', id); } } rmSync(old, { recursive: true, force: true });
console.log(bad ? bad + ' places have changed' : 'all the same: ground, paint, things, ids, routes, colliders, simple shapes'); process.exit(bad ? 1 : 0);
