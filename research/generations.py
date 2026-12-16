"""Test the 'old colors use an old formula / grandfathered combos' hypothesis with research/color-generations.json."""
import os, sys, json, collections, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import b1_fit as F
from b1_fit import X, idx, names, N, B1, SHEET, covered, pmean, score_sheet
from b1_search import MIX, metric, OK, LAB, oklab_to_rgb, lab_to_rgb
GEN = json.load(open(os.path.join(HERE, 'color-generations.json')))['generations']
g = lambda n: int(GEN[n][1])
NEW = json.load(open(os.path.join(HERE, 'b1_fit_best.json')))['best']

def rank_new(a, b, P=NEW, allowed=None):
    D = F.dist(F.mix(np.array([a]), np.array([b]), P), P)[0]
    if allowed is not None: D[~allowed] = np.inf
    return list(np.argsort(D))

def tool_stats(rows, rk):
    s5 = s3 = 0
    for o in rows:
        r = rk(idx[o['p1']], idx[o['p2']]); obs = [idx[x] for x in o['results']]
        s5 += len(set(obs) & set(r[:5])); s3 += len(set(obs[:3]) & set(r[:3]))
    return f'{s5}/{5*len(rows)} in 5 ({s5/max(1,5*len(rows)):.0%}), {s3}/{3*len(rows)} top-3 ({s3/max(1,3*len(rows)):.0%})'

def split(o):
    pg = {g(o['p1']), g(o['p2'])}; cg = [g(x) for x in o['results']]
    if pg == {1} and all(c == 1 for c in cg): return 'A all g1 (parents + children)'
    if pg == {1}: return 'B g1 parents, some newer child'
    if 1 in pg: return 'C one g1 parent + one newer'
    return 'D both parents newer (g2+)'

print('## Tool rows (32) by generation split, shipped model')
groups = collections.defaultdict(list)
for o in B1: groups[split(o)].append(o)
for k in sorted(groups): print(f'- {k}: n={len(groups[k])}: {tool_stats(groups[k], rank_new)}')

print('\n## Sheet updated rows by generation (coverage-aware top 3)')
def sheet_split(o):
    pg = max(g(o['p1']), g(o['p2'])); return f"parents max g{pg}, child g{g(o['results'][0])}"
sg = collections.defaultdict(list)
for o in SHEET: sg[sheet_split(o)].append(o)
for k in sorted(sg):
    if len(sg[k]) >= 20: print(f'- {k}: n={len(sg[k])}: {score_sheet(sg[k], NEW):.0%}')

print('\n## Mauve attractor colors:', {n: GEN[n] for n in ['Thistle', 'Heather', 'Violet', 'Witch', 'Rouge', 'Lavender']})

print('\n## Candidate restriction: g1 x g1 parents may only produce g1 colors')
g1 = np.array([g(n) == 1 for n in names])
def rk_restrict(a, b):
    allowed = None
    if g(names[a]) == 1 and g(names[b]) == 1: allowed = g1.copy(); allowed[[a, b]] = True
    return rank_new(a, b, allowed=allowed)
print('- tool rows: shipped', tool_stats(B1, rank_new), '| restricted', tool_stats(B1, rk_restrict))
viol = [(o['p1'], o['p2'], [x for x in o['results'] if g(x) > 1]) for o in B1 if g(o['p1']) == 1 and g(o['p2']) == 1 and any(g(x) > 1 for x in o['results'])]
print('- g1 x g1 tool rows that produced newer colors:', viol)

print('\n## Closed forms fitted on "new" rows only (any g3/g4 parent or child) vs "old" rows')
newrows = [o for o in B1 if max(g(o['p1']), g(o['p2']), *[g(x) for x in o['results']]) >= 3]
oldrows = [o for o in B1 if o not in newrows]
print(f'- new rows {len(newrows)}, old rows {len(oldrows)}')
forms = {'plain RGB mean': (MIX['rgb'], ('rgb', (1, 1, 1))), 'OKLab mean, OKLab dist': (MIX['oklab mean (=OKLCh vec)'], ('oklab', (1, 1, 1))),
         'HSV S-weighted vec, RGB dist': (MIX['hsv S-weighted vec'], ('rgb', (1, 1, 1))), 'power mean .45, x^.7 (1,3,1)': (MIX['pow.45'], ('pow.7', (1, 3, 1)))}
for n, (mx, (dn, w)) in forms.items():
    D = metric(dn, w); rk = lambda a, b: list(np.argsort(D(np.clip(mx(a, b), .5, 255))))
    print(f'- {n:32s} new: {tool_stats(newrows, rk)} | old: {tool_stats(oldrows, rk)}')
print(f"- {'shipped':32s} new: {tool_stats(newrows, rank_new)} | old: {tool_stats(oldrows, rank_new)}")

print('\n## Grandfathered combos? tool rows with <=3/5 overlap vs any sheet/legacy row for the same pair')
OBS = F.OBS
for o in B1:
    r = rank_new(idx[o['p1']], idx[o['p2']]); ov = len(set(idx[x] for x in o['results']) & set(r[:5]))
    if ov > 3: continue
    key = {o['p1'], o['p2']}
    hist = [(x.get('origin'), x['results']) for x in OBS if {x['p1'], x['p2']} == key and not str(x.get('origin', '')).startswith('batch-')]
    print(f"- {o['p1']}+{o['p2']} overlap {ov}/5; sheet/legacy for this pair: {hist if hist else 'none'}")
