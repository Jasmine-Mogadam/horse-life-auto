# Color test batch 01

Run each pair in the in-game **Color Predict** tool (Journal). For each one, write **every** color it shows,
in the order shown (left to right, top to bottom), including the parent colors where they appear.
If you can, mark the colors in the first 3 slots with `*`. A screenshot is just as good.

## Fill in

```
Ghost + Onyx: 
Worm + Evergreen: 
Cyan + Ruby: 
Nightshade + Serenity: 
Wisteria + Onyx: 
Burn + Burn: 
Cyan + Cyan: 
Ruby + Bubblegum: 
Scarlet + Pumpkin: 
Zest + Nightshade: 
Marigold + Navy: 
Lime + Amethyst: 
```

## Why these pairs, and what each hypothesis predicts

Columns = top 3 (ranks 4-5 in brackets). H12 is the model currently shipped in `src/core/color-model.js`.

### 1. Ghost + Onyx
_white x near-black: where does the mix land (RGB mean = mid grey, power space = darker grey)?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Otter, Steel, Seed | (Storm, Ghoul) |
| OKLab mean (H4) | Steel, Dolphin, Seed | (Pineshade, Porpoise) |
| sqrt space (H11) | Ash, Pewter, Bird | (Smoke, Whale) |
| current (H12) | Ash, Whale, Pewter | (Bird, Smoke) |

### 2. Worm + Evergreen
_complementary pink x dark green: browns (RGB mean) or greens (power space)?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Dust, Cocoa, Truffle | (Cub, Ferra) |
| OKLab mean (H4) | Cocoa, Dust, Toad | (Truffle, Wenge) |
| sqrt space (H11) | OliveGreen, Alligator, Swamp | (Namibia, Spruce) |
| current (H12) | Alligator, Swamp, Spruce | (OliveGreen, Jade) |

### 3. Cyan + Ruby
_complementary saturated: grey-blue vs mauve vs dull blue_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Droplet, Denim, Whisp | (Storm, Skylight) |
| OKLab mean (H4) | Vintage, Latte, Eclipse | (Tuft, Fairy) |
| sqrt space (H11) | Rain, Puddle, Mystic | (Pigeon, Periwinkle) |
| current (H12) | Puddle, Rain, Mystic | (Stone, Pacific) |

### 4. Nightshade + Serenity
_same hue, darkest x lightest_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Thistle, Heather, Violet | (Lavender, Rain) |
| OKLab mean (H4) | Thistle, Rain, Puddle | (Lavender, Heather) |
| sqrt space (H11) | Nebula, Mystic, Hyacinth | (Lilac, Blueberry) |
| current (H12) | Nebula, Lilac, Iris | (Neptune, Hyacinth) |

### 5. Wisteria + Onyx
_light purple x black_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Thistlewine, Periwinkle, BlueViolet | (Hyacinth, Nebula) |
| OKLab mean (H4) | Heatherwood, Prune, Thistlewine | (Nebula, Periwinkle) |
| sqrt space (H11) | Prune, Mauve, Heatherwood | (Cipheris, Slate) |
| current (H12) | Mauve, Cipheris, Heatherwood | (Blackberry, Depth) |

### 6. Burn + Burn
_identical parents; repeats the 2025 wiki screenshot (Burn, Amber, Tomato, Rosewood, Russet). Do Rhubarb, Cardinal or ReddishOrange show up?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Burn, Rhubarb, Cardinal | (Tomato, Amber) |
| OKLab mean (H4) | Burn, Rhubarb, Carmine | (Cardinal, Amber) |
| sqrt space (H11) | Burn, Tomato, Amber | (ReddishOrange, Coral) |
| current (H12) | Burn, Tomato, Amber | (ReddishOrange, Rosewood) |

### 7. Cyan + Cyan
_identical extreme color (old sheet data said Cyan+Cyan gave Sprout)_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Cyan, Azure, Tide | (Raspberry, Spritz) |
| OKLab mean (H4) | Cyan, Sky, Splash | (Sprout, Wisp) |
| sqrt space (H11) | Cyan, Azure, Spritz | (Oasis, Larimar) |
| current (H12) | Cyan, Spritz, Azure | (Tide, Sprout) |

### 8. Ruby + Bubblegum
_are the new colors Carnation and BrightPink breedable?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Punch, BrightPink, Carnation | (Lipstick, Flamingo) |
| OKLab mean (H4) | Punch, BrightPink, Flamingo | (Lipstick, Carnation) |
| sqrt space (H11) | Punch, Carnation, BrightPink | (Azalea, Lipstick) |
| current (H12) | Carnation, BrightPink, Punch | (Azalea, Strawberry) |

### 9. Scarlet + Pumpkin
_is ReddishOrange breedable?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Carmine, TerraCotta, Apricot | (ReddishOrange, Peanut) |
| OKLab mean (H4) | TerraCotta, Apricot, Castanho | (Grapefruit, Dandelume) |
| sqrt space (H11) | Carmine, TerraCotta, ReddishOrange | (Apricot, Amber) |
| current (H12) | Carmine, ReddishOrange, Amber | (TerraCotta, Pepper) |

### 10. Zest + Nightshade
_yellow x deep violet: greens (RGB mean) or brown/mauve (power space)?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Sage, Grove, Grass | (Pothos, Pewter) |
| OKLab mean (H4) | Hemlock, Keppel, Pineshade | (Caribbean, Sage) |
| sqrt space (H11) | Beaver, Sable, Mocca | (Shadow, Sandstone) |
| current (H12) | Sandstone, Sable, Mauve | (Mocca, Beaver) |

### 11. Marigold + Navy
_can browns be bred (Toad, Beaver, Truffle)? Is Earthroot ever a result?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Bagel, Cub, Cocoa | (Toast, Copper) |
| OKLab mean (H4) | Dust, Cub, Cocoa | (Bagel, Pewter) |
| sqrt space (H11) | Toad, Earthroot, Beaver | (Truffle, Sable) |
| current (H12) | Toad, Beaver, Truffle | (Earth, OliveGreen) |

### 12. Lime + Amethyst
_green x blue-violet: grey-teal (RGB mean) or yellow-green (power space)?_

| hypothesis | top 3 | ranks 4-5 |
|---|---|---|
| RGB mean (H1) | Ghoul, Pineshade, Dew | (Gladecrest, Steel) |
| OKLab mean (H4) | Dew, Denim, Droplet | (Sea, Storm) |
| sqrt space (H11) | Sage, Succulent, Frog | (Grove, Pea) |
| current (H12) | Pea, Wilted, Sage | (Zucchini, Frog) |
