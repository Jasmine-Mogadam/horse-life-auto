"""Final scoreboard: every hypothesis scored on the same data with the same metrics.
  ordered  = legacy combos + wiki screenshots: share of observed top-3 results predicted in top 3 (14 pairs, 38 results)
  sheetU   = community sheet 'updated' rows (1,575): observed child ranks top 3 among colors the sheet covers (+parents)
  sheetO   = same for 'outdated' rows (4,516): a held-out check (params were tuned on sheetU only)
Run: python3 -I research/scoreboard.py > research/scoreboard.md
"""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fit2 import UPD, OUT, ORD, X, covered, N, target
from fit3 import infer_excluded
from score import hsv_mean, seg_dist, RGB
from colorspaces import rgb_to_lab, rgb_to_oklab, srgb_to_linear, linear_to_srgb
LAB, OK = rgb_to_lab(X), rgb_to_oklab(X)
def pw_dist(p, q, w):
    w = np.array(w, float)
    return lambda a, b: (((X ** q - target(X[a], X[b], p) ** q) ** 2) * w).sum(1)
H = {
    'H1 RGB mean -> nearest RGB': pw_dist(1, 1, (1, 1, 1)),
    'H2 RGB mean -> nearest Lab': lambda a, b: ((LAB - rgb_to_lab((X[a] + X[b]) / 2)) ** 2).sum(1),
    'H3 Lab mean -> nearest Lab': lambda a, b: ((LAB - (LAB[a] + LAB[b]) / 2) ** 2).sum(1),
    'H4 OKLab mean -> nearest OKLab': lambda a, b: ((OK - (OK[a] + OK[b]) / 2) ** 2).sum(1),
    'H5 linear-light mean -> nearest RGB': lambda a, b: ((X - linear_to_srgb((srgb_to_linear(X[a]) + srgb_to_linear(X[b])) / 2)) ** 2).sum(1),
    'H6 HSV mean (circular hue) -> nearest RGB': lambda a, b: ((X - hsv_mean(X[a], X[b])) ** 2).sum(1),
    'H7 geometric mean -> nearest RGB': pw_dist(0, 1, (1, 1, 1)),
    'H8 random lerp (distance to parent segment)': lambda a, b: seg_dist(X, X[a], X[b]) + 1e-3 * np.linalg.norm(X - (X[a] + X[b]) / 2, axis=1),
    'H9 palette-index midpoint': lambda a, b: np.abs(np.arange(N) - (a + b) / 2),
    'H10 RGB mean -> nearest "redmean"': None,
    'H11 sqrt-space mean+dist (p=q=0.5)': pw_dist(0.5, 0.5, (1, 1, 1)),
    'H12 power space p=.45 q=.7 w=(1,3,1)': pw_dist(0.45, 0.7, (1, 3, 1)),
}
def redmean(a, b):
    t = (X[a] + X[b]) / 2; rbar = (X[:, 0] + t[0]) / 2; d = X - t
    return (2 + rbar / 256) * d[:, 0] ** 2 + 4 * d[:, 1] ** 2 + (2 + (255 - rbar) / 256) * d[:, 2] ** 2
H['H10 RGB mean -> nearest "redmean"'] = redmean
excl, _ = infer_excluded(0.45, 0.7, (1, 3, 1))
def run(fn, data, cov, ex=None):
    A, B, C = data; hits = 0
    for a, b, c in zip(A, B, C):
        d = fn(a, b).astype(float)
        if ex is not None:
            d = d.copy(); m = ex.copy(); m[[a, b]] = False; d[m] = np.inf
        mask = covered.copy() if cov else np.ones(N, bool)
        mask[[a, b]] = True
        hits += ((d < d[c]) & mask).sum() < 3
    return hits / len(A)
rows = []
for name, fn in H.items():
    rows.append((name, run(fn, ORD, False), run(fn, UPD, True), run(fn, OUT, True)))
fn = H['H12 power space p=.45 q=.7 w=(1,3,1)']
rows.append(('**H12 + non-breedable filter (current model)**', run(fn, ORD, False, excl), run(fn, UPD, True, excl), run(fn, OUT, True, excl)))
print('| hypothesis | ordered top-3 (38) | sheet updated (1575) | sheet outdated (4516, held out) |')
print('|---|---|---|---|')
for r in rows: print(f'| {r[0]} | {r[1]:.0%} | {r[2]:.0%} | {r[3]:.0%} |')
