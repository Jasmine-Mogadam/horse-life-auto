// Color-breeding model (per body part). Pure ES module, no I/O: browser + Node 22.
//
// What the in-game Color Predict tool shows (batch-01, research/batch-01-results.md):
//   exactly 5 ranked outcomes, then the two parents. With identical parents the parent is rank 1.
//   Players only ever get ranks 1-3 in practice; ranks 4-5 are "statistically impossible"; parents have a flat chance.
//
// The rule (evidence: research/oklab-finding.md, research/oklab_check.py). No tuned numbers:
//   1. Convert each parent to OKLab, but feed the raw 0..1 sRGB channels in (the usual gamma decode is skipped).
//   2. Mix point = plain average of the two parents.
//   3. Rank every palette color by plain Euclidean distance to that point. Parents are ordinary candidates.
//   4. Ranks 1..k (k = 5) get topWeights (heavily concentrated on 1-3); each parent gets a flat parentP.
// topWeights and parentP are still guesses: the tool shows order, not percentages.
// Known gap: near-ties sometimes come out in a different order than in the game.
// The older fitted mixes ("pow", "blend") are kept for comparison.

/** @typedef {import("./schema.js").Color} Color */
/** @typedef {import("./schema.js").ColorObservation} ColorObservation */

/**
 * @typedef {Object} ModelParams
 * @property {"oklab"|"pow"|"blend"} mix  mixing rule ("oklab" = the game's rule; p, alpha, sgain, pv, sat, q, w only affect the older two)
 * @property {number} p             power-mean exponent used to mix the parents (1 = plain RGB mean)
 * @property {number} alpha         weight of the HSV-vector point in the blend (0 = pure power mean)
 * @property {number} sgain         multiplier on the vector-averaged saturation
 * @property {number} [pv]        power-mean exponent for HSV value in the vector point (omit: V of the power-mean point)
 * @property {number} sat           saturation boost of the final mix point around its channel mean (0 = none)
 * @property {number} q             exponent of the space the distance is measured in
 * @property {[number,number,number]} w   channel weights for the distance (R, G, B)
 * @property {number} k             number of ranked outcomes the tool shows (5)
 * @property {number[]} topWeights  relative probability of ranks 1..k (normalized)
 * @property {number} parentP       flat probability added for each parent color
 * @property {string[]} nonBreedable  colors never seen as a bred child (inferred), skipped unless a parent
 */

/** @type {ModelParams} */
export const DEFAULT_PARAMS = Object.freeze({
  mix: "oklab",
  p: 0.35,
  alpha: 0.2,
  sgain: 1,
  pv: 0.25,
  sat: 0,
  q: 0.75,
  w: [1, 3, 1],
  k: 5,
  topWeights: [0.45, 0.3, 0.2, 0.03, 0.02],
  parentP: 0.1,
  // Colors to skip as results (unless a parent). Empty: batch-01/02 showed Earthroot, Silk, Merlot and Lion,
  // which were all inferred from gaps in the community sheet, are breedable. Kept as a hook.
  nonBreedable: [],
});

let params = cloneParams(DEFAULT_PARAMS);

function cloneParams(p) {
  return { ...p, w: [...p.w], topWeights: [...p.topWeights], nonBreedable: [...(p.nonBreedable || [])] };
}

export function setParams(next) {
  params = cloneParams({ ...DEFAULT_PARAMS, ...(next || {}) });
  return params;
}
export function getParams() {
  return cloneParams(params);
}

