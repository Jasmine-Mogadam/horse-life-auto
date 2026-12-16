"""Build research/observations.json from:
  - src/data/color-combos.json (legacy, results = [tool-ordered non-parents..., parents])
  - wiki Color Predict screenshots (transcribed by hand, research/raw/wiki/img/ex{1,2,3}.png)
  - community sheet tabs research/raw/sheet/*.csv (child color X listed under parents A + B)
Raw files are parsed as data only. Run: python3 -I research/build_observations.py
"""
import csv, json, os, re, difflib, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pal = json.load(open(os.path.join(ROOT, 'research/raw/wiki/palette.json')))
names = pal['order']
key = lambda s: re.sub(r'[^a-z]', '', s.lower())
bykey = {key(n): n for n in names}
ALIASES = {'mahogany': 'Mahogony', 'tangarine': 'Tangerine', 'rasberry': 'Raspberry', 'oilspill': 'OilSpill',
           'evergeen': 'Evergreen', 'verant': 'Verdant', 'fuchsia': 'Fuschia', 'terracotta': 'TerraCotta'}
unresolved = {}
def resolve(s):
    k = key(s)
    if not k: return None
    if k in ALIASES: return ALIASES[k]
    if k in bykey: return bykey[k]
    m = difflib.get_close_matches(k, list(bykey), n=1, cutoff=0.85)
    if m: return bykey[m[0]]
    unresolved[s.strip()] = unresolved.get(s.strip(), 0) + 1
    return None

obs = []
# 1. legacy
for c in json.load(open(os.path.join(ROOT, 'src/data/color-combos.json'))):
    obs.append({'p1': c['parent1'], 'p2': c['parent2'], 'results': c['results'], 'source': 'legacy', 'at': 0,
                'origin': 'src/data/color-combos.json', 'ordered': True})
# 2. wiki screenshots (uploaded 2025-04-16); full tool output, tool order as displayed (parents shown separately
#    when distinct, first when identical). Green box = top 3 ("possible"), red = rest ("impossible").
AT = 1744761600000
for p1, p2, res in [('Nebula', 'ButterflyPea', ['Violet', 'Aetherion', 'Celestial', 'Amethyst', 'Thistle', 'Nebula', 'ButterflyPea']),
                    ('Burn', 'Burn', ['Burn', 'Amber', 'Tomato', 'Rosewood', 'Russet']),
                    ('Bubblegum', 'Buttermilk', ['Pearl', 'Pink', 'Tulip', 'Blossom', 'Antique', 'Bubblegum', 'Buttermilk'])]:
    obs.append({'p1': p1, 'p2': p2, 'results': res, 'source': 'tool', 'at': AT, 'origin': 'wiki Breeding page screenshot',
                'ordered': True, 'complete': True})
# 3. sheet: left block = "Updated" combos (name col 3, parentA col 4, parentB(s) col 5),
#    right block = "Outdated" (name col 8, parentA col 9, parentB(s) col 10). Name carries down.
sheetdir = os.path.join(ROOT, 'research/raw/sheet')
tabs = ['Pink', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'White', 'Black']
seen = set(); nrows = 0
for tab in tabs:
    rows = list(csv.reader(open(os.path.join(sheetdir, tab + '.csv'), encoding='utf-8')))
    for (nc, ac, bc, status) in [(3, 4, 5, 'updated'), (8, 9, 10, 'outdated')]:
        cur = None
        for r in rows[2:]:
            r = r + [''] * (12 - len(r))
            if r[nc].strip():
                cur = resolve(r[nc])
            a = r[ac].strip(); b = r[bc].strip()
            if not cur or not a or not b: continue
            A = resolve(a)
            if not A: continue
            for bb in re.split(r'[/\n,]+', b):
                B = resolve(bb)
                if not B: continue
                k = (min(A, B), max(A, B), cur, status)
                if k in seen: continue
                seen.add(k); nrows += 1
                obs.append({'p1': A, 'p2': B, 'results': [cur], 'source': 'foal', 'at': 0,
                            'origin': f'community sheet/{tab}/{status}', 'ordered': False, 'membership': 'top3',
                            'outdated': status == 'outdated'})
json.dump(obs, open(os.path.join(ROOT, 'research/observations.json'), 'w'), indent=1)
print('observations', len(obs), 'sheet rows', nrows)
print('unresolved names', sorted(unresolved.items(), key=lambda x: -x[1])[:60])
