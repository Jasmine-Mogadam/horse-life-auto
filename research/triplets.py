"""Complete top-3 sets (3 distinct children for one pair) from the community sheet, 'updated' block."""
import json, collections, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score import RGB, idx, obs, names
def triplets(outdated=False):
    d = collections.defaultdict(set)
    for x in obs:
        if x.get('ordered') or bool(x.get('outdated')) != outdated: continue
        d[tuple(sorted((x['p1'], x['p2'])))].add(x['results'][0])
    return {k: v for k, v in d.items() if len(v) == 3}
if __name__ == '__main__':
    T = triplets()
    selfc = sum(1 for k, v in T.items() if set(k) & v)
    print('triplets', len(T), 'containing a parent', selfc)
    for k, v in list(T.items())[:40]:
        a, b = RGB[idx[k[0]]], RGB[idx[k[1]]]
        print(k[0], a.astype(int).tolist(), '+', k[1], b.astype(int).tolist(), '->', [(n, RGB[idx[n]].astype(int).tolist()) for n in v])
