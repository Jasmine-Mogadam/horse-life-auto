// Color-breeding model (per body part). Pure ES module, no I/O: browser + Node 22.
//
// What the in-game Color Predict tool shows (batch-01, research/batch-01-results.md):
//   exactly 5 ranked outcomes, then the two parents. With identical parents the parent is rank 1.
//   Players only ever get ranks 1-3 in practice; ranks 4-5 are "statistically impossible"; parents have a flat chance.
//
// Current best model, mix "quad" (research/cloud-log.md, research/cloud_final.py):
//   1. Mix point, computed in the metric's own space u = x^Q (Q = mixQ = 0.7, per channel):
//        u, v = parents^Q;  d = u - v
//        t_c^Q = (u_c + v_c) / 2 + sum_k K[k][c] * f_k,   f = (dR^2, dG^2, dB^2, dR*dG, dG*dB, dR*dB)
//      That is the mean in x^0.7 space plus a second-order, cross-channel term that depends only on how the
//      parents differ. K is fitted by least squares to the inferred mix points (tool rows + sheet pairs).
//      The diagonal terms act like a dark-biased power mean. The main cross terms (dR*dG on R, dG*dB on B) push
//      R/B up and G down when G moves against R or B. That is why Cyan+Ruby, Sun+Iris and Butter+Iris land
//      on mauve, while Iris+Lime and Sun+Navy (G moving with R, and darker) stay grey.
//      Leave-one-batch-out CV on the 46 tool rows: 191/230 slots in the predicted 5, 109/138 top-3 set.
//      The previous "blend" model scored about 73% / 70%. This is an empirical fit, not the game's literal code.
//   2. Rank every palette color by a weighted distance in x^q space (q = 0.7, weights R 1, G 3, B 1).
//      LP check (research/cloud_metric_lp.py): this metric has an exact mix point for 40 of the 46 tool rows in
//      order (43 as a set), clearly better than any other metric tried.
//      Parents are ordinary candidates in the ranking (batch-02: Surf + Canopy ranks both parents 1-2).
//   3. Ranks 1..k (k = 5) get topWeights (heavily concentrated on 1-3); each parent gets a flat parentP.
// The older rules are still available: mix "blend" (0.8 x power mean + 0.2 x HSV vector point) and "pow".

/** @typedef {import("./schema.js").Color} Color */
/** @typedef {import("./schema.js").ColorObservation} ColorObservation */

/**
 * @typedef {Object} ModelParams
 * @property {"quad"|"pow"|"blend"} mix  mixing rule ("quad" = x^mixQ mean + quadratic difference term K)
 * @property {number} [mixQ]      exponent of the space the "quad" rule mixes in
 * @property {number[][]} [K]     "quad" coefficients: 6 rows (dR^2, dG^2, dB^2, dRdG, dGdB, dRdB) x 3 cols (R, G, B)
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
  mix: "quad",
  mixQ: 0.7,
  // research/cloud_final.py (tool rows w=5, sheet-updated w=2, sheet-outdated w=0.5; ridge 1e-2)
  K: [
    [-0.000226078, 0.000337469, -0.000173239],
    [0.000501078, -0.00151307, 0.00137373],
    [0.000289324, 0.000391126, -0.000712873],
    [-0.00348348, -0.000846193, 0.000768846],
    [0.000819873, -0.000671546, -0.00234929],
    [-0.00172956, -0.000223881, -0.00104035],
  ],
  // parameters of the older "blend" / "pow" rules (unused by "quad")
  p: 0.35,
  alpha: 0.2,
  sgain: 1,
  pv: 0.25,
  sat: 0,
  q: 0.7,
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
  return {
    ...p,
    w: [...p.w],
    topWeights: [...p.topWeights],
    nonBreedable: [...(p.nonBreedable || [])],
    K: (p.K || DEFAULT_PARAMS.K).map((r) => [...r]),
  };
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
    c = { byName, rgb, hsv, pow: new Map() };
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
  if (P.mix === "quad") return quadMix(c, a, b, P);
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

/** "quad" rule: mean in x^Q space plus a quadratic form of the parents' difference (see the header). */
function quadMix(c, a, b, P) {
  const Q = P.mixQ ?? 0.7;
  const K = P.K || DEFAULT_PARAMS.K;
  const u = [0, 1, 2].map((ch) => c.rgb[a * 3 + ch] ** Q);
  const v = [0, 1, 2].map((ch) => c.rgb[b * 3 + ch] ** Q);
  const d = u.map((x, ch) => x - v[ch]);
  const f = [d[0] * d[0], d[1] * d[1], d[2] * d[2], d[0] * d[1], d[1] * d[2], d[0] * d[2]];
  const lo = 0.5 ** Q;
  const hi = 255 ** Q;
  return [0, 1, 2].map((ch) => {
    let t = (u[ch] + v[ch]) / 2;
    for (let k = 0; k < 6; k++) t += K[k][ch] * f[k];
    return Math.min(hi, Math.max(lo, t)) ** (1 / Q);
  });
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

function rankIdx(c, a, b, P, palette, excludedSet) {
  const t = mixTarget(c, a, b, P);
  const tq = t.map((v) => v ** P.q);
  const X = powTable(c, P.q);
  const ex = excludedSet || new Set((P.nonBreedable || []).map(norm));
  const out = [];
  for (let i = 0; i < palette.length; i++) {
    if (i !== a && i !== b && ex.size && ex.has(norm(palette[i].name))) continue;
    const d =
      P.w[0] * (X[i * 3] - tq[0]) ** 2 + P.w[1] * (X[i * 3 + 1] - tq[1]) ** 2 + P.w[2] * (X[i * 3 + 2] - tq[2]) ** 2;
    out.push({ color: palette[i].name, index: i, d });
  }
  out.sort((x, y) => x.d - y.d || x.index - y.index);
  return out;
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
  const ranked = rankIdx(c, a, b, P, palette);
  const k = Math.max(1, P.k | 0);
  const top = ranked.slice(0, k);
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
    const ranked = rankIdx(c, a, b, P, palette, ex);
    // Sheet (foal) rows list the top 3 and usually leave the parents out, so parents are removed from the
    // ranking before taking the first 3 (coordinator's protocol, research/cloud-log.md).
    const pool = o.source === "foal" ? ranked.filter((r) => r.index !== a && r.index !== b) : ranked;
    const top3 = new Set(pool.slice(0, 3).map((r) => r.index));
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
 * Refit params from observations (coordinate search over p, alpha, q, wR, wB with wG fixed at 3; parentP from foals).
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
  const steps = [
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
