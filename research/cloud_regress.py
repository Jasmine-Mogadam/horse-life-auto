"""How much of t* is a smooth symmetric function of the parents? Linear regression in u = x^0.7 space on symmetric
features (sum, |diff|, diff products), trained on tool + sheet-updated t*, tested on sheet-outdated t*."""
from cloud_explore import *

Q = .7
WS = np.sqrt([1, 3, 1])


def feats(a, b, kind):
    x, y = X[a] ** Q, X[b] ** Q
    s, d = (x + y) / 2, x - y
    f = [s, [1]]
    if kind >= 1: f.append(np.abs(d))
    if kind >= 2: f.append([d[0] * d[1], d[1] * d[2], d[0] * d[2], *(d ** 2)])
    if kind >= 3: f.append(np.minimum(x, y)); f.append([s[0] * s[1], s[1] * s[2], s[0] * s[2], *(s ** 2)])
    return np.concatenate([np.ravel(v) for v in f])


def fit(kind, train):
    F = np.array([feats(a, b, kind) for a, b, t, g in train]); Y = np.array([t ** Q for a, b, t, g in train])
    Wt = np.array([5 if g == 'tool' else 1 for a, b, t, g in train])[:, None]
    B, *_ = np.linalg.lstsq(F * np.sqrt(Wt), Y * np.sqrt(Wt), rcond=None)
    return B


def mk(kind, B):
    return lambda a, b: np.clip(feats(a, b, kind) @ B, .5 ** Q, 255 ** Q) ** (1 / Q)


if __name__ == '__main__':
    train = [p for p in PTS if p[3] in ('tool', 'updated')]
    for kind in (0, 1, 2, 3):
        B = fit(kind, train)
        report(f'linreg kind={kind} (in-sample tool)', mk(kind, B))
        # leave-one-batch-out on the tool rows: retrain without that batch's tool points
        cvr = cv(lambda tr: fit(kind, [p for p in train if p[3] != 'tool'] +
                                [(o['a'], o['b'], np.array(TS[o['key']]['t']), 'tool') for o in tr if o['a'] != o['b']]),
                 lambda B: mixpred(mk(kind, B)))
        print('    LOBO CV', fmt(cvr))