// ---------- palette helpers (cached per palette array) ----------

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const prepCache = new WeakMap();
function prep(palette) {
  let c = prepCache.get(palette);
  if (!c) {
    const byName = new Map();
    const rgb = new Float64Array(palette.length * 3);
    const hsv = new Float64Array(palette.length * 3);
    palette.forEach((col, i) => {
      byName.set(norm(col.name), i);
      for (let ch = 0; ch < 3; ch++) rgb[i * 3 + ch] = Math.max(col.rgb[ch], 0.5);
      const [h, s, v] = rgbToHsv(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
      hsv[i * 3] = h;
      hsv[i * 3 + 1] = s;
      hsv[i * 3 + 2] = v;
    });
    const ok = new Float64Array(palette.length * 3);
    palette.forEach((col, i) => ok.set(rawOklab(col.rgb), i * 3));
    c = { byName, rgb, hsv, ok, pow: new Map() };
    prepCache.set(palette, c);
  }
  return c;
}
function powTable(c, q) {
  let t = c.pow.get(q);
  if (!t) {
    t = c.rgb.map((v) => v ** q);
    c.pow.set(q, t);
  }
  return t;
}
function lookup(c, name) {
  const i = c.byName.get(norm(name));
  return i === undefined ? -1 : i;
}

/** OKLab of an RGB color (0..255) WITHOUT the sRGB gamma decode, which is what the game appears to do. */
export function rawOklab([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const l = Math.cbrt(0.4122214708 * r + 0.5363069944 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995058 * g + 0.1073969864 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.281710443 * g + 0.6299871528 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function rgbToHsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = (((g - b) / d) % 6 + 6) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h / 6, mx === 0 ? 0 : d / mx, mx];
}
export function hsvToRgb(h, s, v) {
  const h6 = (((h % 1) + 1) % 1) * 6;
  const i = Math.floor(h6) % 6;
  const f = h6 - Math.floor(h6);
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i];
  return [r * 255, g * 255, b * 255];
}

/** Mix point (RGB, 0..255) for two palette indices. */
function mixTarget(c, a, b, P) {
  const pm = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const x = c.rgb[a * 3 + ch];
    const y = c.rgb[b * 3 + ch];
    pm[ch] = Math.abs(P.p) < 1e-9 ? Math.sqrt(x * y) : ((x ** P.p + y ** P.p) / 2) ** (1 / P.p);
  }
  const alpha = P.mix === "blend" ? P.alpha ?? 0.5 : 0;
  if (!alpha) return satBoost(pm, P.sat);
  const [h1, s1] = [c.hsv[a * 3], c.hsv[a * 3 + 1]];
  const [h2, s2] = [c.hsv[b * 3], c.hsv[b * 3 + 1]];
  const zx = (s1 * Math.cos(2 * Math.PI * h1) + s2 * Math.cos(2 * Math.PI * h2)) / 2;
  const zy = (s1 * Math.sin(2 * Math.PI * h1) + s2 * Math.sin(2 * Math.PI * h2)) / 2;
  const h = Math.atan2(zy, zx) / (2 * Math.PI);
  const s = Math.min(1, Math.max(0, Math.hypot(zx, zy) * (P.sgain ?? 1)));
  // value: power mean of the parents' V (exponent pv, dark-biased); without pv, V of the power-mean point
  const v1 = Math.max(c.hsv[a * 3 + 2], 1e-3);
  const v2 = Math.max(c.hsv[b * 3 + 2], 1e-3);
  const v = P.pv != null ? ((v1 ** P.pv + v2 ** P.pv) / 2) ** (1 / P.pv) : Math.max(pm[0], pm[1], pm[2]) / 255;
  const hs = hsvToRgb(h, s, v);
  return satBoost(pm.map((x, ch) => Math.max(0.5, alpha * hs[ch] + (1 - alpha) * x)), P.sat);
}

function satBoost(t, sat) {
  if (!sat) return t;
  const g = (t[0] + t[1] + t[2]) / 3;
  return t.map((x) => Math.min(255, Math.max(0.5, g + (x - g) * (1 + sat))));
}

/**
 * Full ranking of palette colors for a parent pair (most likely first). Parents take part in the ranking.
 * @returns {{color:string, index:number, d:number}[]}
 */
export function rankColors(p1Name, p2Name, palette, opts = {}) {
  const P = { ...params, ...(opts.params || {}) };
  const c = prep(palette);
  const a = lookup(c, p1Name);
  const b = lookup(c, p2Name);
  if (a < 0 || b < 0) return [];
  return rankIdx(c, a, b, P, palette);
}

