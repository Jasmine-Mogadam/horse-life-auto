"""Collect t* (feasible mix points, RGB metric w=(1,3,1)) for batch 1 and compare with candidate mixing rules."""
import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from b1_inverse import make, solve
from b1_search import B1, X, idx, MIX, HYB
D = make('pow', 1, (1, 3, 1))
T = {}
for o in B1:
    a, b = idx[o['p1']], idx[o['p2']]
    sols = [solve(D, o, s, seed=k, iters=3000) for k, s in enumerate([MIX['pow.45'](a, b), MIX['rgb'](a, b), np.mean([X[idx[x]] for x in o['results']], 0)])]
    t, pred, sc = max(sols, key=lambda x: x[2])
    T[f"{o['p1']}+{o['p2']}"] = t.tolist()
json.dump(T, open(os.path.join(HERE, 'b1_tstar.json'), 'w'), indent=1)
cands = {'rgb': MIX['rgb'], 'pow.45': MIX['pow.45'], 'hsv hybrid': HYB['hsv V(pow.45) + S-weighted hue vec'],
         'oklab mean': MIX['oklab mean (=OKLCh vec)'], 'oklab L(pow.45)+ab': HYB['oklab L(pow0.45) + mean ab x1.0']}
err = {k: [] for k in cands}
for o in B1:
    a, b = idx[o['p1']], idx[o['p2']]; t = np.array(T[f"{o['p1']}+{o['p2']}"])
    line = f"{o['p1']+'+'+o['p2']:22s} t*={np.round(t).astype(int).tolist()}"
    for k, f in cands.items():
        m = f(a, b); e = np.sqrt((((m - t) ** 2) * [1, 3, 1]).sum()); err[k].append(e)
        line += f" | {k}:{np.round(m).astype(int).tolist()}"
    print(line)
for k, v in err.items(): print(k, 'median weighted err', round(float(np.median(v)), 1), 'mean', round(float(np.mean(v)), 1))
