"""Regress child color (sheet membership rows) on parent features, to see what the 'target' point looks like."""
import json, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from colorspaces import *
from score import RGB, idx, obs, names
rows = [o for o in obs if not o.get('ordered')]
def feats(o, space):
    a, b, x = space(RGB[idx[o['p1']]]), space(RGB[idx[o['p2']]]), space(RGB[idx[o['results'][0]]])
    return a, b, x
for sname, space in [('rgb', lambda v: v), ('hsv', rgb_to_hsv), ('lab', rgb_to_lab)]:
    for subset in ['upd', 'all']:
        R = [o for o in rows if subset == 'all' or not o.get('outdated')]
        A = []; Y = []
        for o in R:
            a, b, x = feats(o, space)
            lo, hi = np.minimum(a, b), np.maximum(a, b)
            A.append(np.concatenate([lo, hi, [1]])); Y.append(x)
        A = np.array(A); Y = np.array(Y)
        W, *_ = np.linalg.lstsq(A, Y, rcond=None)
        res = Y - A @ W
        print(sname, subset, 'n', len(R), 'rmse/ch', np.sqrt((res ** 2).mean(0)).round(3))
        print('  coef rows=[lo0 lo1 lo2 hi0 hi1 hi2 1], cols=out channel\n', W.round(3))
