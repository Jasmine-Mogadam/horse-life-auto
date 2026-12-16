"""Batch-03 design: opposite-hue pairs (the open question for the mixing rule), light/dark extremes, a Serpent probe."""
import os, sys, json, itertools, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import b1_fit as F
from b1_fit import idx, names
NEW = json.load(open(os.path.join(HERE, 'b1_fit_best.json')))['best']
VAR = {'NEW (shipped)': NEW, 'power mean only': {**NEW, 'alpha': 0.0, 'sat': 0.0}, 'HSV-vector heavy (alpha .8)': {**NEW, 'alpha': 0.8},
       'plain RGB mean': {**NEW, 'mix': 'pow', 'p': 1.0, 'sat': 0.0}}
def tool5(P, a, b):
    D = F.dist(F.mix(np.array([idx[a]]), np.array([idx[b]]), P), P)[0]
    return [names[i] for i in np.argsort(D)[:5]]
PAIRS = [
    ('Cyan', 'Scarlet', 'opposite hues, both saturated (compare Cyan + Ruby -> Thistle family)'),
    ('Sky', 'Pumpkin', 'opposite hues, light blue x orange'),
    ('Mint', 'Ruby', 'opposite hues, pale green x red'),
    ('Zest', 'Amethyst', 'opposite hues, both light'),
    ('Butter', 'Iris', 'opposite hues (compare Sun + Iris)'),
    ('Ghost', 'Ruby', 'white x saturated: does saturation rise above the mean (as Ghost + Nightshade did)?'),
    ('Onyx', 'Lime', 'black x saturated green: how dark?'),
    ('Ash', 'Ruby', 'neutral grey x color: hue taken from the colored parent?'),
    ('Ghost', 'Navy', 'white x dark blue (compare Ghost + Nightshade)'),
    ('SERPENT', None, 'Serpent probe: the only colour never seen as a result'),
]
if __name__ == '__main__':
    # Serpent probe: commonly owned pair where Serpent ranks first under NEW
    cand = ['Viridian', 'Canopy', 'Kelp', 'Jungle', 'Rainforest', 'Evergreen', 'Emerald', 'Fern', 'Phthalo', 'Spruce', 'Surf', 'Nautical',
            'Peacock', 'Caribbean', 'Capri', 'Hemlock', 'Pond', 'Dusknavy', 'Abyss', 'Onyx', 'Navy', 'Eldritch', 'Crocodile', 'Seaweed', 'Forest', 'Ink']
    best = sorted((tool5(NEW, a, b).index('Serpent'), a, b) for a, b in itertools.combinations(cand, 2) if 'Serpent' in tool5(NEW, a, b) and 'Serpent' not in (a, b))[:1]
    s_a, s_b = best[0][1], best[0][2]
    pairs = [(s_a, s_b, f'Serpent probe: Serpent is rank {best[0][0] + 1} under the model; is it breedable?') if a == 'SERPENT' else (a, b, w) for a, b, w in PAIRS]
    L = ['# Color test batch 03', '', 'Same format as before: the 5 ranked colors in order, then `|` and any parent slots.', '', '## Fill in', '', '```']
    for a, b, _ in pairs: L.append(f'{a} + {b}: ')
    L += ['```', '', '## What each variant predicts (the 5 ranked outcomes)', '']
    for i, (a, b, why) in enumerate(pairs, 1):
        L += [f'### {i}. {a} + {b}', f'_{why}_', '', '| variant | predicted 5 |', '|---|---|']
        for n, P in VAR.items(): L.append(f'| {n} | {", ".join(tool5(P, a, b))} |')
        L.append('')
        print(a, b, tool5(NEW, a, b), '| pow-only', tool5(VAR['power mean only'], a, b))
    open(os.path.join(HERE, 'batch-03.md'), 'w').write('\n'.join(L))
