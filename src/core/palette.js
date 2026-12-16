// Palette loading + lookup. Pure ES module: works in the browser / Electron renderer and in Node 22.
// Source of truth: src/data/colors.csv, in the order of the in-game "Color Predict" menu
// (see research/palette-changes.md). Each line: "#RRGGBB (r, g, b)",Name

/** @typedef {import("./schema.js").Color} Color */

const isNode = typeof process !== "undefined" && !!process.versions?.node && typeof window === "undefined";

/** Parse colors.csv text. Keeps file order (index matters: it mirrors the game's menu order). */
export function parsePaletteCSV(text) {
  const out = [];
  const seen = new Set();
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^"?#([0-9a-fA-F]{6})[^"]*"?\s*,\s*(.+)$/);
    if (!m) continue;
    const hex = "#" + m[1].toUpperCase();
    const name = m[2].trim().replace(/^"|"$/g, "");
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, hex, rgb: hexToRgb(hex), index: out.length });
  }
  return out;
}

export function hexToRgb(hex) {
  const h = String(hex).replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

let cached = null;
/** Load the palette: fs in Node, fetch (then XHR fallback for file://) in the renderer. Cached. */
export async function loadPalette() {
  if (cached) return cached;
  let text = null;
  if (isNode) {
    const fs = await import("node:fs/promises");
    text = await fs.readFile(new URL("../data/colors.csv", import.meta.url), "utf8");
  } else {
    const urls = [new URL("../data/colors.csv", import.meta.url).href, "data/colors.csv"];
    for (const u of urls) {
      text = await fetchText(u);
      if (text) break;
    }
  }
  if (!text) throw new Error("palette: could not load data/colors.csv");
  cached = parsePaletteCSV(text);
  return cached;
}

async function fetchText(url) {
  try {
    const r = await fetch(url);
    if (r.ok) return await r.text();
  } catch { /* file:// in Electron can reject fetch: fall through to XHR */ }
  if (typeof XMLHttpRequest === "undefined") return null;
  return new Promise((resolve) => {
    try {
      const x = new XMLHttpRequest();
      x.open("GET", url);
      x.onload = () => resolve(x.status === 0 || (x.status >= 200 && x.status < 300) ? x.responseText : null);
      x.onerror = () => resolve(null);
      x.send();
    } catch {
      resolve(null);
    }
  });
}

// ---------- lookup ----------

// OCR-ish normalization: lower-case, letters only, common digit/letter confusions.
export function normName(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/[1|]/g, "l")
    .replace(/5/g, "s")
    .replace(/8/g, "b")
    .replace(/[^a-z]/g, "");
}

// Spellings seen in community data / OCR that the edit distance alone won't fix.
const ALIASES = {
  mahogany: "Mahogony",
  tangarine: "Tangerine",
  rasberry: "Raspberry",
  fuchsia: "Fuschia",
  verant: "Verdant",
  evergeen: "Evergreen",
  demin: "Denim",
  daliha: "Dahlia",
  dasiy: "Daisy",
};

const indexCache = new WeakMap();
function nameIndex(palette) {
  let m = indexCache.get(palette);
  if (!m) {
    m = new Map();
    for (const c of palette) m.set(normName(c.name), c);
    indexCache.set(palette, m);
  }
  return m;
}

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Case/space-insensitive lookup with fuzzy fallback (OCR typos). Returns null if nothing is close. */
export function findColor(palette, nameOrFuzzy) {
  if (!palette || nameOrFuzzy == null) return null;
  if (typeof nameOrFuzzy === "object" && nameOrFuzzy.name) nameOrFuzzy = nameOrFuzzy.name;
  const idx = nameIndex(palette);
  const k = normName(nameOrFuzzy);
  if (!k) return null;
  const hit = idx.get(k);
  if (hit) return hit;
  if (ALIASES[k]) return idx.get(normName(ALIASES[k])) || null;
  const max = k.length <= 4 ? 1 : k.length <= 8 ? 2 : 3;
  let best = null;
  let bestD = max + 1;
  for (const [nk, c] of idx) {
    const d = lev(k, nk, max);
    if (d < bestD || (d === bestD && best && Math.abs(nk.length - k.length) < Math.abs(normName(best.name).length - k.length))) {
      best = c;
      bestD = d;
    }
  }
  if (best && bestD <= 1) return best;
  // prefix match (truncated OCR text such as "Butterfly") beats a looser fuzzy match
  if (k.length >= 4) for (const [nk, c] of idx) if (nk.startsWith(k)) return c;
  return best && bestD <= max ? best : null;
}

/** Nearest palette color to an [r,g,b] triple (Euclidean sRGB). */
export function nearestColor(palette, rgb) {
  let best = null;
  let bd = Infinity;
  for (const c of palette) {
    const d = (c.rgb[0] - rgb[0]) ** 2 + (c.rgb[1] - rgb[1]) ** 2 + (c.rgb[2] - rgb[2]) ** 2;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}
