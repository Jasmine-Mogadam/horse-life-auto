# Batch 05: Color Predict pairs (designed by research/cloud_design5.py)

Please screenshot the Color Predict result for each pair, **in this order**.

How the chain works:
- Each step changes exactly ONE color, and that color stays on the same side. The `*` marks the color that changed.
- No step needs both colors changed.

1. Nightshade + Lime
2. Sun* + Lime
3. Sun + Amethyst*
4. Sun + Brick*
5. Navy* + Brick
6. Navy + Burn*
7. Cyan* + Burn
8. Cyan + Cherry*
9. Cyan + Rhubarb*
10. Cyan + Tomato*
11. Azure* + Tomato
12. Azure + Scarlet*

## Why these pairs

The four hypotheses still standing are:
- **quad**: the shipped model.
- **reg**: a richer cross-channel regression.
- **blend**: the previous model, refit.
- **pm**: a plain power mean.

Each pair was chosen because these hypotheses disagree most on its top 3. Steps 7–12 are strongly complementary pairs (cyan/azure against reds). There, quad and reg extrapolate to browns, oranges and greys, while blend and pm predict greens and teals. These steps test whether the cross-channel "magenta push" is real outside the data it was fitted on. Steps 1–6 test dark × bright pairs and the yellow × purple case (Sun + Amethyst).

| pair | quad (shipped) | reg | blend | pm |
|---|---|---|---|---|
| Nightshade + Lime | Stormrock, Gunmetal, Haunt | Stormrock, Haunt, Canopy | Muck, Bark, Alligator | Fernshade, Clove, Flint |
| Sun + Lime | GreenApple, Saffron, SpringYellowishGreen | Lime, Sunflower, Mustard | Saffron, GreenApple, Zest | Saffron, GreenApple, Sunflower |
| Sun + Amethyst | Latte, Eclipse, Breccia | Latte, Eclipse, Breccia | Latte, Savannah, Haze | Gobi, Haze, Ham |
| Sun + Brick | Bagel, Nutmeg, Copper | Saguaro, Copper, Nutmeg | Peanut, Nutmeg, Leather | Nutmeg, Peanut, Sepia |
| Navy + Brick | Raven, Elderberry, Abyss | Midnight, Elderberry, Eggplant | Ore, Eggplant, Raven | Elderberry, Midnight, Abyss |
| Navy + Burn | Brick, Jam, Wood | Brick, Jam, Plum | Charred, Plum, Wood | Brick, Sorrel, Clove |
| Cyan + Burn | Schist, Fawnwood, Toffee | Fawnwood, Schist, Toffee | Hemlock, Pineshade, Keppel | Sage, Algae, Capri |
| Cyan + Cherry | Thistlewine, Dust, Ferra | Dust, Cocoa, Truffle | Prune, Smoke, Slate | Cipheris, Prune, Slate |
| Cyan + Rhubarb | Grapefruit, Rustic, Bagel | Rustic, Bagel, Grapefruit | Pewter, Porpoise, Algae | Wenge, Shadow, Earthroot |
| Cyan + Tomato | Porpoise, Dolphin, Sage | Porpoise, Sage, Dolphin | Pineshade, Hemlock, Stone | Capri, Algae, Drift |
| Azure + Tomato | Whale, Ash, Pewter | Whale, Ash, Wenge | Drift, Viridian, Capri | Surf, Viridian, Dusk |
| Azure + Scarlet | Smoke, Ash, Bird | Prune, Smoke, Slate | Dusk, Drift, Surf | Dusk, Surf, Jeans |
