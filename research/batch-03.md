# Color test batch 03

Same format as before: the 5 ranked colors in order, then `|` and any parent slots.

## Fill in

```
Cyan + Scarlet: 
Sky + Pumpkin: 
Mint + Ruby: 
Zest + Amethyst: 
Butter + Iris: 
Ghost + Ruby: 
Onyx + Lime: 
Ash + Ruby: 
Ghost + Navy: 
Evergreen + Navy: 
```

## What each variant predicts (the 5 ranked outcomes)

### 1. Cyan + Scarlet
_opposite hues, both saturated (compare Cyan + Ruby -> Thistle family)_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Gravel, Stone, Smoke, Bird, Periwinkle |
| power mean only | Dusk, Drift, Smoke, Bird, Gravel |
| HSV-vector heavy (alpha .8) | Stone, Gravel, Smoke, Periwinkle, Bird |
| plain RGB mean | Pigeon, Pineshade, Rain, Waterfall, Keppel |

### 2. Sky + Pumpkin
_opposite hues, light blue x orange_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Sand, Savannah, Teak, Chive, Dough |
| power mean only | Sand, Oat, Cabbage, Teak, Savannah |
| HSV-vector heavy (alpha .8) | Savannah, Dough, Teak, Chive, Haze |
| plain RGB mean | Dough, Savannah, Chive, Coquina, Teak |

### 3. Mint + Ruby
_opposite hues, pale green x red_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Rouge, Hibiscus, Witch, Lipstick, Macaron |
| power mean only | Mulberry, Lipstick, Rosa, Witch, Flamingo |
| HSV-vector heavy (alpha .8) | Hibiscus, Macaron, Rouge, Hazelwood, Watermelon |
| plain RGB mean | Macaron, Hibiscus, Rouge, Hazelwood, Tan |

### 4. Zest + Amethyst
_opposite hues, both light_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Gobi, Haze, GreenTea, Cypress, Savannah |
| power mean only | Basil, Gobi, Field, GreenTea, Haze |
| HSV-vector heavy (alpha .8) | Cypress, Breccia, Haze, Gobi, Savannah |
| plain RGB mean | Cypress, GreenTea, Coquina, Breccia, Savannah |

### 5. Butter + Iris
_opposite hues (compare Sun + Iris)_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Violet, Thistle, Heather, Rouge, Nimbus |
| power mean only | Thistle, Violet, Lavender, Witch, Heather |
| HSV-vector heavy (alpha .8) | Nimbus, Violet, Thistle, Heather, Rouge |
| plain RGB mean | Nimbus, Violet, Rouge, Thistle, Heather |

### 6. Ghost + Ruby
_white x saturated: does saturation rise above the mean (as Ghost + Nightshade did)?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Watermelon, Orchid, Hibiscus, Bubblegum, LightPurple |
| power mean only | Flamingo, Watermelon, Hibiscus, Bubblegum, Lipstick |
| HSV-vector heavy (alpha .8) | Orchid, Watermelon, Worm, Candy, LightPurple |
| plain RGB mean | Orchid, Worm, Candy, Watermelon, Petal |

### 7. Onyx + Lime
_black x saturated green: how dark?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Spruce, Jade, Alligator, Swamp, Forest |
| power mean only | Ivy, Jade, Forest, Emerald, Spruce |
| HSV-vector heavy (alpha .8) | Spruce, Swamp, Alligator, Jade, Forest |
| plain RGB mean | Jade, Seaweed, Ivy, Spruce, OliveGreen |

### 8. Ash + Ruby
_neutral grey x color: hue taken from the colored parent?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Thistlewine, Azalea, Berry, Fig, Mulberry |
| power mean only | Berry, Ferra, Heatherwood, Redwood, Fig |
| HSV-vector heavy (alpha .8) | Rosa, Thistlewine, Mulberry, Azalea, Grapefruit |
| plain RGB mean | Berry, Azalea, Fig, Thistlewine, Ferra |

### 9. Ghost + Navy
_white x dark blue (compare Ghost + Nightshade)_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Puddle, Mystic, Periwinkle, Stone, Gravel |
| power mean only | Puddle, Stone, Periwinkle, Mystic, Gravel |
| HSV-vector heavy (alpha .8) | Puddle, Periwinkle, Mystic, Stone, Gravel |
| plain RGB mean | Whisp, Storm, Denim, Nimbus, Droplet |

### 10. Evergreen + Navy
_Serpent probe: Serpent is rank 1 under the model; is it breedable?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Serpent, OilSpill, Coal, Jungle, Obsidian |
| power mean only | Serpent, Coal, Jungle, OilSpill, Obsidian |
| HSV-vector heavy (alpha .8) | OilSpill, Coal, Serpent, Soot, Taupe |
| plain RGB mean | OilSpill, Lead, Elderberry, Serpent, Midnight |