/** limit: only return the best `limit` colors (much faster than sorting the whole palette). */
function rankIdx(c, a, b, P, palette, excludedSet, limit = Infinity) {
  const oklab = P.mix === "oklab";
  const X = oklab ? c.ok : powTable(c, P.q);
  const t = oklab ? null : mixTarget(c, a, b, P);
  const t0 = oklab ? (X[a * 3] + X[b * 3]) / 2 : t[0] ** P.q;
  const t1 = oklab ? (X[a * 3 + 1] + X[b * 3 + 1]) / 2 : t[1] ** P.q;
  const t2 = oklab ? (X[a * 3 + 2] + X[b * 3 + 2]) / 2 : t[2] ** P.q;
  const [w0, w1, w2] = oklab ? [1, 1, 1] : P.w;
  const ex = excludedSet || new Set((P.nonBreedable || []).map(norm));
  const order = (x, y) => x.d - y.d || x.index - y.index;
  const out = [];
  for (let i = 0; i < palette.length; i++) {
    if (ex.size && i !== a && i !== b && ex.has(norm(palette[i].name))) continue;
    const d0 = X[i * 3] - t0, d1 = X[i * 3 + 1] - t1, d2 = X[i * 3 + 2] - t2;
    const d = w0 * d0 * d0 + w1 * d1 * d1 + w2 * d2 * d2;
    if (out.length >= limit) {
      if (d >= out[out.length - 1].d) continue; // ties keep the lower index, as in the full sort
      out.pop();
    }
    out.push({ color: palette[i].name, index: i, d });
    if (limit !== Infinity) out.sort(order);
  }
  return limit === Infinity ? out.sort(order) : out;
}

/** The tool's 5 ranked outcomes (parents only if they rank inside the 5), as color names. */
export function toolList(p1Name, p2Name, palette, opts = {}) {
  const P = { ...params, ...(opts.params || {}) };
  return rankColors(p1Name, p2Name, palette, opts).slice(0, P.k).map((r) => r.color);
}

/**
 * Child-color distribution for one body part, sorted by p desc, sum ≈ 1.
 * opts: { params?: Partial<ModelParams> }
 * @returns {{color:string, p:number, rank?:number, parent?:boolean}[]}
 */
export function predict(p1Name, p2Name, palette, opts = {}) {
  if (!palette?.length) return [];
  const P = { ...params, ...(opts.params || {}) };
  const c = prep(palette);
  const a = lookup(c, p1Name);
  const b = lookup(c, p2Name);
  if (a < 0 || b < 0) {
    // Unknown color: all we can say is that a known parent can pass its own color on.
    const known = [a, b].filter((i) => i >= 0).map((i) => palette[i].name);
    return known.length ? [...new Set(known)].map((color, _, arr) => ({ color, p: 1 / arr.length, parent: true })) : [];
  }
  const k = Math.max(1, P.k | 0);
  const top = rankIdx(c, a, b, P, palette, undefined, k);
  const tw = top.map((_, i) => P.topWeights[i] ?? 0);
  const twSum = tw.reduce((s, x) => s + x, 0) || 1;
  const parents = a === b ? [a] : [a, b];
  const parentMass = Math.min(0.95, Math.max(0, P.parentP) * 2);
  const mixMass = 1 - parentMass;

  const acc = new Map();
  const add = (i, p, extra) => {
    const e = acc.get(i) || { color: palette[i].name, p: 0 };
    e.p += p;
    Object.assign(e, extra);
    acc.set(i, e);
  };
  top.forEach((r, i) => add(r.index, (mixMass * tw[i]) / twSum, { rank: i + 1 }));
  for (const i of parents) add(i, parentMass / parents.length, { parent: true });

  const res = [...acc.values()].filter((r) => r.p > 0);
  const sum = res.reduce((s, x) => s + x.p, 0) || 1;
  for (const r of res) r.p /= sum;
  res.sort((x, y) => y.p - x.p || (x.rank ?? 99) - (y.rank ?? 99));
  return res;
}

// ---------- fitting ----------

/** Observed "obtainable" colors of an observation (the game's top-3 slots), parents excluded for foals. */
export function observedTop(o) {
  const res = (o.results || []).filter(Boolean);
  if (!res.length) return [];
  const isPar = (x) => norm(x) === norm(o.p1) || norm(x) === norm(o.p2);
  if (o.source === "legacy") {
    // legacy rows: [tool-ordered non-parents..., parents]; if a parent comes first the row is in true tool order
    return isPar(res[0]) ? res.slice(0, 3) : res.filter((x) => !isPar(x)).slice(0, 3);
  }
  if (o.source === "foal" || res.length === 1) return res.filter((x) => !isPar(x)).slice(0, 1);
  return res.slice(0, 3); // tool: shown in game order
}

/** Tool rows that list all 5 ranked outcomes (parents appended after them are dropped). */
function observedFive(o) {
  if (o.source !== "tool") return [];
  const res = (o.results || []).filter(Boolean);
  return res.length >= 5 ? res.slice(0, 5) : [];
}

/**
 * Score params on observations.
 *  - top3: share of observed obtainable colors that land in the predicted top 3
 *  - top5: for full tool rows, share of the observed 5 that land in the predicted 5
 *  - score: weighted combination used by fit() (tool rows count `o.weight ?? 5` times)
 */
