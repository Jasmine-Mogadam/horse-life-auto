"""Ablation of the symmetric-feature regression (cloud_regress.py): which cross-channel terms carry the signal?"""
import itertools
from cloud_explore import *

Q = .7


def F(a, b, groups, base):
    x, y = X[a] ** Q, X[b] ** Q
    if base == 'pm':  # use the power-mean point in u space as the 'sum' term
        s = ((X[a] ** .5 + X[b] ** .5) / 2) ** (1 / .5 * Q) * np.ones(3)
    else: s = (x + y) / 2
    d = x - y
    out = [s, [1]]
    G = {'absd': np.abs(d), 'dd': [d[0] * d[1], d[1] * d[2], d[0] * d[2]], 'd2': d ** 2,
         'sd': [s[0] * s[1], s[1] * s[2], s[0] * s[2]], 's2': s ** 2,
         'ddn': np.array([d[0] * d[1], d[1] * d[2], d[0] * d[2]]) / (1 + np.abs(d).sum())}
    for g in groups: out.append(G[g])
    return np.concatenate([np.ravel(v) for v in out])


def fitB(groups, base, train):
    Fm = np.array([F(a, b, groups, base) for a, b, t, g in train]); Y = np.array([t ** Q for a, b, t, g in train])
    w = np.sqrt(np.array([5 if g == 'tool' else 1 for a, b, t, g in train]))[:, None]
    lam = 1e-3 * np.eye(Fm.shape[1])
    A = (Fm * w).T @ (Fm * w) + lam; B = np.linalg.solve(A, (Fm * w).T @ (Y * w))
    return B


def mk(groups, base, B):
    return lambda a, b: np.clip(F(a, b, groups, base) @ B, .5 ** Q, 255 ** Q) ** (1 / Q)


if __name__ == '__main__':
    sheet_train = [p for p in PTS if p[3] == 'updated']
    for base in ('mean', 'pm'):
        for groups in ([], ['absd'], ['dd'], ['d2'], ['dd', 'd2'], ['absd', 'dd'], ['absd', 'dd', 'd2'], ['ddn'],
                       ['absd', 'dd', 'd2', 'sd', 's2']):
            def fit_fn(tr):
                return fitB(groups, base, sheet_train + [(o['a'], o['b'], np.array(TS[o['key']]['t']), 'tool') for o in tr if o['a'] != o['b']])
            B = fit_fn(TOOL); pred = mixpred(mk(groups, base, B))
            c = cv(fit_fn, lambda B: mixpred(mk(groups, base, B)))
            print(f"{base:4s} {'+'.join(groups):22s} full {fmt(score_rows(pred))} | CV {fmt(c)} | sheet {score_sheet(pred):.1%}", flush=True)
