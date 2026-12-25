"""What the measured numbers mean in words: which laws of physics a clip breaks. Used by catalogue.py and yardstick.py"""
import os
from clipbody import HERE

rows, group = [], ''
for line in open(os.path.join(HERE, 'catalogue.txt')):
    line = line.strip()
    if line.startswith('## '): group = line[3:]
    elif line and line[0] != '#':
        name, flags, have, can, hard, goal = [x.strip() for x in line.split('|')]; rows.append(dict(name=name, kind=group, flags=flags, have=have, can=can, hard=int(hard), goal=goal))
by_name = {r['name']: r for r in rows}
TRAVELS = lambda d: any(d['walks'])
cm = lambda x: f'up to {100 * x:.0f} cm' if x < 1 else 'more than 1 m'


def broken(r, d):
    """what the laws of physics say. Limits lie above what the same ruler finds on our own man in Rapier with one picture every 1/24 s
    (standing and walking: 0 cm, running up to 17 cm, fall 9.0 to 10.6)"""
    f, out = r['flags'], []
    if 'W' in f: return ['nothing carries him']
    if 'S' in f and r['name'] + '-rm' in by_name: return [f'see {r["name"]}-rm']
    fall = 0
    if 'H' in f: out.append('height of the jump is missing')
    elif 'P' not in f:
        for a, b, g, side, spin, most in d['flight']:
            T = b - a
            if T < .1: continue
            if abs(g + 9.81) > (3 if T < .16 else 2) and abs(g + 9.81) > abs(fall): fall = g + 9.81; out = [f'falls with {max(0, -g):.0f} instead of 9.8 m/s² for {T:.1f} s'] + [x for x in out if 'falls' not in x]
            if spin > 15 and spin > .4 * max(1, most): out.append('spin changes in the air')
    if not set(f) & set('SH'):
        if d['pulled down'] >= .03: out.append(f'floor would have to pull him down ({d["pulled down"]:.2f} s)')
        if d['push'] and d['push'][1] > 3.5: out.append(f'floor pushes with {d["push"][1]:.0f} x his weight')
    if not set(f) & set('PSH'):
        if d['grip'] and d['grip'] > 1.1: out.append(f'soles would slip (needs grip {min(d["grip"], 9.9):.1f}{" and more" if d["grip"] > 9.9 else ""}, ours have 1.1)')
        if d['drags'] > .2 and not TRAVELS(d): out.append(f'a foot that carries him glides {cm(d["drags"])}')
        b = d['balance']; far = .2 if TRAVELS(d) and abs(d['walks'][1]) > 2 else .1
        if b and b[0] > .1 and b[1] > far: out.append(f'balance point {cm(b[1])} outside the soles')
    e = max(d['effort'].items(), key=lambda x: x[1], default=('', 0)); word = {'abdomen': 'waist', 'head': 'neck'}.get(e[0], 'upper arm' if 'upper' in e[0] else 'elbow' if 'fore' in e[0] else 'hip')
    if e[1] > 1.1 and not set(f) & set('SH'): out.append(f'{word} needs {e[1]:.1f} x the strength we have')
    if d['sinks'] > .05: out.append(f'foot {cm(d["sinks"])} deep in the floor')
    return list(dict.fromkeys(out))


def slower(r, d):
    if set(r['flags']) & set('WHPSF') or not r['bad'] or TRAVELS(d) or d['slower'] in (None, 1.0) or d['flight']: return ''
    return 'shift the weight first, slowing alone does not help' if d['slower'] == 9 else f'fine at {d["slower"]:g} x the time'
