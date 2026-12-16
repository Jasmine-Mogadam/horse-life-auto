# Color test batch 04

Same format as before: the 5 ranked colors in order, then `|` and any parent slots.

## Fill in

```
Ghost + Lime: 
Ghost + Iris: 
Ghost + Pumpkin: 
Onyx + Ruby: 
Onyx + Cyan: 
Lime + Iris: 
Cyan + Pumpkin: 
Sun + Navy: 
Butter + Ruby: 
Lime + Lime: 
```

## What each variant predicts (the 5 ranked outcomes)

### 1. Ghost + Lime
_white x saturated green: does the hue stay and V stay high (Ghost + Ruby kept R = 255)?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | GreenApple, SpringYellowishGreen, Edamame, Zest, Cabbage |
| power mean only | GreenApple, Zest, SpringYellowishGreen, Edamame, Saffron |
| HSV-vector heavy (alpha .8) | GreenApple, Cabbage, SpringYellowishGreen, Chive, Edamame |
| plain RGB mean | Mint, Laurel, Chive, Chayote, Harvest |

### 2. Ghost + Iris
_white x saturated violet (compare Ghost + Nightshade / Ghost + Navy)_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Celestial, Violet, Aetherion, Wisteria, Moonlight |
| power mean only | Aetherion, Celestial, Amethyst, Violet, Wisteria |
| HSV-vector heavy (alpha .8) | Moonlight, Wisteria, Violet, Celestial, Nimbus |
| plain RGB mean | Moonlight, Fairy, Tuft, Wisteria, Cornflower |

### 3. Ghost + Pumpkin
_white x orange_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Camel, Melon, Sand, Mimosa, Daffodil |
| power mean only | Camel, Melon, Sand, Daffodil, Mimosa |
| HSV-vector heavy (alpha .8) | Melon, Camel, Dough, Blossom, Vanilla |
| plain RGB mean | Melon, Vanilla, Wheat, Blossom, Dough |

### 4. Onyx + Ruby
_black x saturated red: how dark, and does the saturation survive?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Brick, Sorrel, Plum, Jam, Auburn |
| power mean only | Sorrel, Brick, Auburn, Plum, Garnet |
| HSV-vector heavy (alpha .8) | Plum, Charred, Saddle, Clove, Gingerbread |
| plain RGB mean | Scarlet, Jam, Brick, Sorrel, Plum |

### 5. Onyx + Cyan
_black x the brightest color_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Surf, Peacock, Viridian, Nautical, Canopy |
| power mean only | Peacock, Surf, Viridian, Nautical, Canopy |
| HSV-vector heavy (alpha .8) | Surf, Canopy, Viridian, Peacock, Dusk |
| plain RGB mean | Seafoam, DarkAzure, Caribbean, Ocean, Capri |

### 6. Lime + Iris
_opposite hues, saturated: mauve attractor again?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Sage, Grove, Pothos, Grass, Myrtle |
| power mean only | Myrtle, OliveGreen, Pothos, Earthroot, Jade |
| HSV-vector heavy (alpha .8) | GreenTea, Cypress, Coquina, Breccia, Lagoon |
| plain RGB mean | Stone, Algae, Gravel, Bird, Drift |

### 7. Cyan + Pumpkin
_opposite hues, both bright (Azure + Pumpkin gave greens)_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Gladecrest, GreenTea, Lagoon, Edamame, Field |
| power mean only | Gladecrest, Frog, Succulent, Edamame, Field |
| HSV-vector heavy (alpha .8) | Mint, Chayote, Splash, Celadon, Lichen |
| plain RGB mean | GreenTea, Gladecrest, Lagoon, Cypress, Field |

### 8. Sun + Navy
_opposite hues, light x dark_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Pewter, Algae, Ash, Whale, Bird |
| power mean only | Earthroot, Myrtle, Wenge, Whale, Pewter |
| HSV-vector heavy (alpha .8) | Seed, Steel, Ghoul, Otter, Dolphin |
| plain RGB mean | Toffee, Fawnwood, Wilted, Cappuccino, Grass |

### 9. Butter + Ruby
_light yellow x red: orange, pink or brown?_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Lipstick, Punch, Flamingo, BrightPink, Mulberry |
| power mean only | Lipstick, Punch, Flamingo, BrightPink, Mulberry |
| HSV-vector heavy (alpha .8) | Lipstick, Punch, BrightPink, Flamingo, Salmon |
| plain RGB mean | Bubblegum, Hibiscus, Sundrop, LightPurple, Watermelon |

### 10. Lime + Lime
_identical parents: another metric check_

| variant | predicted 5 |
|---|---|
| NEW (shipped) | Lime, Verdant, Radiation, Zucchini, Succulent |
| power mean only | Lime, Verdant, Radiation, Zucchini, Succulent |
| HSV-vector heavy (alpha .8) | Lime, Verdant, Radiation, Zucchini, Succulent |
| plain RGB mean | Lime, Verdant, Radiation, Zucchini, Succulent |