export function evaluate(observations, palette, p = params) {
  const P = { ...params, ...p };
  const c = prep(palette);
  const ex = new Set((P.nonBreedable || []).map(norm));
  let hits = 0, total = 0, h5 = 0, t5 = 0, wsum = 0, wtot = 0;
  for (const o of observations || []) {
    const a = lookup(c, o.p1);
    const b = lookup(c, o.p2);
    if (a < 0 || b < 0) continue;
    const want = observedTop(o).map((x) => lookup(c, x)).filter((i) => i >= 0);
    const five = observedFive(o).map((x) => lookup(c, x)).filter((i) => i >= 0);
    if (!want.length && !five.length) continue;
    const ranked = rankIdx(c, a, b, P, palette, ex, Math.max(3, P.k));
    const top3 = new Set(ranked.slice(0, 3).map((r) => r.index));
    const top5 = new Set(ranked.slice(0, P.k).map((r) => r.index));
    const w = o.source === "tool" ? o.weight ?? 5 : 1;
    for (const i of want) {
      total++;
      wtot += w;
      if (top3.has(i)) (hits++, (wsum += w));
    }
    for (const i of five) {
      t5++;
      wtot += w;
      if (top5.has(i)) (h5++, (wsum += w));
    }
  }
  return { hits, total, rate: total ? hits / total : 0, top5: t5 ? h5 / t5 : 0, top5Hits: h5, top5Total: t5, score: wtot ? wsum / wtot : 0 };
}

/**
 * Refit params from observations. With mix "oklab" the color rule is fixed and only parentP is refit.
 * Older mixes: (coordinate search over p, alpha, q, wR, wB with wG fixed at 3; parentP from foals).
 * Doesn't call setParams: the caller decides.
 * @param {ColorObservation[]} observations
 * @param {Color[]} palette
 * @returns {ModelParams & {score:number}}
 */
export function fit(observations, palette, opts = {}) {
  const start = cloneParams({ ...params, ...(opts.params || {}) });
  const obs = (observations || []).filter((o) => o && o.p1 && o.p2 && o.results?.length);
  if (!obs.length || !palette?.length) return start;

  // Any color actually seen as a result is breedable.
  const seen = new Set();
  for (const o of obs) for (const x of [...observedTop(o), ...observedFive(o)]) seen.add(norm(x));
  start.nonBreedable = start.nonBreedable.filter((n) => !seen.has(norm(n)));

  let best = start;
  let bestScore = evaluate(obs, palette, best).score;
  const steps = start.mix === "oklab" ? [] : [
    ["p", 0.05, 0.1, 1.2],
    ["alpha", 0.1, 0, 1],
    ["sat", 0.1, -0.5, 1.5],
    ["pv", 0.05, 0.1, 1.2],
    ["q", 0.05, 0.3, 1.3],
    ["wR", 0.25, 0.1, 6],
    ["wB", 0.25, 0.1, 6],
  ];
  const get = (P, key) => (key === "wR" ? P.w[0] : key === "wB" ? P.w[2] : P[key] ?? 0);
  const set = (P, key, v) => {
    const Q = cloneParams(P);
    if (key === "wR") Q.w[0] = v;
    else if (key === "wB") Q.w[2] = v;
    else Q[key] = v;
    return Q;
  };
  for (let iter = 0; iter < (opts.iterations ?? 3); iter++) {
    let improved = false;
    for (const [key, step, lo, hi] of steps) {
      if (key === "alpha" && best.mix !== "blend") continue;
      for (const s of [-2, -1, 1, 2]) {
        const v = Math.round((get(best, key) + s * step) * 1000) / 1000;
        if (v < lo || v > hi) continue;
        const cand = set(best, key, v);
        const sc = evaluate(obs, palette, cand).score;
        if (sc > bestScore + 1e-9) {
          best = cand;
          bestScore = sc;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  // parentP: share of real foals that copied a parent color (needs a handful of real foals).
  const foals = obs.filter((o) => o.source === "foal" && o.results.length === 1 && !o.origin);
  if (foals.length >= 10) {
    const copies = foals.filter((o) => norm(o.results[0]) === norm(o.p1) || norm(o.results[0]) === norm(o.p2)).length;
    best.parentP = Math.min(0.4, Math.max(0.02, (copies + 1) / (foals.length + 2) / 2));
  }
  best.score = bestScore;
  return best;
}
