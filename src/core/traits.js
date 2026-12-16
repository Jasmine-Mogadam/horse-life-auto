// Trait catalogue helpers (src/data/traits.json).
// traits.json shape: { [category]: [{ name, inheritChance }] }, categories = TRAIT_CATEGORIES.
//
// loadTraits() is the only I/O: fetch("data/traits.json") in the renderer, fs in Node.
// All other helpers are synchronous and use the last loaded/registered data
// (call loadTraits() or setTraits(data) first; before that they fall back to an empty catalogue).
// Pure variants that take the data explicitly: indexTraits(data).

/** Categories where a horse carries exactly one trait (mutually exclusive). */
export const EXCLUSIVE_CATEGORIES = new Set(["eyes", "mane", "tail"]);

/** inheritChance used for names that are not in traits.json. */
export const DEFAULT_INHERIT_CHANCE = 0.5;

let current = null; // { data, byKey: Map<key, {name, category, inheritChance}> }
const indexCache = new WeakMap();

export const traitKey = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Build (and memoize) a lookup index for a traits.json object. Pure. */
export function indexTraits(data) {
  if (!data || typeof data !== "object") return { data: {}, byKey: new Map(), list: [] };
  let idx = indexCache.get(data);
  if (idx) return idx;
  const byKey = new Map();
  const list = [];
  for (const [rawCat, arr] of Object.entries(data)) {
    const category = rawCat === "patterm" ? "pattern" : rawCat; // tolerate the legacy typo
    for (const t of arr || []) {
      const entry = { name: t.name, category, inheritChance: Number(t.inheritChance ?? DEFAULT_INHERIT_CHANCE) };
      byKey.set(traitKey(t.name), entry);
      list.push(entry);
    }
  }
  idx = { data, byKey, list };
  indexCache.set(data, idx);
  return idx;
}

/** Register already-loaded traits data (e.g. in tests or when the store has it). */
export function setTraits(data) {
  current = indexTraits(data);
  return data;
}

/** Load traits.json (browser: fetch, Node: fs). Caches and returns the raw object. */
export async function loadTraits() {
  if (current?.list.length) return current.data;
  let data;
  const isNode = typeof process !== "undefined" && !!process.versions?.node && typeof window === "undefined";
  if (isNode) {
    const { readFile } = await import("node:fs/promises");
    data = JSON.parse(await readFile(new URL("../data/traits.json", import.meta.url), "utf8"));
  } else {
    const res = await fetch(new URL("../data/traits.json", import.meta.url));
    data = await res.json();
  }
  return setTraits(data);
}

const idx = (data) => (data ? indexTraits(data) : current || indexTraits(null));

/** Category ("eyes" | "paint" | "pattern" | "cosmetics" | "mane" | "tail") or null if unknown. */
export function traitCategory(name, data) {
  return idx(data).byKey.get(traitKey(name))?.category ?? null;
}

/** Per-parent chance of passing the trait on; DEFAULT_INHERIT_CHANCE if unknown. */
export function inheritChance(name, data) {
  return idx(data).byKey.get(traitKey(name))?.inheritChance ?? DEFAULT_INHERIT_CHANCE;
}

/** All trait names in file order. */
export function allTraitNames(data) {
  return idx(data).list.map((t) => t.name);
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * Canonical trait name for an OCR-ish / differently-cased input, or null.
 * Exact key match first, then the closest name within edit distance ≤ max(1, 25% of length).
 */
export function fuzzyTrait(name, data) {
  const { byKey, list } = idx(data);
  const k = traitKey(name);
  if (!k) return null;
  const exact = byKey.get(k);
  if (exact) return exact.name;
  let best = null, bestD = Infinity;
  for (const t of list) {
    const d = levenshtein(k, traitKey(t.name));
    if (d < bestD) { bestD = d; best = t.name; }
  }
  return bestD <= Math.max(1, Math.floor(k.length * 0.25)) ? best : null;
}
