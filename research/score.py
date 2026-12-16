"""Score color-breeding hypotheses against research/observations.json.
Each hypothesis maps (parentA rgb, parentB rgb) -> score for every palette color (lower = more likely);
the predicted tool list is the palette sorted by score (parents included in the ranking, like the game tool).
Usage: python3 -I research/score.py [--md research/scoreboard.md]
"""
import json, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from colorspaces import *
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pal = json.load(open(os.path.join(ROOT, 'research/raw/wiki/palette.json')))
names = pal['order']; idx = {n: i for i, n in enumerate(names)}
RGB = np.array([[int(pal['hex'][n][i:i+2], 16) for i in (0, 2, 4)] for n in names], float)
LAB = rgb_to_lab(RGB); OK = rgb_to_oklab(RGB); HSV = rgb_to_hsv(RGB)
N = len(names)
obs = json.load(open(os.path.join(ROOT, 'research/observations.json')))

def pmean(a, b, p):
    a = np.maximum(a, 0.5); b = np.maximum(b, 0.5)
    if abs(p) < 1e-9: return np.sqrt(a * b)
    return ((a ** p + b ** p) / 2) ** (1 / p)

def near(space, target):
    return np.linalg.norm(space - target, axis=-1)

def hsv_mean(a, b):
    ha, hb = rgb_to_hsv(a), rgb_to_hsv(b)
    ang = np.angle(np.exp(2j * np.pi * ha[0]) + np.exp(2j * np.pi * hb[0])) / (2 * np.pi) % 1
    h, s, v = ang, (ha[1] + hb[1]) / 2, (ha[2] + hb[2]) / 2
    i = int(h * 6) % 6; f = h * 6 - int(h * 6)
    p_, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    return 255 * np.array([(v, t, p_), (q, v, p_), (p_, v, t), (p_, q, v), (t, p_, v), (v, p_, q)][i])

def seg_dist(space, a, b):
    ab = b - a; L2 = ab @ ab
    t = np.clip(((space - a) @ ab) / L2, 0, 1) if L2 > 0 else np.zeros(len(space))
    return np.linalg.norm(space - (a + t[:, None] * ab), axis=1)

H = {
    'H1 RGB mean, RGB dist':        lambda a, b: near(RGB, (a + b) / 2),
    'H2 RGB mean, Lab dist':        lambda a, b: near(LAB, rgb_to_lab((a + b) / 2)),
    'H3 Lab mean, Lab dist':        lambda a, b: near(LAB, (rgb_to_lab(a) + rgb_to_lab(b)) / 2),
    'H4 OKLab mean, OKLab dist':    lambda a, b: near(OK, (rgb_to_oklab(a) + rgb_to_oklab(b)) / 2),
    'H5 linear-light mean, RGB dist': lambda a, b: near(RGB, linear_to_srgb((srgb_to_linear(a) + srgb_to_linear(b)) / 2)),
    'H6 HSV mean (circ hue), RGB dist': lambda a, b: near(RGB, hsv_mean(a, b)),
    'H7 geometric mean, RGB dist':  lambda a, b: near(RGB, pmean(a, b, 0)),
    'H8 power mean p=0.5, RGB dist': lambda a, b: near(RGB, pmean(a, b, 0.5)),
    'H9 geometric mean, Lab dist':  lambda a, b: near(LAB, rgb_to_lab(pmean(a, b, 0))),
    'H10 RGB segment dist (random lerp)': lambda a, b: seg_dist(RGB, a, b) + 1e-3 * near(RGB, (a + b) / 2),
    'H11 palette-index mean':        None,  # handled specially
}

def ranking(hname, A, B):
    a, b = RGB[idx[A]], RGB[idx[B]]
    if hname.startswith('H11'):
        m = (idx[A] + idx[B]) / 2; s = np.abs(np.arange(N) - m)
    else:
        s = H[hname](a, b)
    return np.argsort(s, kind='stable')

def eval_h(hname, fn=None):
    rk = fn or (lambda A, B: ranking(hname, A, B))
    r = {'ord_top3': [0, 0], 'ord_exact': [0, 0], 'upd': [0, 0], 'upd5': [0, 0], 'out': [0, 0], 'upd_rank': [], 'wiki45': [0, 0]}
    for o in obs:
        A, B = o['p1'], o['p2']
        if A not in idx or B not in idx: continue
        order = rk(A, B); pos = np.empty(N, int); pos[order] = np.arange(N)
        top3 = set(order[:3].tolist())
        if o.get('ordered'):
            res = [x for x in o['results'] if x in idx]
            if o['source'] == 'legacy':
                nonpar = [x for x in res if x not in (A, B)]
                obs_top = res[:3] if res[0] in (A, B) else nonpar  # parents first => real order
            else:
                obs_top = res[:3]
            for x in obs_top:
                r['ord_top3'][0] += idx[x] in top3; r['ord_top3'][1] += 1
            r['ord_exact'][0] += [names[i] for i in order[:len(obs_top)]] == obs_top; r['ord_exact'][1] += 1
            if o.get('complete'):
                for x in res[3:5]:
                    if x in (A, B): continue
                    r['wiki45'][0] += 3 <= pos[idx[x]] < 5; r['wiki45'][1] += 1
        else:
            x = idx[o['results'][0]]
            k = 'out' if o.get('outdated') else 'upd'
            r[k][0] += pos[x] < 3; r[k][1] += 1
            if k == 'upd':
                r['upd5'][0] += pos[x] < 5; r['upd5'][1] += 1; r['upd_rank'].append(pos[x])
    f = lambda v: f"{v[0]}/{v[1]} ({100*v[0]/max(v[1],1):.0f}%)"
    return {'hyp': hname, 'ordered top3 recall': f(r['ord_top3']), 'ordered exact order': f(r['ord_exact']),
            'wiki rank4-5': f(r['wiki45']), 'sheet updated top3': f(r['upd']), 'sheet updated top5': f(r['upd5']),
            'sheet updated median rank': int(np.median(r['upd_rank'])) + 1, 'sheet outdated top3': f(r['out']),
            '_upd': r['upd'][0] / max(r['upd'][1], 1), '_ord': r['ord_top3'][0] / max(r['ord_top3'][1], 1)}

def table(rows):
    cols = [c for c in rows[0] if not c.startswith('_')]
    out = ['| ' + ' | '.join(cols) + ' |', '|' + '---|' * len(cols)]
    for r in rows: out.append('| ' + ' | '.join(str(r[c]) for c in cols) + ' |')
    return '\n'.join(out)

if __name__ == '__main__':
    rows = [eval_h(h) for h in H]
    # power-mean sweep
    for p in [-0.5, 0.25, 0.75, 1.5]:
        rows.append(eval_h(f'power mean p={p}, RGB dist', lambda A, B, p=p: np.argsort(near(RGB, pmean(RGB[idx[A]], RGB[idx[B]], p)), kind='stable')))
    print(table(rows))
    if '--md' in sys.argv:
        open(sys.argv[sys.argv.index('--md') + 1], 'w').write(table(rows) + '\n')
