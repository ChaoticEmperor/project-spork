// Puts an old or changed version of the game next to today's tests, so two versions can be compared with the SAME tests.
// A version is a folder (its src/ as it is on disk now, unsaved commits included) or a git name: HEAD, main, a commit.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
export const ROOT = resolve(new URL('..', import.meta.url).pathname);
const PLACE = join(ROOT, 'out', 'copies'), alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

// → the folder of the copy. It is thrown away when this process ends
export function copyOf(version, name) {
  mkdirSync(PLACE, { recursive: true });
  for (const d of readdirSync(PLACE)) if (!alive(+d.split('-').pop())) rmSync(join(PLACE, d), { recursive: true, force: true });   // left behind by a run that was stopped
  const to = join(PLACE, `${name}-${process.pid}`), from = resolve(version); rmSync(to, { recursive: true, force: true }); mkdirSync(to);
  if (existsSync(join(from, 'src', 'character.js'))) cpSync(join(from, 'src'), join(to, 'src'), { recursive: true });
  else {
    let tar; try { tar = execFileSync('git', ['-C', ROOT, 'archive', version, 'src'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { throw new Error(`"${version}" is neither a folder with a src/ nor a git version`); }
    execFileSync('tar', ['-x', '-C', to], { input: tar });
  }
  cpSync(join(ROOT, 'test'), join(to, 'test'), { recursive: true, filter: (f) => basename(f) !== '__pycache__' });
  cpSync(join(ROOT, 'package.json'), join(to, 'package.json')); symlinkSync(resolve(ROOT, 'node_modules'), join(to, 'node_modules'));
  return to;
}
process.on('exit', () => { if (existsSync(PLACE)) for (const d of readdirSync(PLACE)) if (d.endsWith('-' + process.pid)) rmSync(join(PLACE, d), { recursive: true, force: true }); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
