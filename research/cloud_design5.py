"""Batch-05 design: pairs where the remaining hypotheses disagree most, ordered as a one-color-at-a-time chain.
Hypotheses: H1 quad (shipped), H2 regression 'mean absd+dd' (a richer cross-channel fit), H3 refit blend
(power mean + HSV point), H4 power mean p=0.48. Information score of a pair = sum over hypothesis pairs of the
top-3 symmetric difference, plus a bonus when the quad model's own top-3 margin is small."""
from collections import Counter
from cloud_final import *
from cloud_baseline import mix_blend
import cloud_regress2 as R2

B_q = fit_final(TOOL)
sheet_train = [p for p in PTS if p[3] == 'updated'] + [(o['a'], o['b'], np.array(TS[o['key']]['t']), 'tool') for o in TOOL if o['a'] != o['b']]
B_r = R2.fitB(['absd', 'dd'], 'mean', sheet_train)
HYP = {
    'quad': mix_quad(B_q, False),
    'reg': R2.mk(['absd', 'dd'], 'mean', B_r),
    'blend': lambda a, b: mix_blend(a, b, .4722, .162, -.2533),
    'pm': lambda a, b: ((X[a] ** .4848 + X[b] ** .4848) / 2) ** (1 / .4848),
}
done = {(min(o['a'], o['b']), max(o['a'], o['b'])) for o in TOOL}
cnt = Counter()
for o in SHEET: cnt[o['a']] += 1; cnt[o['b']] += 1
pool = sorted({o['a'] for o in TOOL} | {o['b'] for o in TOOL} | {i for i, _ in cnt.most_common(30)})


def info(a, b):
    tops = {h: list(M0.rank(f(a, b), 5)) for h, f in HYP.items()}
    hs = list(tops); s = 0
    for i in range(len(hs)):
        for j in range(i + 1, len(hs)):
            s += len(set(tops[hs[i]][:3]) ^ set(tops[hs[j]][:3]))
    d = np.sort(M0.d(HYP['quad'](a, b)))
    s += 2 * (d[3] - d[2] < .05 * d[2] + 1)  # quad unsure about rank 3 vs 4
    return s, tops


cache = {}
def I(a, b):
    k = (min(a, b), max(a, b))
    if k not in cache: cache[k] = info(*k)
    return cache[k]


if __name__ == '__main__':
    allp = [(a, b) for a in pool for b in pool if a < b and (a, b) not in done]
    best = sorted(allp, key=lambda p: -I(*p)[0])
    print('pool', len(pool), 'top single pairs:', [(names[a], names[b], I(a, b)[0]) for a, b in best[:15]])
    used = set(done); chain = []
    L, Rr = best[0]; chain.append((L, Rr, None)); used.add((min(L, Rr), max(L, Rr)))
    while len(chain) < 12:
        cands = []
        for c in pool:
            for side in ('L', 'R'):
                a, b = (c, Rr) if side == 'L' else (L, c)
                k = (min(a, b), max(a, b))
                if a == b or k in used: continue
                cands.append((I(a, b)[0], side, a, b))
        cands.sort(reverse=True)
        glob = [p for p in best if p not in used][0]
        if cands and cands[0][0] >= .6 * I(*glob)[0]:
            s, side, L, Rr = cands[0]; chain.append((L, Rr, side))
        else:
            L, Rr = glob; chain.append((L, Rr, 'reset'))
        used.add((min(L, Rr), max(L, Rr)))
    for L, Rr, side in chain:
        s, tops = I(L, Rr)
        ln = f"{names[L]}*" if side == 'L' else names[L]
        rn = f"{names[Rr]}*" if side == 'R' else names[Rr]
        tag = ' (reset both)' if side == 'reset' else ''
        print(f"{ln} + {rn}{tag}   info={s}  " + ' | '.join(f"{h}: {', '.join(names[i] for i in t[:3])}" for h, t in tops.items()))
