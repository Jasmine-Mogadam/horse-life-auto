"""t* (feasible mix point) for every tool row under the x^0.7, w=(1,3,1) metric, saved to research/tstar.json,
then regressions of t* on parent features in a few spaces to look for a closed-form mixing rule."""
import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from b1_inverse import make, solve
from b1_search import B1, X, idx, MIX, HSV
from colorspaces import rgb_to_oklab, rgb_to_lab
D = make('pow', .7, (1, 3, 1))
path = os.path.join(HERE, 'tstar.json')
T = json.load(open(path)) if os.path.exists(path) else {}
for o in B1:
    key = f"{o['p1']}+{o['p2']}"
    if key in T: continue
    a, b = idx[o['p1']], idx[o['p2']]
    starts = [MIX['pow.45'](a, b), MIX['rgb'](a, b), np.mean([X[idx[x]] for x in o['results']], 0), np.mean([X[idx[x]] for x in o['results'][:3]], 0)]
    sols = [solve(D, o, s, seed=k, iters=3000) for k, s in enumerate(starts)]
    t, pred, sc = max(sols, key=lambda x: x[2])
    T[key] = {'t': t.tolist(), 'overlap': len(set(pred) & set(o['results'])), 'inorder': sum(x == y for x, y in zip(pred, o['results']))}
json.dump(T, open(path, 'w'), indent=1)
rows = [(o, np.array(T[f"{o['p1']}+{o['p2']}"]['t'])) for o in B1 if o['p1'] != o['p2']]
print('distinct-parent rows', len(rows))
def fitreg(name, feat, target_space, back=None):
    F = np.array([feat(idx[o['p1']], idx[o['p2']]) for o, _ in rows]); Y = np.array([target_space(t) for _, t in rows])
    W, *_ = np.linalg.lstsq(F, Y, rcond=None); pred = F @ W
    # error measured in the metric space (x^.7 with w=(1,3,1))
    P = np.array([back(p) if back else p for p in pred]); Tt = np.array([t for _, t in rows])
    e = np.sqrt((((np.clip(P, .5, 255) ** .7 - Tt ** .7) ** 2) * [1, 3, 1]).sum(1))
    print(f'{name:45s} mean metric err {e.mean():6.2f}  max {e.max():6.2f}')
    return W
lohi = lambda a, b: np.concatenate([np.minimum(X[a], X[b]), np.maximum(X[a], X[b]), [1]])
lohi_p = lambda p: (lambda a, b: np.concatenate([np.minimum(X[a], X[b]) ** p, np.maximum(X[a], X[b]) ** p, [1]]))
fitreg('RGB: t ~ lo, hi per channel (+cross)', lohi, lambda t: t)
for p in (0.45, 0.6):
    fitreg(f'x^{p}: t^{p} ~ lo^{p}, hi^{p}', lohi_p(p), lambda t, p=p: t ** p, lambda y, p=p: np.clip(y, 1e-3, None) ** (1 / p))
OK = rgb_to_oklab(X)
from b1_search import oklab_to_rgb, lab_to_rgb
okfe = lambda a, b: np.concatenate([OK[a] + OK[b], [min(OK[a][0], OK[b][0]), 1]])
fitreg('OKLab: t ~ sum, minL', okfe, rgb_to_oklab, oklab_to_rgb)
for mn in ['pow.45', 'rgb']:
    e = []
    for o, t in rows:
        m = MIX[mn](idx[o['p1']], idx[o['p2']]); e.append(np.sqrt((((m ** .7 - t ** .7) ** 2) * [1, 3, 1]).sum()))
    print(f'{mn:45s} mean metric err {np.mean(e):6.2f}  max {np.max(e):6.2f}')
for o, t in rows:
    print(f"  {o['p1']+'+'+o['p2']:22s} {X[idx[o['p1']]].astype(int).tolist()} {X[idx[o['p2']]].astype(int).tolist()} t*={np.round(t).astype(int).tolist()} ov={T[o['p1']+'+'+o['p2']]['overlap']}")
