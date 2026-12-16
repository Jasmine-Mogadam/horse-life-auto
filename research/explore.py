import json, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from colorspaces import *
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pal = json.load(open(os.path.join(ROOT, 'research/raw/wiki/palette.json')))
names = pal['order']; idx = {n: i for i, n in enumerate(names)}
RGB = np.array([[int(pal['hex'][n][i:i+2], 16) for i in (0, 2, 4)] for n in names], float)
obs = json.load(open(os.path.join(ROOT, 'research/observations.json')))
spaces = {'rgb': lambda x: np.asarray(x, float), 'lab': rgb_to_lab, 'oklab': rgb_to_oklab, 'lin': lambda x: srgb_to_linear(np.asarray(x, float)) * 255}
for o in obs[:14]:
    a, b = RGB[idx[o['p1']]], RGB[idx[o['p2']]]
    print(o['p1'], '+', o['p2'], '->', o['results'])
    for sn, f in spaces.items():
        P = f(RGB)
        # mean in which space? mean in rgb then convert, and mean in space
        for mn, m in [('rgbmean', f((a + b) / 2)), ('spacemean', (f(a) + f(b)) / 2)]:
            d = np.linalg.norm(P - m, axis=1)
            order = [names[i] for i in np.argsort(d)[:7]]
            print(f'   {sn:6s} {mn:9s}', order)
