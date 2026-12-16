# Horse Life Auto v2: architecture & agent contracts

Goal: a compact always-on-top overlay that sits over Roblox (Horse Life) and helps breed toward a **cosmetic contest target** (9 body-part colors + named traits). It also includes a screen-capture → `claude -p` autofill, and a learned color-breeding model.

No build step. Vanilla ES modules in the renderer. Electron 30 main process in CommonJS. The renderer must also work as a plain web page (`npx serve src`) using localStorage when `window.horseAPI` is absent.

## Shared files (owned by lead, do not change signatures without saying so in your report)
- `src/core/schema.js`: AppState / Horse / Target / ColorObservation types, `BODY_PARTS`, `migrate()`.
- `docs/ARCHITECTURE.md`: this file.

## Module ownership (each agent edits ONLY its files)
| Agent | Files |
|---|---|
| A Color model | `src/core/color-model.js`, `src/core/palette.js`, `src/data/colors.csv`, `research/**`, `test/color-model.test.mjs` |
| B Electron shell | `src/main.js`, `src/preload.js`, `src/main/**`, `package.json` (scripts/deps only), `.github/**` if needed. Delete `src/scripts/screenshotAdd.js`, `src/electron-watch.js` may be updated |
| C UI | `src/index.html`, `src/ui/**`, `src/styles/**`, `src/core/store.js`; delete the old `src/app.js`, `src/color-predict.js`, `src/scripts/**`, `src/assets/settings-modal.html`, `src/assets/table.css` when done |
| D Engine | `src/core/engine.js`, `src/core/traits.js`, `src/data/traits.json` (fix `patterm`→`pattern` key), `test/engine.test.mjs` |

Tests: plain `node --test` from repo root (Node 22). No new test deps.

## Contracts

### Palette: `src/core/palette.js` (A)
```js
export async function loadPalette(): Promise<Color[]>          // fetch('data/colors.csv') in renderer; fs in node (detect env)
export function parsePaletteCSV(text): Color[]                 // "#HEX (r, g, b)",Name  per line; keep file order (index matters!)
export function findColor(palette, nameOrFuzzy): Color|null    // case/space-insensitive, fuzzy (OCR-ish typos)
export function nearestColor(palette, [r,g,b]): Color
```

### Color model: `src/core/color-model.js` (A)
```js
// Returns child-color distribution for one body part, sorted by p desc, sum ≈ 1.
export function predict(p1Name, p2Name, palette, opts?): {color:string, p:number}[]
// Optional: refit params from observations (called by UI after new observations).
export function fit(observations, palette): ModelParams
export function setParams(params)
```
Until A lands, D and C use a stub: 100% nearest palette color to RGB mean, plus 10% each for the parent colors (normalized).

### Engine: `src/core/engine.js` (D)
```js
export function scoreHorse(horse, target): {percent, colorHits:string[], colorMisses:string[], traitHits:string[], traitMisses:string[]}
export function progress(state, target): {percent, bestHorseId, parts:{[part]:{have:boolean, bestHorseId, closest:{name, deltaE}}}, traits:{[t]:{have:boolean, horseIds:string[]}}}
export function recommendPairs(state, target, {limit=5, predict, palette}): Pair[]
//   Pair = {mareId, stallionId, score, expectedPercent, pNewHit, unlocks:string[], perPart:{[part]:{color,p}[]}, perTrait:{[t]:number}}
export function missing(state, target, {predict, palette}): {colors:{part,color,paths:Path[]}[], traits:string[]}
export function releasable(state, targets): string[]   // horse ids redundant for every target
```
Mares × Stallions only, `status==="active"` only. Color for each body part is inherited **per-part** (child Hair comes from parents' Hair).
Trait inheritance: use `inheritChance` from traits.json; P(child has t) = 1 - Π over parents having t (1 - c). Document it as an assumption.

### Store: `src/core/store.js` (C)
```js
export async function load(): AppState     // horseAPI.loadState() or localStorage, runs schema.migrate
export async function save(state)
export function subscribe(fn); export function update(mutator)   // tiny reactive store + undo stack (20)
```

### Electron bridge: `window.horseAPI` (B implements in preload; C consumes; all optional, feature-detect)
```js
loadState(): Promise<AppState|null>          // userData/state.json, migrates legacy src/data/horse-info.json + color-combos.json on first run
saveState(state): Promise<void>
listWindows(): Promise<{id, name, thumbnail:dataURL, isRoblox:boolean}[]>
selectWindow(id): Promise<void>              // overlay docks to that window when possible
capture(): Promise<{pngPath, dataUrl}>       // captures selected/Roblox window (fallback: primary screen)
parseCapture(pngPath, mode): Promise<ParseResult>  // mode: "horse" | "target" | "colorTool"; spawns `claude -p`
setClickThrough(bool); setOpacity(n); setDock("left"|"right"|"free"); hide()
onHotkey(cb: (name)=>void)                   // "capture" | "toggle" | "clickThrough"
onCaptureParsed(cb)                          // hotkey-triggered capture results pushed to renderer
```
`ParseResult` (from Claude, validated in main):
```js
{ kind:"horse"|"target"|"colorTool",
  name?, gender?, colors?:{[BODY_PART]:string}, traits?:string[],
  colorTool?:{p1, p2, results:string[]},           // ordered by probability as shown in game
  confidence:{[field]:number}, raw:string }
```

## Game facts (from user)
- In-game horse panel shows: COLORS (9 parts, each a palette color name) + TRAITS (named, icons). Contest = "Match the cosmetics", scored as accuracy %.
- Stables list shows name + ♀/♂.
- In-game **color test tool**: input 2 colors → shows every possible outcome ordered by probability. Only top ~3 appear in normal play; the rest are very rare. Parent colors themselves seem to have a flat-ish chance even when not in the top 3.
- Fixture screenshots (local only, gitignored): `test/fixtures/target-horse.png` (contest display horse), `test/fixtures/stable-horse.png` (stable view).
- Legacy combo data (11 rows, slightly outdated) seeded in `src/data/color-combos.json` as `{parent1,parent2,results}`. Results list the parents last; order of non-parent results = tool order.
