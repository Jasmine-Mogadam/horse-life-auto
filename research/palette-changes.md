# Palette changes (src/data/colors.csv)

Source: Horse Life wiki, `Module:ColorIndex/data` (fetched via the MediaWiki API on 2026-12-15,
raw copy in `research/raw/wiki/Module_ColorIndex_data.txt`, parsed into `research/raw/wiki/palette.json`
by `research/extract_wiki_palette.py`).

The module has an editor note, "FOLLOW THE ORDER IN COLOR PREDICT MENU", and the Color Directory page says
"Colors are in order the 'Color Predict' journal tab displays". **That order is treated as canonical.**

## Result
- Old file: 417 colors (backup: `research/raw/colors.csv.before`). New file: **447 colors**.
- All 417 old colors are in the wiki, with **identical hex** and **identical relative order**. No hex fixes were needed.
- 30 colors were added at their canonical positions:
  - Interleaved: Iris, Indigo (after Hyacinth), Amanita, Cardinal (after Scarlet), Emperor, Sapphire (after Neptune),
    Harvest (after Sand), Claystone (after Hazelwood), Carnation, Neon (after Popstar), Serpent (after Viridian),
    Campfire, Citrine (after Citrus), Saffron, Sunflower (after Sundrop).
  - Appended at the end (after Silica, all from the same batch of Roblox BrickColor names): BrickYellow, Nougat, BrightPink,
    LightPurple, DarkAzure, BlueViolet, CoolYellow, FlameYellow, SpringYellowishGreen, OliveGreen, LegoWhite,
    ReddishOrange, LegoDarkGreen, FlameReddishOrange, Black.
- Note: in the wiki data "LightPurple" is #F68B89 (a salmon pink, not purple). It is kept as published.

## Notes for the model
- Some colors seem to be **non-breedable** (never produced as a child). The breeding model leaves them out of the ranked results (unless one is a parent):
  see `nonBreedable` in `src/core/color-model.js` (inferred by `research/fit3.py`).
  Rhubarb and Cardinal are the closest colors to Burn, but the wiki's Burn+Burn screenshot doesn't show either of them.
- The community sheet has no Brown or Grey tab, so brown and grey colors are never listed there as children.
  Their absence from the sheet is **not** evidence that they can't be bred.
