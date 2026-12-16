"""Port of the shipped (pre-cloud) model and its score per batch."""
from cloud_lib import *


def mix_blend(a, b, p=.35, alpha=.2, pv=.25):
    x, y = X[a], X[b]
    pm = ((x ** p + y ** p) / 2) ** (1 / p)
    (h1, s1, v1), (h2, s2, v2) = HSV[a], HSV[b]
    z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2
    v = ((max(v1, 1e-3) ** pv + max(v2, 1e-3) ** pv) / 2) ** (1 / pv)
    hs = hsv2rgb(np.angle(z) / (2 * np.pi), min(1, abs(z)), v)
    return np.maximum(.5, alpha * hs + (1 - alpha) * pm)


if __name__ == '__main__':
    for q in (.7, .75):
        pred = mixpred(mix_blend, Metric(q))
        print('q', q, 'all', fmt(score_rows(pred)), 'sheet', f"{score_sheet(pred):.1%}")
        for g in GROUPS:
            print('   ', g, fmt(score_rows(pred, [o for o in TOOL if o['grp'] == g])))
    pred = mixpred(mix_blend, Metric(.75))
    print('sheet updated new protocol', f"{score_sheet(pred):.1%}", 'old', f"{score_sheet(pred, drop_parents=False):.1%}",
          'outdated new', f"{score_sheet(pred, SHEET_OLD):.1%}")
    from collections import Counter
    for nm, rows in (('updated', SHEET), ('outdated', SHEET_OLD)):
        print(nm, len(rows), 'pairs by #children', sorted(Counter(len(v) for v in sheet_pairs(rows).values()).items()))
