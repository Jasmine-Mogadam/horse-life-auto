import json, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from colorspaces import *
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pal = json.load(open(os.path.join(ROOT, 'research/raw/wiki/palette.json')))
names = pal['order']; idx = {n: i for i, n in enumerate(names)}
RGB = np.array([[int(pal['hex'][n][i:i+2], 16) for i in (0, 2, 4)] for n in names], float)
obs = json.load(open(os.path.join(ROOT, 'research/observations.json')))
for o in obs[:14]:
    a, b = RGB[idx[o['p1']]], RGB[idx[o['p2']]]
    m = (a + b) / 2; d = np.linalg.norm(RGB - m, axis=1); rank = np.argsort(np.argsort(d))
    seg = b - a; L2 = seg @ seg
    print(f"{o['p1']}{tuple(a.astype(int))} + {o['p2']}{tuple(b.astype(int))} mean={tuple(m.round())}")
    for r in o['results']:
        i = idx[r]; c = RGB[i]
        t = ((c - a) @ seg / L2) if L2 else 0
        perp = np.linalg.norm(c - (a + np.clip(t, 0, 1) * seg))
        print(f"   {r:12s} {tuple(c.astype(int))} dmean={d[i]:6.1f} rank={rank[i]:3d} t={t:5.2f} perp={perp:6.1f} idx={i}")
    print('   nearest:', [(names[j], round(d[j],1)) for j in np.argsort(d)[:8]])
