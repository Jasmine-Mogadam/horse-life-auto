"""Coordinate search of (p, q, wR, wB) with wG=3 fixed, objective = sheet 'updated' coverage-aware top-3 hit."""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fit2 import *
x = {'p': 0.5, 'q': 0.6, 'wR': 2.0, 'wB': 1.0}
steps = {'p': 0.05, 'q': 0.05, 'wR': 0.25, 'wB': 0.25}
f = lambda x: hit(UPD, x['p'], x['q'], np.array([x['wR'], 3.0, x['wB']]))
best = f(x)
for it in range(4):
    improved = False
    for k in x:
        for s in (-2, -1, 1, 2):
            y = dict(x); y[k] = round(y[k] + s * steps[k], 3)
            if y[k] <= 0: continue
            v = f(y)
            if v > best + 1e-9: best, x, improved = v, y, True
    print(it, x, round(best, 4))
    if not improved: break
print('final', x, report(x['p'], x['q'], (x['wR'], 3.0, x['wB'])))
