"""Batch-1 scoreboard (12 tool rows, 60 ranked slots). Run: python3 -I research/scoreboard_b1.py > research/scoreboard-b1.md"""
import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import b1_search as S
import b1_fit as F
from b1_fit import B1, idx, names
def eval_rankings(rank_fn):
    t3 = inord = s5 = s8 = r5 = r8 = 0; taus = []
    for o in B1:
        r = rank_fn(o); obs = [idx[x] for x in o['results']]; pos = {i: k for k, i in enumerate(r)}
        t3 += len(set(obs[:3]) & set(r[:3])); inord += sum(int(x == y) for x, y in zip(obs, r[:5]))
        s5 += len(set(obs) & set(r[:5])); s8 += len(set(obs) & set(r[:8]))
        r5 += set(obs) <= set(r[:5]); r8 += set(obs) <= set(r[:8])
        p = [pos[i] for i in obs]; c = sum(p[i] < p[j] for i in range(5) for j in range(i + 1, 5)); taus.append((2 * c - 10) / 10)
    return t3, inord, s5, s8, r5, r8, float(np.mean(taus))
rows = []
nb_old = [idx[n] for n in ['Silk', 'Merlot', 'Lion', 'Serpent', 'Earthroot']]
for mn, mix in [('RGB mean', S.MIX['rgb']), ('OKLab mean (= OKLCh vector mean)', S.MIX['oklab mean (=OKLCh vec)']), ('Lab mean', S.MIX['lab mean']),
                ('HSV S-weighted hue vector', S.MIX['hsv S-weighted vec']), ('HSV short-arc hue', S.MIX['hsv shortarc']), ('HSL S-weighted vector', S.MIX['hsl S-weighted vec'])]:
    for dn, w in [('rgb', (1, 1, 1)), ('oklab', (1, 1, 1))]:
        D = S.metric(dn, w)
        rows.append((f'{mn} -> nearest {dn}', eval_rankings(lambda o: S.ranked(mix, D, idx[o['p1']], idx[o['p2']]))))
def model_rank(P):
    def f(o):
        A, B, D = F.ranks_for([o], P); return list(np.argsort(D[0]))
    return f
rows.append(('OLD shipped: power mean p=.45, x^.7 dist w=(1,3,1)', eval_rankings(model_rank(F.OLD))))
NEW = json.load(open(os.path.join(HERE, 'b1_fit_best.json')))['best']
rows.append(('**NEW: 0.5 x power mean(p=.35) + 0.5 x HSV vector mean, x^.7 dist w=(1,3,1)**', eval_rankings(model_rank(NEW))))
print('| hypothesis | top-3 set (36) | exact slot (60) | in top 5 (60) | in top 8 (60) | rows: all 5 in top 5 | rows: all 5 in top 8 | Kendall tau |')
print('|---|---|---|---|---|---|---|---|')
for n, (t3, io, s5, s8, r5, r8, tau) in rows: print(f'| {n} | {t3} | {io} | {s5} | {s8} | {r5}/12 | {r8}/12 | {tau:.2f} |')
print()
print('Sheet (coverage-aware top 3, updated rows): OLD', round(F.score_sheet(F.SHEET, F.OLD), 3), 'NEW', round(F.score_sheet(F.SHEET, NEW), 3),
      '| outdated rows: OLD', round(F.score_sheet(F.OUTD, F.OLD), 3), 'NEW', round(F.score_sheet(F.OUTD, NEW), 3))
