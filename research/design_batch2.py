"""Batch-02 design: predictions of the surviving variants for candidate pairs."""
import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import b1_fit as F
from b1_fit import idx, names
NEW = json.load(open(os.path.join(HERE, 'b1_fit_best.json')))['best']
VAR = {'NEW (alpha .5)': NEW, 'power mean only (alpha 0)': {**NEW, 'alpha': 0.0}, 'HSV-vector heavy (alpha .8)': {**NEW, 'alpha': 0.8},
       'NEW mix, plain RGB distance': {**NEW, 'q': 1.0, 'w': (1, 1, 1)}}
def tool5(P, a, b):
    A2 = np.array([idx[a]]); B2 = np.array([idx[b]]); D = F.dist(F.mix(A2, B2, P), P)[0]
    for e in P.get('nonBreedable', []):
        if e not in (a, b): D[idx[e]] = np.inf
    return [names[i] for i in np.argsort(D)[:5]]
def disagreement(a, b):
    preds = [tool5(P, a, b) for P in VAR.values()]
    return len({tuple(p[:3]) for p in preds}) + len({frozenset(p) for p in preds})
PAIRS = [
    ('Ruby', 'Ruby', 'identical parents: the order of near-ties pins down the distance metric'),
    ('Navy', 'Navy', 'identical, dark saturated blue'),
    ('Marigold', 'Marigold', 'identical, bright orange-yellow'),
    ('Lime', 'Ruby', 'opposite hues, both saturated: how much does the saturation collapse?'),
    ('Azure', 'Pumpkin', 'opposite hues (blue x orange): grey, brown or teal?'),
    ('Sun', 'Iris', 'opposite hues (yellow x violet), light x dark'),
    ('Ghost', 'Nightshade', 'white x deep violet: how strong is the pull toward the darker parent?'),
    ('Surf', 'Canopy', 'near-identical parents: do distinct parents show up inside the 5? (legacy says yes)'),
    ('Radish', 'Vampire', 'Merlot would be rank 1 if it were breedable: is it?'),
    ('Cotton', 'Mint', 'Silk would be rank 1 if it were breedable: is it?'),
]
if __name__ == '__main__':
    L = ['# Color test batch 02', '',
         'Same as batch 01: in the in-game **Color Predict** tool, write the 5 ranked colors in order, then `|` and the parents',
         '(or note where a parent appears inside the 5).', '', '## Fill in', '', '```']
    for a, b, _ in PAIRS: L.append(f'{a} + {b}: ')
    L += ['```', '', '## What each variant predicts (the 5 ranked outcomes)', '',
          '"NEW" is the model now shipped in `src/core/color-model.js`.', '']
    for i, (a, b, why) in enumerate(PAIRS, 1):
        L += [f'### {i}. {a} + {b}', f'_{why}_', '', '| variant | predicted 5 |', '|---|---|']
        for n, P in VAR.items(): L.append(f'| {n} | {", ".join(tool5(P, a, b))} |')
        L.append('')
    open(os.path.join(HERE, 'batch-02.md'), 'w').write('\n'.join(L))
    for a, b, _ in PAIRS: print(a, b, disagreement(a, b), tool5(NEW, a, b))
