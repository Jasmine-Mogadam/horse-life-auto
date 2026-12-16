"""Check the gamma-skipped OKLab rule against every observation, and sweep its constants.
Reads only tracked files. Usage: python3 research/oklab_check.py
"""
import json, os, re, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = re.findall(r'"#(\w{6})[^"]*",\s*(\S+)', open(os.path.join(ROOT, 'src/data/colors.csv')).read())
idx = {n: i for i, (_, n) in enumerate(rows)}
RGB = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h, _ in rows]) / 255
OBS = json.load(open(os.path.join(ROOT, 'research/observations.json')))
TOOL = [o for o in OBS if str(o.get('origin', '')).startswith('batch-')]
FOAL = [o for o in OBS if o['source'] == 'foal']
A = np.array([[0.4122214708, 0.5363069944, 0.0514459929], [0.2119034982, 0.6806995058, 0.1073969864], [0.0883024619, 0.2817104430, 0.6299871528]])
B = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])

def space(gamma=1.0, root=1 / 3, lw=1.0):
    return ((RGB ** gamma @ A.T) ** root @ B.T) * [lw, 1, 1]

def order(S, o):
    return np.argsort(((S - (S[idx[o['p1']]] + S[idx[o['p2']]]) / 2) ** 2).sum(1), kind='stable')

def report(label, S):
    in5 = top3 = slot = 0
    for o in TOOL:
        r = order(S, o)[:5].tolist(); g = [idx[x] for x in o['results'][:5]]
        in5 += len(set(r) & set(g)); top3 += len(set(r[:3]) & set(g[:3])); slot += sum(a == b for a, b in zip(r, g))
    out = f'{label:24} tool: in5 {in5}/{5 * len(TOOL)} top3 {top3}/{3 * len(TOOL)} exact slot {slot}/{5 * len(TOOL)}'
    for name, flag in (('current', False), ('outdated', True)):
        R = [o for o in FOAL if o['outdated'] == flag]
        pos = np.array([order(S, o)[:5].tolist().index(idx[o['results'][0]]) if idx[o['results'][0]] in order(S, o)[:5] else 9 for o in R])
        out += f' | {name} foals ({len(R)}): top3 {(pos < 3).mean():.1%} top5 {(pos < 5).mean():.1%}'
    print(out)

if __name__ == '__main__':
    report('RULE', space())
    for g in (0.8, 0.9, 1.1, 1.2, 2.2): report(f'decode gamma {g}', space(gamma=g))
    for e in (0.25, 0.4, 0.5): report(f'root {e}', space(root=e))
    for w in (0.8, 0.9, 1.1, 1.2): report(f'lightness weight {w}', space(lw=w))
