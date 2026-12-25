// One of the gate's helpers: plays the runs it is handed, for either version, and sends back what happened.
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
console.log = () => {};
const loaded = new Map(), load = (root) => loaded.get(root) ?? loaded.set(root, import(root + '/test/runs.mjs')).get(root);
process.on('message', async ({ id, root, group, name, seeds, suite }) => {
  if (suite) { // a part of npm test
    const r = await promisify(execFile)(process.execPath, [root + '/test/suite.mjs', suite], { maxBuffer: 1 << 24 }).catch((e) => e);
    const lines = (r.stdout ?? '').split('\n').filter((l) => /^(ok|FELL|FAIL)/.test(l));
    process.send({ id, out: { ok: lines.filter((l) => l.startsWith('ok')).length, bad: lines.filter((l) => !l.startsWith('ok')), crash: r.code && !lines.some((l) => !l.startsWith('ok')) ? String(r.stderr).trim().split('\n').slice(-6).join('\n') : null } }); return;
  }
  const out = [];
  for (const seed of seeds) {
    try { const { one } = await load(root); out.push({ seed, ...one(group, name, seed) }); }
    catch (e) { out.push({ seed, fell: 0, crash: e.stack?.split('\n').slice(0, 3).join(' ') ?? String(e) }); }
  }
  process.send({ id, out });
});
