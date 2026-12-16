// Breeding engine: scoring, progress, pair recommendations, missing items, releasable horses.
// Pure functions. No I/O: the color model (`predict`), the palette and the traits catalogue
// are injected through the `opts` argument.
//
// ── ASSUMPTIONS ────────────────────────────────────────────────────────────────────────────
// A1  Contest accuracy is modelled as  percent = 100 · (color hits + trait hits) / (set target
//     colors + target traits). A color hit = horse.colors[part] equals target.colors[part]
//     (case/space-insensitive). Unset target parts are "don't care" and are not counted.
// A2  The real contest probably gives partial credit for near colors, so scoreHorse also
//     reports `closeness`: same denominator, but each color part earns
//     max(0, 1 − ΔE/CLOSE_DE_MAX) where ΔE is the OKLab distance ×100 (≈1 JND ≈ 2).
//     Traits stay 0/1. Needs opts.palette; without it closeness == percent.
// A3  Colors are inherited per body part and independently across parts:
//     child[part] ~ predict(mare[part], stallion[part], palette). If either parent's color for a
//     part is unknown, P(hit on that part) is taken as 0.
// A4  Traits: P(child has t) = 1 − Π_{parents having t} (1 − inheritChance(t)) (0 if no parent
//     has t; i.e. mutations are ignored). Traits are independent across categories.
//     For mutually exclusive categories (eyes, mane, tail: one per horse) the raw values of
//     all parental traits in that category are divided by max(1, Σ raw), so they sum ≤ 1.
//     Unknown trait names use inheritChance 0.5 and are treated as non-exclusive.
// A5  Hits of different items are independent, so the foal's hit count is Poisson-binomial.
// A6  Only status==="active" horses count anywhere; pairs are Mare × Stallion.
// A7  missing() paths ignore gender/ownership of intermediate foals: each step crosses the
//     previous step's child color with a color some active horse already has on that part.
//
// ── RANKING (recommendPairs) ───────────────────────────────────────────────────────────────
//   N         = number of target items (set colors + traits)
//   best      = hit count of the current best active horse
//   gain      = 100/N · E[max(0, X − best)]        X = foal hit count (Poisson-binomial)
//   unlockVal = 100/N · Σ_{items no owned horse has} P(foal hits item)
//   score     = gain + W_UNLOCK·unlockVal + W_EXPECTED·expectedPercent
//   with W_UNLOCK = 2 (unlocks are otherwise unreachable), W_EXPECTED = 0.1 (tie-breaker that
//   prefers generally on-target foals, useful as future parents).
// ───────────────────────────────────────────────────────────────────────────────────────────

import { BODY_PARTS } from "./schema.js";
import { indexTraits, traitKey, EXCLUSIVE_CATEGORIES, DEFAULT_INHERIT_CHANCE } from "./traits.js";

export const CLOSE_DE_MAX = 20;
export const W_UNLOCK = 2;
export const W_EXPECTED = 0.1;
export const UNLOCK_MIN_P = 0.02; // "non-trivial" probability for an unlock
export const TOP_PAIRS_FOR_KEEP = 20;

const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const isActive = (h) => (h.status ?? "active") === "active";
const activeHorses = (state) => (state?.horses || []).filter(isActive);

function targetParts(target) {
  return BODY_PARTS.filter((p) => norm(target?.colors?.[p]));
}
function targetTraits(target) {
  return (target?.traits || []).filter((t) => norm(t));
}

