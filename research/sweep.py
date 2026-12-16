"""Sweep: target = power-mean_p per channel (RGB), distance computed in x**q space (q=1: RGB), optional channel weights."""
import json, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score import RGB, idx, obs, names, N
from colorspaces import rgb_to_lab
pairs_upd = [(idx[o['p1']], idx[o['p2']], idx[o['results'][0]]) for o in obs if not o.get('ordered') and not o.get('outdated')]
pairs_out = [(idx[o['p1']], idx[o['p2']], idx[o['results'][0]]) for o in obs if not o.get('ordered') and o.get('outdated')]
ordered = []
for o in obs:
    if not o.get('ordered'): continue
    A, B = o['p1'], o['p2']; res = o['results']
    if o['source'] == 'legacy':
        top = res[:3] if res[0] in (A, B) else [x for x in res if x not in (A, B)]
    else: top = res[:3]
    ordered.append((idx[A], idx[B], [idx[x] for x in top]))
def run(target_fn, dist_space, W=np.ones(3)):
    P = dist_space(RGB) * W
    def top(a, b, k=3):
        t = dist_space(target_fn(RGB[a], RGB[b])[None])[0] * W
        d = ((P - t) ** 2).sum(1)
        return np.argpartition(d, k)[:k]
    u = np.mean([x in top(a, b) for a, b, x in pairs_upd])
    ou = np.mean([x in top(a, b) for a, b, x in pairs_out])
    od = np.mean([x in top(a, b) for a, b, xs in ordered for x in xs])
    return u, ou, od
def pm(p):
    def f(a, b):
        a = np.maximum(a, 0.5); b = np.maximum(b, 0.5)
        return np.sqrt(a * b) if p == 0 else ((a ** p + b ** p) / 2) ** (1 / p)
    return f
def wmin(w):
    return lambda a, b: w * np.minimum(a, b) + (1 - w) * np.maximum(a, b)
pw = lambda q: (lambda x: np.maximum(x, 0) ** q)
if __name__ == '__main__':
    print('target, distspace -> upd top3, outdated top3, ordered top3')
    for p in [0, 0.25, 0.5, 0.75, 1]:
        for q in [0.5, 1, 'lab']:
            ds = rgb_to_lab if q == 'lab' else pw(q)
            print(f'pmean p={p} dist q={q}', np.round(run(pm(p), ds), 3))
    for w in [0.55, 0.6, 0.65, 0.7]:
        print(f'wmin w={w} dist rgb', np.round(run(wmin(w), pw(1)), 3))
