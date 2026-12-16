import { test } from "node:test";
import assert from "node:assert/strict";
import { newHorse } from "../src/core/schema.js";
import { fingerprint, matchCandidates, displayName, hasAllColors } from "../src/ui/fingerprint.js";

const C = (...n) => Object.fromEntries(["Coat Top", "Coat Bottom", "Hair", "Hoof", "Nose", "Sock", "Keratin", "Paint", "Pattern"].map((p, i) => [p, n[i] || ""]));
const colorsA = C("Zest", "Strawberry", "Tide", "Mist", "Rhubarb", "Forest", "Rosa", "GreenTea", "Cacao");

test("fingerprint ignores name, case, spacing and trait order", () => {
  const a = newHorse({ name: "Belle", gender: "Mare", colors: colorsA, traits: ["Shaggy Mane", "Back Patch"] });
  const b = newHorse({ name: "Renamed", gender: "Mare", colors: { ...colorsA, Hair: "tide " }, traits: ["back patch", "Shaggy Mane"] });
  assert.equal(fingerprint(a), fingerprint(b));
  assert.ok(hasAllColors(a));
});

test("fingerprint differs on gender, any color, or traits", () => {
  const a = newHorse({ gender: "Mare", colors: colorsA, traits: ["Shaggy Mane"] });
  assert.notEqual(fingerprint(a), fingerprint({ ...a, gender: "Stallion" }));
  assert.notEqual(fingerprint(a), fingerprint({ ...a, colors: { ...colorsA, Sock: "Fern" } }));
  assert.notEqual(fingerprint(a), fingerprint({ ...a, traits: ["Shaggy Mane", "Heart"] }));
});

test("matchCandidates: partial capture matches on known fields only", () => {
  const a = newHorse({ name: "A", gender: "Mare", colors: colorsA, traits: ["Heart", "Neck Fur"] });
  const b = newHorse({ name: "B", gender: "Mare", colors: { ...colorsA, Sock: "Fern" }, traits: ["Heart"] });
  const probe = { gender: "Mare", colors: C("Zest", "Strawberry", "Tide"), traits: ["Heart"] };
  assert.deepEqual(matchCandidates([a, b], probe, { gender: true, traits: "subset" }).map((h) => h.name), ["A", "B"]);
  assert.deepEqual(matchCandidates([a, b], { ...probe, colors: { ...probe.colors, Sock: "Fern" } }, { gender: true, traits: "subset" }).map((h) => h.name), ["B"]);
  assert.deepEqual(matchCandidates([a, b], probe, { gender: true, traits: "exact" }).map((h) => h.name), ["B"]);
  assert.equal(matchCandidates([a, b], { ...probe, gender: "Stallion" }, { gender: true, traits: "ignore" }).length, 0);
});

test("displayName disambiguates colliding names, never shows ids", () => {
  const a = newHorse({ name: "Belle", colors: colorsA, createdAt: 1 });
  const b = newHorse({ name: "belle", colors: { ...colorsA, "Coat Top": "Sun", Hair: "Sea" }, createdAt: 2 });
  const c = newHorse({ name: "Solo", colors: colorsA });
  const all = [a, b, c];
  assert.equal(displayName(c, all), "Solo");
  assert.equal(displayName(a, all), "Belle · Zest/Tide");
  assert.equal(displayName(b, all), "belle · Sun/Sea");
  const twin = newHorse({ name: "Belle", colors: colorsA, createdAt: 3 });
  assert.equal(displayName(twin, [a, twin]), "Belle #2");
  for (const x of all) assert.ok(!displayName(x, all).includes(x.id));
});
