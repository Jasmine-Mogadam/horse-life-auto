// Thin adapters over the other agents' modules (palette / color-model / engine / traits).
// Each one is dynamic-imported; if it is missing or throws, a local stub keeps the UI working.

import { BODY_PARTS, TRAIT_DISPLAY_ORDER } from "../core/schema.js";
import { norm, hexToRgb, deltaE } from "./color-util.js";

export const status = { palette: "stub", model: "stub", engine: "stub", traits: "stub" };

let paletteMod = null, modelMod = null, engineMod = null, traitsMod = null;
let palette = [];
let paletteByKey = new Map();
let traitList = []; // [{name, category, inheritChance}]
let traitByKey = new Map();
let traitsData = null; // raw traits.json object (passed to the engine)

const warned = new Set();
function warnOnce(key, e) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[deps] ${key} failed, using stub`, e);
}

async function tryImport(path) {
  try {
    return await import(path);
  } catch {
    return null;
  }
}

async function fetchText(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    return await r.text();
  } catch (e) {
    // file:// pages in Electron may refuse fetch(); XHR still works there.
    return await new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open("GET", url);
      x.onload = () => (x.status === 0 || x.status === 200 ? res(x.responseText) : rej(new Error(x.status)));
      x.onerror = () => rej(e);
      x.send();
    });
  }
}

const DATA = (f) => new URL(`../data/${f}`, import.meta.url).href;

// ---------- palette ----------
function parseCSV(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /"?(#[0-9a-f]{6})[^"]*"?\s*,\s*(.+)$/i.exec(line.trim());
    if (!m) continue;
    out.push({ name: m[2].trim(), hex: m[1].toUpperCase(), rgb: hexToRgb(m[1]) });
  }
  return out;
}

function setPalette(p) {
  palette = (p || []).map((c) => ({ ...c, rgb: c.rgb || hexToRgb(c.hex) }));
  paletteByKey = new Map(palette.map((c) => [norm(c.name), c]));
}

export const getPalette = () => palette;

/** Exact (case/space-insensitive) palette lookup. */
export function colorByName(name) {
  return paletteByKey.get(norm(name)) || null;
}

function lev(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Fuzzy (OCR-ish) palette lookup. */
export function findColor(name) {
  if (!name) return null;
  if (paletteMod?.findColor) {
    try {
      const c = paletteMod.findColor(palette, name);
      if (c) return colorByName(c.name) || c;
    } catch (e) {
      warnOnce("palette.findColor", e);
    }
  }
  const k = norm(name);
  if (!k) return null;
  const exact = paletteByKey.get(k);
  if (exact) return exact;
  let best = null, bd = Infinity;
  for (const c of palette) {
    const d = lev(k, norm(c.name));
    if (d < bd) { bd = d; best = c; }
  }
  return bd <= Math.max(1, Math.floor(k.length / 4)) ? best : null;
}

export function nearestColor(rgb) {
  if (paletteMod?.nearestColor) {
    try { return paletteMod.nearestColor(palette, rgb); } catch (e) { warnOnce("palette.nearestColor", e); }
  }
  let best = null, bd = Infinity;
  for (const c of palette) {
    const d = deltaE(c.rgb, rgb);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** ΔE between two palette color names (Infinity if unknown). */
export function deltaEByName(a, b) {
  if (engineMod?.deltaE) {
    try {
      const d = engineMod.deltaE(a, b, palette);
      if (typeof d === "number") return d;
    } catch (e) { warnOnce("engine.deltaE", e); }
  }
  return deltaE(colorByName(a)?.rgb, colorByName(b)?.rgb);
}

// ---------- traits ----------
function setTraitData(data) {
  traitsData = data || null;
  traitList = [];
  for (const [rawCat, arr] of Object.entries(data || {})) {
    const category = rawCat === "patterm" ? "pattern" : rawCat;
    for (const t of arr || []) traitList.push({ name: t.name, category, inheritChance: Number(t.inheritChance ?? 0.5) });
  }
  traitByKey = new Map(traitList.map((t) => [norm(t.name), t]));
}

export const EXCLUSIVE = new Set(["eyes", "mane", "tail"]);
export const getTraits = () => traitList;
export const traitInfo = (name) => traitByKey.get(norm(name)) || null;
export function fuzzyTrait(name) {
  if (traitsMod?.fuzzyTrait) {
    try { return traitsMod.fuzzyTrait(name); } catch (e) { warnOnce("traits.fuzzyTrait", e); }
  }
  const t = traitInfo(name);
  if (t) return t.name;
  let best = null, bd = Infinity;
  const k = norm(name);
  for (const x of traitList) {
    const d = lev(k, norm(x.name));
    if (d < bd) { bd = d; best = x.name; }
  }
  return bd <= Math.max(1, Math.floor(k.length / 4)) ? best : null;
}

// ---------- color model ----------
function stubPredict(p1, p2) {
  const a = colorByName(p1), b = colorByName(p2);
  if (!a && !b) return [];
  if (!a || !b) return [{ color: (a || b).name, p: 1 }];
  const mean = a.rgb.map((v, i) => Math.round((v + b.rgb[i]) / 2));
  const m = nearestColor(mean);
  const w = new Map();
  const add = (n, p) => w.set(n, (w.get(n) || 0) + p);
  add(m.name, 1);
  add(a.name, 0.1);
  add(b.name, 0.1);
  const tot = [...w.values()].reduce((s, v) => s + v, 0);
  return [...w].map(([color, p]) => ({ color, p: p / tot })).sort((x, y) => y.p - x.p);
}

const predictCache = new Map();
export function predict(p1, p2, _palette, opts) {
  if (!p1 || !p2) return stubPredict(p1, p2);
  const key = p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
  if (!opts && predictCache.has(key)) return predictCache.get(key);
  let r = null;
  if (modelMod?.predict) {
    try { r = modelMod.predict(p1, p2, palette, opts); } catch (e) { warnOnce("color-model.predict", e); }
  }
  if (!Array.isArray(r)) r = stubPredict(p1, p2);
  if (!opts) predictCache.set(key, r);
  return r;
}

/** Up to 5 result colors for a parent pair, most likely first (what the in-game tool lists). */
export function toolResults(p1, p2) {
  if (modelMod?.toolList) {
    try { return modelMod.toolList(p1, p2, palette); } catch (e) { warnOnce("color-model.toolList", e); }
  }
  return predict(p1, p2).slice(0, 5).map((r) => r.color);
}

/** Refit the learned model from observations (no-op with the stub). Returns params or null. */
export function fitModel(observations) {
  predictCache.clear();
  if (!modelMod?.fit) return null;
  // Defaults were tuned on ~1.6k community rows; don't let a handful of (possibly outdated) local rows drag them.
  const fresh = (observations || []).filter((o) => o?.source && o.source !== "legacy");
  if (fresh.length < 20) return null;
  try {
    const params = modelMod.fit(fresh, palette);
    modelMod.setParams?.(params);
    predictCache.clear();
    return params;
  } catch (e) {
    warnOnce("color-model.fit", e);
    return null;
  }
}

// ---------- engine stubs ----------
const wanted = (target) => BODY_PARTS.filter((p) => target?.colors?.[p]);
const same = (a, b) => !!a && norm(a) === norm(b);
const active = (state) => (state.horses || []).filter((h) => h.status !== "sold");
const hasTrait = (h, t) => (h.traits || []).some((x) => same(x, t));

function stubScoreHorse(horse, target) {
  const colorHits = [], colorMisses = [], traitHits = [], traitMisses = [];
  for (const p of wanted(target)) (same(horse.colors?.[p], target.colors[p]) ? colorHits : colorMisses).push(p);
  for (const t of target?.traits || []) (hasTrait(horse, t) ? traitHits : traitMisses).push(t);
  const total = colorHits.length + colorMisses.length + traitHits.length + traitMisses.length;
  return { percent: total ? (100 * (colorHits.length + traitHits.length)) / total : 0, colorHits, colorMisses, traitHits, traitMisses };
}

function stubProgress(state, target) {
  const hs = active(state);
  const parts = {}, traits = {};
  let best = null, bestPct = -1;
  for (const h of hs) {
    const s = stubScoreHorse(h, target).percent;
    if (s > bestPct) { bestPct = s; best = h.id; }
  }
  for (const p of wanted(target)) {
    let closest = null, bestHorseId = null;
    for (const h of hs) {
      const c = h.colors?.[p];
      if (!c) continue;
      const d = deltaEByName(c, target.colors[p]);
      if (!closest || d < closest.deltaE) { closest = { name: c, deltaE: d }; bestHorseId = h.id; }
    }
    const have = !!closest && closest.deltaE < 0.5 || hs.some((h) => same(h.colors?.[p], target.colors[p]));
    parts[p] = { have, bestHorseId, closest };
  }
  for (const t of target?.traits || []) {
    const horseIds = hs.filter((h) => hasTrait(h, t)).map((h) => h.id);
    traits[t] = { have: horseIds.length > 0, horseIds };
  }
  return { percent: Math.max(0, bestPct), bestHorseId: best, parts, traits };
}

function traitChildP(t, a, b) {
  const c = traitInfo(t)?.inheritChance ?? 0.5;
  let q = 1;
  if (hasTrait(a, t)) q *= 1 - c;
  if (hasTrait(b, t)) q *= 1 - c;
  return 1 - q;
}

function stubRecommendPairs(state, target, { limit = 5, predict: pr = predict } = {}) {
  const hs = active(state);
  const mares = hs.filter((h) => h.gender !== "Stallion"), stallions = hs.filter((h) => h.gender === "Stallion");
  const prog = stubProgress(state, target);
  const parts = wanted(target), tr = target?.traits || [];
  const total = parts.length + tr.length;
  const out = [];
  for (const m of mares) for (const s of stallions) {
    const perPart = {}, perTrait = {};
    let sum = 0, qNew = 1;
    const unlocks = [];
    for (const p of BODY_PARTS) {
      const dist = pr(m.colors?.[p], s.colors?.[p], palette) || [];
      perPart[p] = dist;
      if (!target?.colors?.[p]) continue;
      const hit = dist.filter((d) => same(d.color, target.colors[p])).reduce((a, d) => a + d.p, 0);
      sum += hit;
      if (!prog.parts[p]?.have && hit > 0) { qNew *= 1 - hit; if (hit >= 0.05) unlocks.push(p); }
    }
    for (const t of tr) {
      const pt = traitChildP(t, m, s);
      perTrait[t] = pt;
      sum += pt;
      if (!prog.traits[t]?.have && pt > 0) { qNew *= 1 - pt; unlocks.push(t); }
    }
    const expectedPercent = total ? (100 * sum) / total : 0;
    const pNewHit = 1 - qNew;
    out.push({ mareId: m.id, stallionId: s.id, score: expectedPercent + 50 * pNewHit, expectedPercent, pNewHit, unlocks, perPart, perTrait });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

function stubMissing(state, target, { predict: pr = predict } = {}) {
  const prog = stubProgress(state, target);
  const pairs = stubRecommendPairs(state, target, { limit: Infinity, predict: pr });
  const colors = [];
  for (const p of wanted(target)) {
    if (prog.parts[p].have) continue;
    const color = target.colors[p];
    const paths = pairs
      .map((x) => ({ mareId: x.mareId, stallionId: x.stallionId, p: (x.perPart[p] || []).filter((d) => same(d.color, color)).reduce((a, d) => a + d.p, 0) }))
      .filter((x) => x.p > 0)
      .sort((a, b) => b.p - a.p)
      .slice(0, 3);
    for (const o of state.observations || []) {
      if ((o.results || []).some((r) => same(r, color))) paths.push({ p1: o.p1, p2: o.p2, source: o.source });
      if (paths.length >= 5) break;
    }
    colors.push({ part: p, color, paths });
  }
  const traits = (target?.traits || []).filter((t) => !prog.traits[t].have);
  return { colors, traits };
}

function hitSet(h, target) {
  const s = stubScoreHorse(h, target);
  return new Set([...s.colorHits.map((p) => "c:" + p), ...s.traitHits.map((t) => "t:" + t)]);
}

function stubReleasable(state, targets) {
  if (!targets?.length) return [];
  const hs = active(state);
  return hs
    .filter((h) =>
      targets.every((t) => {
        const mine = hitSet(h, t);
        if (!mine.size) return true;
        return hs.some((o) => {
          if (o.id === h.id || o.gender !== h.gender) return false;
          const theirs = hitSet(o, t);
          for (const x of mine) if (!theirs.has(x)) return false;
          return theirs.size > mine.size || o.id < h.id;
        });
      })
    )
    .map((h) => h.id);
}

const stubs = {
  scoreHorse: stubScoreHorse,
  progress: stubProgress,
  recommendPairs: stubRecommendPairs,
  missing: stubMissing,
  releasable: stubReleasable,
};

function engineCall(name, args) {
  const fn = engineMod?.[name];
  if (typeof fn === "function") {
    try {
      const r = fn(...args);
      if (r !== undefined && r !== null) return r;
    } catch (e) {
      warnOnce("engine." + name, e);
    }
  }
  return stubs[name](...args);
}

const eopts = (extra) => ({ predict, palette, traits: traitsData, ...extra });
export const engine = {
  scoreHorse: (horse, target) => engineCall("scoreHorse", [horse, target, eopts()]),
  progress: (state, target) => engineCall("progress", [state, target, eopts()]),
  recommendPairs: (state, target, opts = {}) => engineCall("recommendPairs", [state, target, eopts({ limit: 5, ...opts })]),
  missing: (state, target) => engineCall("missing", [state, target, eopts()]),
  releasable: (state, targets) => engineCall("releasable", [state, targets, eopts()]),
};

// ---------- init ----------
export async function initDeps() {
  [paletteMod, modelMod, engineMod, traitsMod] = await Promise.all([
    tryImport("../core/palette.js"),
    tryImport("../core/color-model.js"),
    tryImport("../core/engine.js"),
    tryImport("../core/traits.js"),
  ]);
  status.model = modelMod?.predict ? "real" : "stub";
  status.engine = engineMod?.recommendPairs ? "real" : "stub";

  // palette
  let p = null;
  if (paletteMod?.loadPalette) {
    try { p = await paletteMod.loadPalette(); status.palette = "real"; } catch (e) { warnOnce("palette.loadPalette", e); }
  }
  if (!p?.length) {
    try {
      const text = await fetchText(DATA("colors.csv"));
      p = paletteMod?.parsePaletteCSV ? paletteMod.parsePaletteCSV(text) : parseCSV(text);
    } catch (e) {
      console.error("[deps] could not load colors.csv", e);
      p = [];
    }
  }
  setPalette(p);

  // traits
  let data = null;
  if (traitsMod?.loadTraits) {
    try { data = await traitsMod.loadTraits(); status.traits = "real"; } catch (e) { warnOnce("traits.loadTraits", e); }
  }
  if (!data) {
    try { data = JSON.parse(await fetchText(DATA("traits.json"))); traitsMod?.setTraits?.(data); } catch (e) { console.error("[deps] could not load traits.json", e); }
  }
  setTraitData(data);
  return status;
}


// ---------- trait ordering: in-game category order, then A→Z ----------
const catRank = (c) => {
  const i = TRAIT_DISPLAY_ORDER.indexOf(c);
  return i === -1 ? TRAIT_DISPLAY_ORDER.length : i;
};
/** Sort trait objects ({name, category}) or names by in-game category order, then alphabetically. */
export function sortTraits(list) {
  const cat = (t) => (typeof t === "string" ? traitInfo(t)?.category : t.category) || "other";
  const name = (t) => (typeof t === "string" ? t : t.name);
  return [...(list || [])].sort((a, b) => catRank(cat(a)) - catRank(cat(b)) || name(a).localeCompare(name(b), undefined, { sensitivity: "base" }));
}
