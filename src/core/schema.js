// Shared data contracts for Horse Life Auto v2.
// Every module (UI, engine, color model, Electron shell) codes against this file.
// Pure ES module, no DOM / Node APIs, so it runs in renderer, main (via dynamic import) and tests.

export const SCHEMA_VERSION = 2;

// Order matches the in-game "COLORS" panel (left→right, top→bottom).
export const BODY_PARTS = [
  "Coat Top",
  "Coat Bottom",
  "Hair",
  "Hoof",
  "Nose",
  "Sock",
  "Keratin",
  "Paint",
  "Pattern",
];

// Trait categories, keyed as in src/data/traits.json (after the "patterm" -> "pattern" fix).
export const TRAIT_CATEGORIES = ["eyes", "paint", "pattern", "cosmetics", "mane", "tail"];

// Display order of trait categories, matching the in-game TRAITS panel.
export const TRAIT_DISPLAY_ORDER = ["pattern", "paint", "cosmetics", "tail", "mane", "eyes"];

export const GENDERS = ["Mare", "Stallion"];

/**
 * @typedef {Object} Horse
 * @property {string} id            uuid
 * @property {string} name
 * @property {"Mare"|"Stallion"} gender
 * @property {string=} size         optional, not scored in cosmetic contests
 * @property {Object<string,string>} colors   BODY_PARTS key -> palette color name ("" / missing = unknown)
 * @property {string[]} traits      trait names exactly as in traits.json (e.g. "Shaggy Mane", "Dark Green")
 * @property {"active"|"sold"} status
 * @property {string=} notes
 * @property {string=} parentIds    optional "idA,idB" when bred in-app
 * @property {number} createdAt     epoch ms
 *
 * @typedef {Object} Target
 * @property {string} id
 * @property {string} name          e.g. "Winter Contest"
 * @property {Object<string,string>} colors   BODY_PARTS key -> color name (missing = don't care)
 * @property {string[]} traits
 * @property {number=} endsAt       optional contest end, epoch ms
 *
 * @typedef {Object} ColorObservation   one row from the in-game color test tool or a real foal
 * @property {string} p1
 * @property {string} p2
 * @property {string[]} results     ordered most→least likely (tool) or [childColor] (foal)
 * @property {"tool"|"foal"|"legacy"} source
 * @property {number} at
 *
 * @typedef {Object} AppState
 * @property {number} version       SCHEMA_VERSION
 * @property {Horse[]} horses
 * @property {Target[]} targets
 * @property {string|null} activeTargetId
 * @property {ColorObservation[]} observations
 * @property {{p1Id:string,p2Id:string,childId:string,at:number}[]} foals
 * @property {{id:string,startedAt:number,durationMs:number}|null} breedingNow  pinned pair timer, id = "p1Id|p2Id"
 * @property {Object} settings      { hotkeys, overlay: {dock, opacity, clickThrough}, ... }
 */

/**
 * @typedef {Object} Color      palette entry from colors.csv
 * @property {string} name
 * @property {string} hex       "#RRGGBB"
 * @property {[number,number,number]} rgb
 */

export function uid() {
  return (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));
}

export function emptyColors() {
  return Object.fromEntries(BODY_PARTS.map((p) => [p, ""]));
}

export function newHorse(partial = {}) {
  return {
    id: uid(),
    name: "New Horse",
    gender: "Mare",
    colors: emptyColors(),
    traits: [],
    status: "active",
    createdAt: Date.now(),
    ...partial,
    colors: { ...emptyColors(), ...(partial.colors || {}) },
  };
}

export function newTarget(partial = {}) {
  return {
    id: uid(),
    name: "New Target",
    traits: [],
    ...partial,
    colors: { ...emptyColors(), ...(partial.colors || {}) },
  };
}

export function emptyState() {
  return {
    version: SCHEMA_VERSION,
    horses: [],
    targets: [],
    activeTargetId: null,
    observations: [],
    foals: [],
    breedingNow: null,
    settings: {},
  };
}

/**
 * Migrate v1 data (horse-info.json + color-combos.json) into AppState.
 * v1 horse-info: { target:{name,size,gender,traits:[..],bodyColors:{..}}, breeding:[{name,size,gender,traits:{t:bool},bodyColors}] }
 * v1 combos: [{parent1,parent2,results:[...]}]
 */
export function migrate(raw, legacyCombos = []) {
  if (raw && raw.version === SCHEMA_VERSION) return raw;
  const s = emptyState();
  if (raw?.target) {
    const t = newTarget({
      name: raw.target.name || "Target",
      colors: raw.target.bodyColors || {},
      traits: Array.isArray(raw.target.traits) ? raw.target.traits : [],
    });
    s.targets.push(t);
    s.activeTargetId = t.id;
  }
  for (const h of raw?.breeding || []) {
    s.horses.push(
      newHorse({
        name: h.name,
        size: h.size,
        gender: h.gender === "Male" || h.gender === "Stallion" ? "Stallion" : "Mare",
        colors: h.bodyColors || {},
        traits: Array.isArray(h.traits)
          ? h.traits
          : Object.entries(h.traits || {}).filter(([, v]) => v).map(([k]) => k),
      })
    );
  }
  for (const c of legacyCombos || []) {
    s.observations.push({ p1: c.parent1, p2: c.parent2, results: c.results, source: "legacy", at: 0 });
  }
  return s;
}
