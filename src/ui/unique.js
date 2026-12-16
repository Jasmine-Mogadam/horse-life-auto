// "Sole holder" detection: horses that are the ONLY active horse with some target color or trait,
// for any target. Pure; memoized by app.js alongside the other derived data.
import { BODY_PARTS } from "../core/schema.js";
import { norm } from "./color-util.js";

/**
 * @returns {Map<string, {targetName:string, kind:"color"|"trait", item:string}[]>} horseId -> unique items
 */
export function uniqueHolders(state) {
  const out = new Map();
  const horses = (state?.horses || []).filter((x) => x.status !== "sold");
  const push = (id, entry) => {
    if (!out.has(id)) out.set(id, []);
    out.get(id).push(entry);
  };
  for (const t of state?.targets || []) {
    const targetName = t.name || "Target";
    for (const p of BODY_PARTS) {
      const want = norm(t.colors?.[p]);
      if (!want) continue;
      const holders = horses.filter((x) => norm(x.colors?.[p]) === want);
      if (holders.length === 1) push(holders[0].id, { targetName, kind: "color", item: `${p} ${t.colors[p]}` });
    }
    for (const tr of t.traits || []) {
      const k = norm(tr);
      const holders = horses.filter((x) => (x.traits || []).some((y) => norm(y) === k));
      if (holders.length === 1) push(holders[0].id, { targetName, kind: "trait", item: tr });
    }
  }
  return out;
}

/** "Only horse with: Shaggy Mane, Hair Tide (Winter Contest); …" */
export function uniqueText(items) {
  if (!items?.length) return "";
  const byTarget = new Map();
  for (const u of items) {
    if (!byTarget.has(u.targetName)) byTarget.set(u.targetName, []);
    byTarget.get(u.targetName).push(u.item);
  }
  return "Only horse with: " + [...byTarget].map(([t, list]) => `${list.join(", ")} (${t})`).join("; ");
}
