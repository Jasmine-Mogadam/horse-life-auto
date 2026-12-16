// Horse identity helpers. Names repeat (tiny name pool, renames), but a horse's gender, 9 body-part
// colors and traits never change after birth, so they form a stable fingerprint. Identity = horse.id.
// Pure: no DOM, no store (unit-tested in test/ui-fingerprint.test.mjs).
import { BODY_PARTS } from "../core/schema.js";
import { norm } from "./color-util.js";

const traitSet = (h) => [...new Set((h?.traits || []).map(norm).filter(Boolean))].sort();

/** "Mare|zest,strawberry,…(9)|backpatch,shaggymane" (case/space-insensitive, traits sorted). */
export function fingerprint(horse) {
  const g = norm(horse?.gender) === "stallion" ? "Stallion" : "Mare";
  const colors = BODY_PARTS.map((p) => norm(horse?.colors?.[p]));
  return `${g}|${colors.join(",")}|${traitSet(horse).join(",")}`;
}

/** True when every body-part color is known. */
export const hasAllColors = (horse) => BODY_PARTS.every((p) => !!norm(horse?.colors?.[p]));

/**
 * Existing horses consistent with a (possibly partial) capture.
 * probe: {gender, colors, traits}; known: {gender:boolean, parts:string[], traits:"exact"|"subset"|"ignore"}
 * Every known field must match. traits "exact" = same set, "subset" = probe traits ⊆ horse traits.
 */
export function matchCandidates(horses, probe, known = {}) {
  const parts = known.parts ?? BODY_PARTS.filter((p) => norm(probe?.colors?.[p]));
  const pt = traitSet(probe);
  const mode = known.traits ?? "exact";
  return (horses || []).filter((h) => {
    if (h.status === "sold") return false;
    if (known.gender !== false && norm(h.gender) !== norm(probe?.gender || "Mare")) return false;
    for (const p of parts) if (norm(h.colors?.[p]) !== norm(probe?.colors?.[p])) return false;
    if (mode === "ignore") return true;
    const ht = traitSet(h);
    if (mode === "exact") return ht.length === pt.length && ht.every((t, i) => t === pt[i]);
    return pt.every((t) => ht.includes(t));
  });
}

/**
 * Human label that stays unique when names collide: "Belle · Zest/Tide" (first two colors that
 * differ from same-named horses), else "Belle #2" by createdAt. Never exposes the id.
 */
export function displayName(horse, horses) {
  if (!horse) return "?";
  const name = horse.name || "Unnamed";
  const twins = (horses || []).filter((o) => o.id !== horse.id && norm(o.name || "Unnamed") === norm(name));
  if (!twins.length) return name;
  const distinct = [];
  for (const p of BODY_PARTS) {
    const c = horse.colors?.[p];
    if (c && twins.some((o) => norm(o.colors?.[p]) !== norm(c))) distinct.push(c);
    if (distinct.length === 2) break;
  }
  // only use colors if they actually separate this horse from every twin
  const sep = distinct.length && twins.every((o) => BODY_PARTS.some((p) => horse.colors?.[p] && distinct.includes(horse.colors[p]) && norm(o.colors?.[p]) !== norm(horse.colors[p])));
  if (sep) return `${name} · ${distinct.join("/")}`;
  const all = [horse, ...twins].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id)));
  return `${name} #${all.indexOf(horse) + 1}`;
}
