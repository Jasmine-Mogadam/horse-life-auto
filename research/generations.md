## Tool rows (32) by generation split, shipped model
- A all g1 (parents + children): n=1: 4/5 in 5 (80%), 3/3 top-3 (100%)
- B g1 parents, some newer child: n=9: 35/45 in 5 (78%), 20/27 top-3 (74%)
- C one g1 parent + one newer: n=14: 49/70 in 5 (70%), 29/42 top-3 (69%)
- D both parents newer (g2+): n=8: 24/40 in 5 (60%), 12/24 top-3 (50%)

## Sheet updated rows by generation (coverage-aware top 3)
- parents max g1, child g1: n=945: 87%
- parents max g1, child g3: n=99: 68%
- parents max g3, child g1: n=183: 72%
- parents max g3, child g3: n=271: 79%
- parents max g3, child g4: n=45: 82%

## Mauve attractor colors: {'Thistle': 'g3_2025-09-29', 'Heather': 'g1_2025-06-14', 'Violet': 'g3_2025-09-29', 'Witch': 'g3_2025-09-29', 'Rouge': 'g3_2025-09-29', 'Lavender': 'g1_2025-06-14'}

## Candidate restriction: g1 x g1 parents may only produce g1 colors
- tool rows: shipped 112/160 in 5 (70%), 64/96 top-3 (67%) | restricted 101/160 in 5 (63%), 58/96 top-3 (60%)
- g1 x g1 tool rows that produced newer colors: [('Ghost', 'Onyx', ['Drift']), ('Cyan', 'Cyan', ['Tide', 'Sprout', 'Spritz']), ('Marigold', 'Navy', ['Earthroot']), ('Marigold', 'Marigold', ['Lion']), ('Azure', 'Pumpkin', ['Gladecrest', 'Ghoul', 'Dew', 'Basil']), ('Cotton', 'Mint', ['Celadon', 'Silk', 'Femur']), ('Sky', 'Pumpkin', ['Chive']), ('Ghost', 'Navy', ['Mystic']), ('Evergreen', 'Navy', ['Serpent'])]

## Closed forms fitted on "new" rows only (any g3/g4 parent or child) vs "old" rows
- new rows 31, old rows 1
- plain RGB mean                   new: 62/155 in 5 (40%), 32/93 top-3 (34%) | old: 3/5 in 5 (60%), 1/3 top-3 (33%)
- OKLab mean, OKLab dist           new: 38/155 in 5 (25%), 17/93 top-3 (18%) | old: 4/5 in 5 (80%), 2/3 top-3 (67%)
- HSV S-weighted vec, RGB dist     new: 41/155 in 5 (26%), 22/93 top-3 (24%) | old: 3/5 in 5 (60%), 1/3 top-3 (33%)
- power mean .45, x^.7 (1,3,1)     new: 98/155 in 5 (63%), 51/93 top-3 (55%) | old: 4/5 in 5 (80%), 3/3 top-3 (100%)
- shipped                          new: 108/155 in 5 (70%), 61/93 top-3 (66%) | old: 4/5 in 5 (80%), 3/3 top-3 (100%)

## Grandfathered combos? tool rows with <=3/5 overlap vs any sheet/legacy row for the same pair
- Cyan+Ruby overlap 3/5; sheet/legacy for this pair: none
- Nightshade+Serenity overlap 1/5; sheet/legacy for this pair: none
- Scarlet+Pumpkin overlap 3/5; sheet/legacy for this pair: none
- Zest+Nightshade overlap 2/5; sheet/legacy for this pair: none
- Marigold+Navy overlap 3/5; sheet/legacy for this pair: none
- Lime+Amethyst overlap 1/5; sheet/legacy for this pair: none
- Lime+Ruby overlap 3/5; sheet/legacy for this pair: none
- Azure+Pumpkin overlap 3/5; sheet/legacy for this pair: none
- Sun+Iris overlap 2/5; sheet/legacy for this pair: none
- Ghost+Nightshade overlap 3/5; sheet/legacy for this pair: none
- Cotton+Mint overlap 3/5; sheet/legacy for this pair: none
- Cyan+Scarlet overlap 2/5; sheet/legacy for this pair: none
- Zest+Amethyst overlap 2/5; sheet/legacy for this pair: none
- Butter+Iris overlap 3/5; sheet/legacy for this pair: none
- Ash+Ruby overlap 3/5; sheet/legacy for this pair: none
