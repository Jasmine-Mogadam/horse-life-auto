"""Final fit of the shipped quadratic-form rule (no intercept; tool w=5, sheet-updated w=2, sheet-outdated w=0.5).
Prints the coefficients (for src/core/color-model.js), the CV and per-row results."""
from cloud_quad import *


def fit_final(train, sw=2., ow=.5, ridge=1e-2):
    rows = [(o['a'], o['b'], np.array(TS[o['key']]['t']), 5.) for o in train if o['a'] != o['b']]
    rows += [(a, b, t, sw) for a, b, t, g in PTS if g == 'updated'] + [(a, b, t, ow) for a, b, t, g in PTS if g == 'outdated']
    F, Y, Wt = [], [], []
    for a, b, t, w in rows:
        s, f = feats(a, b, False); F.append(f); Y.append(t ** Q - s); Wt.append(w)
    F, Y, w = np.array(F), np.array(Y), np.sqrt(np.array(Wt))[:, None]
    return np.linalg.solve((F * w).T @ (F * w) + ridge * np.eye(6), (F * w).T @ (Y * w))


if __name__ == '__main__':
    B = fit_final(TOOL); f = mix_quad(B, False); pred = mixpred(f)
    c = cv(fit_final, lambda B: mixpred(mix_quad(B, False)))
    print('full', fmt(score_rows(pred)), '\nCV  ', fmt(c))
    print(f'sheet updated {score_sheet(pred):.1%} (old protocol {score_sheet(pred, drop_parents=False):.1%}), outdated {score_sheet(pred, SHEET_OLD):.1%}')
    for g in GROUPS: print('  ', g, fmt(score_rows(pred, [o for o in TOOL if o['grp'] == g])))
    print('K as JS (rows dR2 dG2 dB2 dRdG dGdB dRdB, cols R G B):')
    print(json.dumps([[float(f'{v:.6g}') for v in r] for r in B]))
    for o in TOOL:
        r = [names[i] for i in pred(o)]; t = f(o['a'], o['b'])
        hit = len(set(r) & set(o['results'][:5]))
        print(f"{o['key']:22s} {hit}/5 mix={np.round(t).astype(int).tolist()} pred {r} obs {o['results'][:5]}")
