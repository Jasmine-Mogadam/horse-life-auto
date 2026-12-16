"""Pin down the distance metric with identical-parent tool rows (mix point == parent)."""
import json, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from score import RGB, idx, names
from colorspaces import rgb_to_lab, rgb_to_oklab, rgb_to_hsv
X = np.maximum(RGB, .5)
cases = {'Burn': ['Burn', 'Amber', 'Tomato', 'ReddishOrange', 'Rosewood'], 'Cyan': ['Cyan', 'Tide', 'Sprout', 'Spritz', 'Azure']}
for c, res in cases.items():
    a = X[idx[c]]
    print(c, a.astype(int).tolist())
    for r in res + ['Rhubarb', 'Cardinal', 'Cherry', 'Carmine', 'Raspberry', 'Oasis', 'Larimar', 'Wisp', 'Tranquil']:
        if r in idx and (r in res or c == 'Burn' and r in ('Rhubarb', 'Cardinal', 'Cherry', 'Carmine') or c == 'Cyan' and r in ('Raspberry', 'Oasis', 'Larimar', 'Wisp', 'Tranquil')):
            x = X[idx[r]]; h1, h2 = rgb_to_hsv(a), rgb_to_hsv(x)
            print(f'   {r:14s} {x.astype(int).tolist()} diff={(x-a).astype(int).tolist()} hsv={np.round(h2,3).tolist()} (parent {np.round(h1,3).tolist()})')
