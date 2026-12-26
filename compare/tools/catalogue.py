"""Measures every Mesh2Motion clip on our own body and writes compare/CATALOGUE.md and compare/tools/clips.json.
Needs numpy. First unpack the clips (they are not in this repository, CC0, github.com/Mesh2Motion/mesh2motion-app):
  node compare/tools/unpack.mjs <mesh2motion>/static/assets/human/animations out/clips
  cp <mesh2motion>/static/assets/human/variations/base.glb out/base.glb
  python3 compare/tools/catalogue.py
What the clips DO comes from measure.py. What we make of them (have it, could physics do it, objective, difficulty) is written by hand in catalogue.txt."""
import json, os, sys
from clipbody import CLIPS, HERE
from catalogue_words import TRAVELS, broken, rows, slower
from measure import measure

there = {f[:-4] for f in os.listdir(CLIPS) if f.endswith('.glb')}
if there != {r['name'] for r in rows}: sys.exit(f'catalogue.txt and the clips differ: {sorted(there ^ {r["name"] for r in rows})}')
D = {r['name']: measure(r['name'], travels='L' in r['flags'] and r['kind'] == rows[0]['kind'] or r['name'] == 'push')[0] for r in rows}


def carried(r, d):
    n, out = d['length'], []
    if 'W' in r['flags']: return 'nothing'
    if 'P' in r['flags']: out.append('something not shown')
    c = dict(d['carries'])
    for a, b, w in (('left foot', 'right foot', 'feet'), ('left hand', 'right hand', 'hands'), ('left knee', 'right knee', 'knees'), ('left forearm', 'right forearm', 'forearms')):
        if a in c and b in c:
            x, y = (sum(q - p for p, q in c[k]) / n for k in (a, b))
            if TRAVELS(d) and w == 'feet' and max(x, y) < .97: out.append(f'feet in turn, {50 * (x + y):.0f}% each'); del c[a], c[b]
            elif min(x, y) > .97: out.append('both ' + w); del c[a], c[b]
    for k, v in c.items():
        s = sum(q - p for p, q in v) / n; out.append(k if s > .97 else f'{k} {100 * s:.0f}%')
    if d['air'] and not set(r['flags']) & set('PH'): out.append(f'air {100 * sum(b - a for a, b in d["air"]) / n:.0f}%')
    return ', '.join(out[:3]) + (' and more' if len(out) > 3 else '') or 'nothing'


def speed(d):
    p = d['peak']; v = d['walks']; h = max('LR', key=lambda s: p['hand' + s][0]); f = max('LR', key=lambda s: p['foot' + s][0]); out = []
    if any(v): out.append(f'goes {max(abs(v[0]), abs(v[1])):.1f}')
    for w, s, q in (('hand', h, p['hand' + h]), ('foot', f, p['foot' + f])):
        if q[0] >= 1: out.append(f'{w} {q[0]:.0f}' + ('' if any(v) else f' at {q[1]:.1f} s'))
    return ', '.join(out) or 'slow'


num = {}
for r in rows: d = D[r['name']]; r['bad'] = broken(r, d); r['slower'] = slower(r, d)
count = lambda key, v: sum(r[key] == v for r in rows)
real = [r for r in rows if not set(r['flags']) & set('WHPS')]; one = [r for r in real if not TRAVELS(D[r['name']]) and not D[r['name']]['flight'] and 'F' not in r['flags']]
md = f"""# All {len(rows)} clips of Mesh2Motion, measured

The clips are a yardstick only: the game never plays them and nothing is copied from them. This list says what each move is for, so that our man can do it with his own muscles.
Made by `compare/tools/catalogue.py`. The numbers are measured on our own 14 body parts, the last four columns are judged by hand (`catalogue.txt`). Every number per clip (contacts, paths, turn, lean, peaks) is in `tools/clips.json`. Nine moves have a full page in `tools/moves.json`.

- **Got it**: yes {count('have', 'yes')}, partly {count('have', 'part')}, no {count('have', 'no')}. **Physics can do it**: yes {count('can', 'yes')}, only a slower or smaller version {count('can', 'part')}, no {count('can', 'no')}.
- **Laws broken**: {sum(bool(r['bad']) for r in real)} of the {len(real)} clips that can be judged fully. In the other {len(rows) - len(real)} something is missing in the clip: a chair, the height of a jump, the way he travels, or anything that carries him.
- Blows and shots (hit-chest, hit-head, sword-block, idle-shield-break and the like) look worse than they are: the push of the other man is not in the clip.
- Of the {len(one)} clips without travel and flight, {sum(not r['bad'] for r in one)} work at their own speed, {sum('fine' in r['slower'] for r in one)} if he takes longer, and {sum('shift' in r['slower'] for r in one)} only if he shifts his weight first or takes a step.

How to read it: **loop** goes round and round (or ends as it began), **once** does not. Speeds in m/s. "At 0.3 s" is when the hand or foot is fastest. **Balance point** is the point the floor has to push at, with all swinging of arms and legs counted in. If it lies outside the soles, no floor and no muscle can make that move. "Fine at 1.5 x the time": the same path, slower, stays inside the floor's push, the grip and the strength of our muscles. Hard: 1 easy to 5 very hard, seen from what our man can do today.

How far to trust it: the same ruler on recordings of our own man in Rapier finds a fall of 9.8 m/s² and 0 cm outside the soles for standing, walking, turning and jumping. With only 24 pictures a second, as the clips have, running shows up to 17 cm by mistake, so running counts from 20 cm. The clips are bent onto our body, so a few centimetres mean nothing. Knocks shorter than 0.04 s cannot be seen.
"""
for g in dict.fromkeys(r['kind'] for r in rows):
    md += f'\n## {g}\n\n| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |\n|---|---|---|---|---|---|---|---|---|\n'
    for r in rows:
        if r['kind'] != g: continue
        d = D[r['name']]; law = '; '.join(r['bad'][:3]) or ('travel left out' if 'S' in r['flags'] else 'balance not judged' if 'P' in r['flags'] else 'ok')
        if r['slower']: law += '. ' + r['slower'][0].upper() + r['slower'][1:]
        md += f"| {r['name']} | {d['length']:.1f} s {'loop' if 'L' in r['flags'] else 'once'} | {carried(r, d)} | {speed(d)} | {law} | {r['have']} | {dict(part='smaller').get(r['can'], r['can'])} | {r['goal'][0].upper() + r['goal'][1:]} | {r['hard']} |\n"
open(os.path.join(HERE, '..', 'CATALOGUE.md'), 'w').write(md)
with open(os.path.join(HERE, 'clips.json'), 'w') as f:
    f.write('{\n' + ',\n'.join(json.dumps(r['name']) + ': ' + json.dumps({k: v for k, v in D[r['name']].items() if k != 'name'} | {'breaks': r['bad']}, separators=(',', ':')) for r in rows) + '\n}\n')
print(md.split('How to read')[0])