// ── color distance (OKLab) ─────────────────────────────────────────────────────────────────
const labCache = new WeakMap();
function srgbToLinear(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
export function rgbToOklab([r, g, b]) {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function paletteLab(palette) {
  if (!palette) return null;
  let m = labCache.get(palette);
  if (!m) {
    m = new Map();
    for (const c of palette) if (c?.rgb) m.set(norm(c.name), rgbToOklab(c.rgb));
    labCache.set(palette, m);
  }
  return m;
}
/** OKLab ΔE ×100 between two palette color names; null if either is unknown. */
export function deltaE(a, b, palette) {
  if (norm(a) === norm(b) && norm(a)) return 0;
  const m = paletteLab(palette);
  const A = m?.get(norm(a)), B = m?.get(norm(b));
  if (!A || !B) return null;
  return 100 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

// ── scoring ────────────────────────────────────────────────────────────────────────────────
function hitSets(horse, target) {
  const colorHits = [], colorMisses = [], traitHits = [], traitMisses = [];
  for (const p of targetParts(target)) {
    (norm(horse?.colors?.[p]) === norm(target.colors[p]) ? colorHits : colorMisses).push(p);
  }
  const have = new Set((horse?.traits || []).map(traitKey));
  for (const t of targetTraits(target)) (have.has(traitKey(t)) ? traitHits : traitMisses).push(t);
  return { colorHits, colorMisses, traitHits, traitMisses };
}

/**
 * scoreHorse(horse, target, {palette}?) →
 *   {percent, colorHits:part[], colorMisses:part[], traitHits, traitMisses, closeness, partDeltaE:{[part]:number|null}}
 */
export function scoreHorse(horse, target, opts = {}) {
  const r = hitSets(horse, target);
  const n = r.colorHits.length + r.colorMisses.length + r.traitHits.length + r.traitMisses.length;
  const hits = r.colorHits.length + r.traitHits.length;
  const percent = n ? (100 * hits) / n : 0;
  const partDeltaE = {};
  let credit = r.traitHits.length;
  for (const p of r.colorHits) { partDeltaE[p] = 0; credit += 1; }
  for (const p of r.colorMisses) {
    const d = opts.palette ? deltaE(horse?.colors?.[p], target.colors[p], opts.palette) : null;
    partDeltaE[p] = d;
    if (d != null) credit += Math.max(0, 1 - d / CLOSE_DE_MAX);
  }
  const closeness = n ? (100 * credit) / n : 0;
  return { percent, ...r, closeness, partDeltaE };
}

function bestOf(horses, target, opts) {
  let best = null;
  for (const h of horses) {
    const s = scoreHorse(h, target, opts);
    if (!best || s.percent > best.s.percent || (s.percent === best.s.percent && s.closeness > best.s.closeness)) {
      best = { h, s };
    }
  }
  return best;
}

/**
 * progress(state, target, {palette}?) →
 *   {percent, closeness, bestHorseId,
 *    parts:{[part]:{have, bestHorseId, closest:{name, deltaE}|null}},
 *    traits:{[t]:{have, horseIds}}}
 */
export function progress(state, target, opts = {}) {
  const horses = activeHorses(state);
  const best = bestOf(horses, target, opts);
  const parts = {};
  for (const p of targetParts(target)) {
    const want = target.colors[p];
    let closest = null, closestId = null;
    for (const h of horses) {
      const c = h.colors?.[p];
      if (!norm(c)) continue;
      const d = norm(c) === norm(want) ? 0 : deltaE(c, want, opts.palette);
      if (d == null) continue;
      if (!closest || d < closest.deltaE) { closest = { name: c, deltaE: d }; closestId = h.id; }
    }
    const holder = horses.find((h) => norm(h.colors?.[p]) === norm(want));
    parts[p] = { have: !!holder, bestHorseId: holder?.id ?? closestId, closest };
  }
  const traits = {};
  for (const t of targetTraits(target)) {
    const ids = horses.filter((h) => (h.traits || []).some((x) => traitKey(x) === traitKey(t))).map((h) => h.id);
    traits[t] = { have: ids.length > 0, horseIds: ids };
  }
  return {
    percent: best?.s.percent ?? 0,
    closeness: best?.s.closeness ?? 0,
    bestHorseId: best?.h.id ?? null,
    parts,
    traits,
  };
}

// ── inheritance helpers ────────────────────────────────────────────────────────────────────
function makePredictor(predict, palette) {
  const memo = new Map();
  return (a, b) => {
    const k = norm(a) + "\u0000" + norm(b);
    let d = memo.get(k);
    if (!d) {
      d = predict(a, b, palette) || [];
      memo.set(k, d);
    }
    return d;
  };
}
function massOf(dist, color) {
  const c = norm(color);
  let p = 0;
  for (const e of dist) if (norm(e.color) === c) p += e.p;
  return p;
}

/** Per-trait probabilities for a child of horses a and b over the given trait names (A4). */
export function childTraitProbs(a, b, traitNames, traitsData) {
  const { byKey } = indexTraits(traitsData);
  const info = (t) => byKey.get(traitKey(t)) || { name: t, category: null, inheritChance: DEFAULT_INHERIT_CHANCE };
  const raw = (t, parents) => {
    const k = traitKey(t);
    let q = 1, any = false;
    for (const h of parents) if (h.traitKeys.has(k)) { q *= 1 - info(t).inheritChance; any = true; }
    return any ? 1 - q : 0;
  };
  const pa = { traitKeys: a.traitKeys || new Set((a.traits || []).map(traitKey)), traits: a.traits || [] };
  const pb = { traitKeys: b.traitKeys || new Set((b.traits || []).map(traitKey)), traits: b.traits || [] };
  const out = {};
  for (const t of traitNames) {
    const ti = info(t);
    let p = raw(t, [pa, pb]);
    if (p > 0 && ti.category && EXCLUSIVE_CATEGORIES.has(ti.category)) {
      let sum = 0;
      const seen = new Set();
      for (const x of [...pa.traits, ...pb.traits]) {
        const xi = byKey.get(traitKey(x));
        if (!xi || xi.category !== ti.category || seen.has(traitKey(x))) continue;
        seen.add(traitKey(x));
        sum += raw(x, [pa, pb]);
      }
      if (sum > 1) p /= sum;
    }
    out[t] = p;
  }
  return out;
}

/** Poisson-binomial: E[max(0, X − k)] for X = Σ Bernoulli(p_i). */
function expectedExcess(ps, k) {
  let dist = new Float64Array(ps.length + 1);
  dist[0] = 1;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p <= 0) continue;
    for (let j = i + 1; j >= 1; j--) dist[j] = dist[j] * (1 - p) + dist[j - 1] * p;
    dist[0] *= 1 - p;
  }
  let e = 0;
  for (let j = k + 1; j < dist.length; j++) e += (j - k) * dist[j];
  return e;
}

/**
 * recommendPairs(state, target, {limit=5, predict, palette, traits}) → Pair[] sorted by score desc.
 * Pair = {mareId, stallionId, score, expectedPercent, gain, pNewHit, unlocks, perPart, perTrait}
 */
export function recommendPairs(state, target, opts = {}) {
  const { limit = 5, predict, palette, traits: traitsData } = opts;
  if (typeof predict !== "function") throw new Error("recommendPairs: opts.predict is required");
  const all = rankAllPairs(state, target, { predict, palette, traitsData });
  return all.ranked.slice(0, limit).map((r) => {
    const perPart = {};
    for (const p of all.parts) {
      const a = r.mare.colors?.[p], b = r.stallion.colors?.[p];
      perPart[p] = norm(a) && norm(b) ? all.pred(a, b).slice(0, 6) : [];
    }
    return {
      mareId: r.mare.id,
      stallionId: r.stallion.id,
      score: r.score,
      expectedPercent: r.expectedPercent,
      gain: r.gain,
      pNewHit: r.pNewHit,
      unlocks: r.unlocks,
      perPart,
      perTrait: childTraitProbs(r.mare, r.stallion, all.traitList, traitsData),
    };
  });
}

function rankAllPairs(state, target, { predict, palette, traitsData }) {
  const horses = activeHorses(state).map((h) => ({ ...h, traitKeys: new Set((h.traits || []).map(traitKey)) }));
  const mares = horses.filter((h) => h.gender === "Mare");
  const stallions = horses.filter((h) => h.gender === "Stallion");
  const parts = targetParts(target);
  const traitList = targetTraits(target);
  const N = parts.length + traitList.length;
  const pred = makePredictor(predict, palette);
  if (!N) return { ranked: [], parts, traitList, pred };

  const best = bestOf(horses, target, {});
  const bestHits = best ? new Set([...best.s.colorHits, ...best.s.traitHits]) : new Set();
  const bestCount = bestHits.size;
  // items nobody owns → unlock candidates
  const owned = new Set();
  for (const p of parts) if (horses.some((h) => norm(h.colors?.[p]) === norm(target.colors[p]))) owned.add(p);
  for (const t of traitList) if (horses.some((h) => h.traitKeys.has(traitKey(t)))) owned.add(t);
  const items = [...parts, ...traitList];
  const notInBest = items.map((it) => !bestHits.has(it));
  const isUnlock = items.map((it) => !owned.has(it));
  const ps = new Float64Array(N);

  const ranked = [];
  for (const mare of mares) {
    for (const stallion of stallions) {
      let i = 0;
      for (const p of parts) {
        const a = mare.colors?.[p], b = stallion.colors?.[p];
        ps[i++] = norm(a) && norm(b) ? massOf(pred(a, b), target.colors[p]) : 0;
      }
      const tp = childTraitProbs(mare, stallion, traitList, traitsData);
      for (const t of traitList) ps[i++] = tp[t];

      let sum = 0, qNone = 1, unlockSum = 0;
      const unlocks = [];
      for (let j = 0; j < N; j++) {
        sum += ps[j];
        if (notInBest[j]) qNone *= 1 - ps[j];
        if (isUnlock[j] && ps[j] >= UNLOCK_MIN_P) { unlocks.push(items[j]); unlockSum += ps[j]; }
      }
      const expectedPercent = (100 * sum) / N;
      const gain = (100 * expectedExcess(ps, bestCount)) / N;
      const unlockVal = (100 * unlockSum) / N;
      ranked.push({
        mare, stallion, expectedPercent, gain,
        pNewHit: 1 - qNone,
        unlocks,
        score: gain + W_UNLOCK * unlockVal + W_EXPECTED * expectedPercent,
      });
    }
  }
  ranked.sort((x, y) => y.score - x.score);
  return { ranked, parts, traitList, pred };
}

// ── missing ────────────────────────────────────────────────────────────────────────────────
export const PATH_MIN_P = 0.01;   // ignore intermediate outcomes below this
export const PATH_BEAM = 12;      // intermediates kept per depth

/**
 * missing(state, target, {predict, palette, maxDepth=3, maxPaths=3}) →
 *   {colors:[{part, color, paths:Path[]}], traits:string[]}
 * Path = {p, steps:[{p1, p2, child, p}]}; p = product of step probabilities, sorted desc.
 */
export function missing(state, target, opts = {}) {
  const { predict, palette, maxDepth = 3, maxPaths = 3 } = opts;
  const horses = activeHorses(state);
  const pred = predict ? makePredictor(predict, palette) : null;
  const colors = [];
  for (const part of targetParts(target)) {
    const want = target.colors[part];
    const ownedMap = new Map();
    for (const h of horses) if (norm(h.colors?.[part])) ownedMap.set(norm(h.colors[part]), h.colors[part]);
    if (ownedMap.has(norm(want))) continue;
    const paths = pred ? findPaths([...ownedMap.values()], want, pred, maxDepth, maxPaths) : [];
    colors.push({ part, color: want, paths });
  }
  const traits = targetTraits(target).filter(
    (t) => !horses.some((h) => (h.traits || []).some((x) => traitKey(x) === traitKey(t)))
  );
  return { colors, traits };
}

function findPaths(owned, want, pred, maxDepth, maxPaths) {
  const found = [];
  const wantK = norm(want);
  // frontier: {color, p, steps}. Depth 1 starts from every owned pair (incl. self-cross).
  let frontier = [];
  const bestInter = new Map();
  for (let i = 0; i < owned.length; i++) {
    for (let j = i; j < owned.length; j++) {
      for (const e of pred(owned[i], owned[j])) {
        const step = { p1: owned[i], p2: owned[j], child: e.color, p: e.p };
        if (norm(e.color) === wantK) found.push({ p: e.p, steps: [step] });
        else if (e.p >= PATH_MIN_P) keepBest(bestInter, e.color, e.p, [step]);
      }
    }
  }
  const ownedK = new Set(owned.map(norm));
  for (let depth = 2; depth <= maxDepth; depth++) {
    frontier = [...bestInter.values()]
      .filter((f) => !ownedK.has(norm(f.color)))
      .sort((a, b) => b.p - a.p)
      .slice(0, PATH_BEAM);
    bestInter.clear();
    for (const f of frontier) {
      for (const o of owned) {
        for (const e of pred(f.color, o)) {
          // no loops: skip outcomes that revisit a color already produced on this path
          if (f.steps.some((st) => norm(st.child) === norm(e.color))) continue;
          const p = f.p * e.p;
          const steps = [...f.steps, { p1: f.color, p2: o, child: e.color, p: e.p }];
          if (norm(e.color) === wantK) found.push({ p, steps });
          else if (depth < maxDepth && e.p >= PATH_MIN_P) keepBest(bestInter, e.color, p, steps);
        }
      }
    }
  }
  found.sort((a, b) => b.p - a.p || a.steps.length - b.steps.length);
  return found.slice(0, maxPaths);
}
function keepBest(map, color, p, steps) {
  const k = norm(color);
  const cur = map.get(k);
  if (!cur || p > cur.p) map.set(k, { color, p, steps });
}

// ── releasable ─────────────────────────────────────────────────────────────────────────────
/**
 * releasable(state, targets, {predict, palette, traits}?) → horse ids safe to release.
 * A horse is kept if, for ANY target, it (a) is not dominated: no other active horse of the same
 * gender has a superset of its hits (identical hit sets: the older/first horse is kept), or
 * (b) appears in that target's top-20 pairs (only checked when opts.predict is given).
 * Dominated ⇒ it has no unique hit. With no targets nothing is releasable.
 */
export function releasable(state, targets, opts = {}) {
  const horses = activeHorses(state);
  const list = (Array.isArray(targets) ? targets : [targets]).filter(Boolean);
  if (!list.length) return [];
  const order = new Map(
    [...horses].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)).map((h, i) => [h.id, i])
  );
  const keep = new Set();
  for (const target of list) {
    const hits = new Map(horses.map((h) => {
      const s = scoreHorse(h, target);
      return [h.id, new Set([...s.colorHits, ...s.traitHits])];
    }));
    for (const h of horses) {
      const H = hits.get(h.id);
      const dominated = horses.some((g) => {
        if (g.id === h.id || g.gender !== h.gender) return false;
        const G = hits.get(g.id);
        for (const x of H) if (!G.has(x)) return false;
        return G.size > H.size || order.get(g.id) < order.get(h.id);
      });
      if (!dominated) keep.add(h.id);
    }
    if (typeof opts.predict === "function") {
      const { ranked } = rankAllPairs(state, target, { predict: opts.predict, palette: opts.palette, traitsData: opts.traits });
      for (const r of ranked.slice(0, TOP_PAIRS_FOR_KEEP)) { keep.add(r.mare.id); keep.add(r.stallion.id); }
    }
  }
  return horses.filter((h) => !keep.has(h.id)).map((h) => h.id);
}
