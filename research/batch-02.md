# Color test batch 02

Same as batch 01: in the in-game **Color Predict** tool, write the 5 ranked colors in order, then `|` and the parents
(or note where a parent appears inside the 5).

## Fill in

```
Ruby + Ruby: 
Navy + Navy: 
Marigold + Marigold: 
Lime + Ruby: 
Azure + Pumpkin: 
Sun + Iris: 
Ghost + Nightshade: 
Surf + Canopy: 
Radish + Vampire: 
Cotton + Mint: 
```

## What each variant predicts (the 5 ranked outcomes)

"NEW" is the model now shipped in `src/core/color-model.js`.

### 1. Ruby + Ruby
_identical parents: the order of near-ties pins down the distance metric_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Ruby, Fuschia, Neon, Amanita, Bloom |
| power mean only (alpha 0) | Ruby, Fuschia, Neon, Amanita, Bloom |
| HSV-vector heavy (alpha .8) | Ruby, Fuschia, Neon, Amanita, Bloom |
| NEW mix, plain RGB distance | Ruby, Fuschia, Carnation, Amanita, BrightPink |

### 2. Navy + Navy
_identical, dark saturated blue_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Navy, Midnight, Elderberry, Obscura, Eggplant |
| power mean only (alpha 0) | Navy, Midnight, Elderberry, Obscura, Eggplant |
| HSV-vector heavy (alpha .8) | Navy, Midnight, Elderberry, Obscura, Eggplant |
| NEW mix, plain RGB distance | Navy, Obscura, Eggplant, Midnight, Dusknavy |

### 3. Marigold + Marigold
_identical, bright orange-yellow_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Marigold, Citrus, Goldenrod, Goldfish, Ginger |
| power mean only (alpha 0) | Marigold, Citrus, Goldenrod, Goldfish, Ginger |
| HSV-vector heavy (alpha .8) | Marigold, Citrus, Goldenrod, Goldfish, Ginger |
| NEW mix, plain RGB distance | Marigold, Pumpkin, Goldenrod, Citrus, CoolYellow |

### 4. Lime + Ruby
_opposite hues, both saturated: how much does the saturation collapse?_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Nutmeg, Sepia, Peanut, Saguaro, Bagel |
| power mean only (alpha 0) | Coral, Copper, Toast, Peanut, Leather |
| HSV-vector heavy (alpha .8) | Toffee, Sepia, Cappuccino, Honey, Nutmeg |
| NEW mix, plain RGB distance | Nutmeg, Sepia, Copper, Leather, Peanut |

### 5. Azure + Pumpkin
_opposite hues (blue x orange): grey, brown or teal?_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Keppel, Hemlock, Frog, Ghoul, Pineshade |
| power mean only (alpha 0) | Keppel, Caribbean, Hemlock, Pea, Capri |
| HSV-vector heavy (alpha .8) | Ghoul, Dew, Gladecrest, Storm, Basil |
| NEW mix, plain RGB distance | Keppel, Hemlock, Pineshade, Frog, Ghoul |

### 6. Sun + Iris
_opposite hues (yellow x violet), light x dark_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Witch, Rouge, Steel, Thistle, Schist |
| power mean only (alpha 0) | Witch, Rosa, Rouge, Lavender, Dolphin |
| HSV-vector heavy (alpha .8) | Rouge, Witch, Steel, Heather, Thistle |
| NEW mix, plain RGB distance | Witch, Rouge, Otter, Steel, Seed |

### 7. Ghost + Nightshade
_white x deep violet: how strong is the pull toward the darker parent?_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Nebula, Hyacinth, Thistlewine, Mystic, Neptune |
| power mean only (alpha 0) | Nebula, Lilac, Iris, Aster, Indigo |
| HSV-vector heavy (alpha .8) | Nebula, Hyacinth, Mystic, Periwinkle, Blueberry |
| NEW mix, plain RGB distance | Nebula, Mystic, Hyacinth, Aster, Periwinkle |

### 8. Surf + Canopy
_near-identical parents: do distinct parents show up inside the 5? (legacy says yes)_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Canopy, Surf, Cipheris, Pond, Gunmetal |
| power mean only (alpha 0) | Canopy, Surf, Cipheris, Pond, Gunmetal |
| HSV-vector heavy (alpha .8) | Canopy, Surf, Pond, Cipheris, Gunmetal |
| NEW mix, plain RGB distance | Canopy, Surf, Gunmetal, Pond, Stormrock |

### 9. Radish + Vampire
_Merlot would be rank 1 if it were breedable: is it?_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Vermillion, Royal, Velvet, Mahogony, Currant |
| power mean only (alpha 0) | Vermillion, Royal, Velvet, Mahogony, Currant |
| HSV-vector heavy (alpha .8) | Vermillion, Royal, Velvet, Mahogony, Currant |
| NEW mix, plain RGB distance | Mahogony, Royal, Sienna, Hickory, Vermillion |

### 10. Cotton + Mint
_Silk would be rank 1 if it were breedable: is it?_

| variant | predicted 5 |
|---|---|
| NEW (alpha .5) | Celadon, Lichen, Chayote, Powder, Silica |
| power mean only (alpha 0) | Celadon, Lichen, Chayote, Powder, Silica |
| HSV-vector heavy (alpha .8) | Celadon, Lichen, Powder, Silica, Chayote |
| NEW mix, plain RGB distance | Celadon, Lichen, Chayote, Silica, Powder |
