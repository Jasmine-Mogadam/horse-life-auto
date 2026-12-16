"""Monte-Carlo hypothesis: child = mix point + Gaussian noise, snapped to the nearest palette color.
The tool's order would then be by Voronoi-cell probability mass, not by centre distance.
Scored on batch 1 (and identical parents separately)."""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from b1_search import B1, X, idx, names, N, kendall, MIX
rng = np.random.default_rng(0)
Z = rng.standard_normal((6000, 3))

def mc_rank(t, sigma, q=1.0, w=(1, 1, 1), noise_space='rgb'):
    w = np.array(w, float)
    if noise_space == 'pow':
        s = np.clip(t ** q + Z * sigma, 0.5 ** q, 255 ** q)
    else:
        s = np.clip(t + Z * sigma, 0.5, 255) ** q
    P = X ** q
    d = ((s[:, None, :] - P[None]) ** 2 * w).sum(-1)
    c = np.bincount(d.argmin(1), minlength=N)
    centre = ((P - t ** q) ** 2 * w).sum(1)
    return np.lexsort((centre, -c))  # by frequency, ties by centre distance

def score(mixname, sigma, q, w, ns, rows=B1, verbose=False):
    s5 = s3 = in8 = ex = 0; taus = []
    for o in rows:
        a, b = idx[o['p1']], idx[o['p2']]
        r = [i for i in mc_rank(np.clip(MIX[mixname](a, b), .5, 255), sigma, q, w, ns) if a == b or i not in (a, b)]
        obs = [idx[x] for x in o['results']]
        s5 += len(set(obs) & set(r[:5])); s3 += len(set(obs[:3]) & set(r[:3])); in8 += len(set(obs) & set(r[:8])); ex += obs == r[:5]
        taus.append(kendall(obs, {i: k for k, i in enumerate(r)}))
        if verbose: print(f"   {o['p1']}+{o['p2']}: obs {o['results']}\n{'':18s}pred {[names[i] for i in r[:5]]}")
    return dict(top5=s5, top3=s3, in8=in8, tau=round(float(np.mean(taus)), 2), exact=ex)

if __name__ == '__main__':
    same = [o for o in B1 if o['p1'] == o['p2']]
    res = []
    for mixname in ['rgb', 'pow.45']:
        for q, w, ns, sig in [(1, (1, 1, 1), 'rgb', s) for s in (20, 30, 40, 55)] + [(1, (1, 3, 1), 'rgb', s) for s in (20, 30, 40, 55)] + \
                             [(.7, (1, 3, 1), 'pow', s) for s in (3, 5, 7, 9)] + [(.5, (1, 1, 1), 'pow', s) for s in (1, 1.5, 2, 3)]:
            a = score(mixname, sig, q, w, ns); b = score(mixname, sig, q, w, ns, rows=same)
            res.append((a['top5'], a['top3'], mixname, q, w, ns, sig, a, 'same:', b))
    res.sort(key=lambda x: (-x[0], -x[1]))
    for r in res[:15]: print(r[2:])
