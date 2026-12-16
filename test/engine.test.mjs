import { test } from "node:test";
import assert from "node:assert/strict";
import { BODY_PARTS, newHorse, newTarget, emptyState } from "../src/core/schema.js";
import { scoreHorse, progress, recommendPairs, missing, releasable, childTraitProbs, deltaE } from "../src/core/engine.js";
import { loadTraits, setTraits, traitCategory, inheritChance, allTraitNames, fuzzyTrait } from "../src/core/traits.js";
import { loadTestPalette, loadTestTraits } from "./helpers/palette.mjs";
import { predict } from "./helpers/stub-model.js";

const palette = loadTestPalette();
const traits = loadTestTraits();
setTraits(traits);

// Target from the contest screenshot (test/fixtures/target-horse.png).
const target = newTarget({
  id: "t1",
  name: "Contest",
  colors: { "Coat Top": "Zest", "Coat Bottom": "Strawberry", Hair: "Tide", Hoof: "Mist", Nose: "Rhubarb", Sock: "Forest" },
  traits: [
    "Zig Zag Stripe Mask", "Back Patch", "Belly Dapple", "Head Diamond", "Broken Stripe Paint", "Front Body Paint",
    "Layered Hoof Fur", "Short Ankle Fur", "Ankle Fur", "Short Beard", "Short Chop Tail", "Shaggy Mane", "Dark Green",
  ],
});

const C = (top, bottom, hair, hoof, nose, sock, keratin = "Bone", paint = "Snow", pattern = "Cream") => ({
  "Coat Top": top, "Coat Bottom": bottom, Hair: hair, Hoof: hoof, Nose: nose, Sock: sock, Keratin: keratin, Paint: paint, Pattern: pattern,
});
let t0 = 1000;
const H = (id, name, gender, colors, tr, extra = {}) => newHorse({ id, name, gender, colors, traits: tr, createdAt: t0++, ...extra });

const horses = [
  H("clover", "Clover", "Mare", C("Glowvine", "Strawberry", "Tide", "Steel", "Rhubarb", "Fern"),
    ["Dark Green", "Shaggy Mane", "Short Chop Tail", "Back Patch", "Broken Stripe Paint", "Ankle Fur"]),
  H("juniper", "Juniper", "Mare", C("Lime", "Salmon", "Sea", "Mist", "Cherry", "Forest"),
    ["Dark Brown", "Wavy Long Mane", "Short Chop Tail", "Zig Zag Stripe Mask", "Belly Dapple", "Layered Hoof Fur"]),
  H("pebble", "Pebble", "Mare", C("Chocolate", "Tan", "Bark", "Charcoal", "Cocoa", "Wood"), ["Tan Brown", "Basic Mane", "Medium Tail", "Freckling"]),
  H("maple", "Maple", "Mare", C("Chestnut", "Strawberry", "Tide", "Steel", "Pepper", "Spruce"),
    ["Brown", "Shaggy Mane", "Shaggy Tail", "Short Beard"]),
  H("willow", "Willow", "Mare", C("Avocado", "Scarlet", "Lagoon", "Mist", "Dragonfire", "Forest"),
    ["Dark Green", "Long Mane", "Short Chop Tail", "Front Body Paint", "Short Ankle Fur"]),
  H("dusty", "Dusty", "Mare", C("Mud", "Tan", "Bark", "Charcoal", "Cocoa", "Wood"), ["Tan Brown", "Basic Mane", "Medium Tail"]),
  H("thunder", "Thunder", "Stallion", C("Edamame", "Strawberry", "Tide", "Mist", "Rhubarb", "Spruce"),
    ["Dark Green", "Shaggy Mane", "Wavy Short Tail", "Back Patch", "Belly Dapple", "Front Body Paint", "Short Beard"]),
  H("ranger", "Ranger", "Stallion", C("Zucchini", "Tomato", "Surf", "Pewter", "Rhubarb", "Forest"),
    ["Olive Green", "Roached Mane", "Short Chop Tail", "Broken Stripe Paint", "Layered Hoof Fur", "Ankle Fur", "Zig Zag Stripe Mask"]),
  H("biscuit", "Biscuit", "Stallion", C("Caramel", "Tan", "Bark", "Charcoal", "Cocoa", "Wood"), ["Tan Brown", "Basic Mane", "Medium Tail"]),
  H("comet", "Comet", "Stallion", C("Radiation", "Watermelon", "Tide", "Cloud", "Cherry", "Fern"),
    ["Blue", "Fluffy Mane", "Short Chop Tail", "Short Ankle Fur", "Heart"]),
  H("sold", "Old Zest", "Stallion", C("Zest", "Strawberry", "Tide", "Mist", "Rhubarb", "Forest"),
    ["Dark Green", "Head Diamond"], { status: "sold" }),
  H("oat", "Oat", "Stallion", C("Oat", "Tan", "Bark", "Charcoal", "Cocoa", "Wood"), ["Brown", "Basic Mane", "Medium Tail"]),
];
const state = { ...emptyState(), horses, targets: [target], activeTargetId: "t1" };
const opts = { predict, palette, traits };

test("palette contains every target color + every fixture color", () => {
  const names = new Set(palette.map((c) => c.name));
  for (const c of Object.values(target.colors)) if (c) assert.ok(names.has(c), `target color ${c} missing from colors.csv`);
  for (const h of horses) for (const c of Object.values(h.colors)) assert.ok(names.has(c), `${h.name}: ${c} missing`);
});

test("traits.json uses 'pattern' and traits.js helpers work", async () => {
  assert.ok(traits.pattern && !traits.patterm);
  const loaded = await loadTraits();
  assert.ok(loaded.pattern);
  for (const t of target.traits) assert.ok(traitCategory(t), `unknown trait ${t}`);
  assert.equal(traitCategory("Dark Green"), "eyes");
  assert.equal(traitCategory("Head Diamond"), "pattern");
  assert.equal(inheritChance("Short Beard"), 0.35);
  assert.equal(inheritChance("Not A Trait"), 0.5);
  assert.ok(allTraitNames().includes("Shaggy Mane"));
  assert.equal(fuzzyTrait("shaggy mane"), "Shaggy Mane");
  assert.equal(fuzzyTrait("Zig Zag Strlpe Mask"), "Zig Zag Stripe Mask");
  assert.equal(fuzzyTrait("qqqq"), null);
});

test("scoreHorse counts hits and gives partial closeness", () => {
  const s = scoreHorse(horses[0], target, { palette }); // Clover
  assert.deepEqual(s.colorHits, ["Coat Bottom", "Hair", "Nose"]);
  assert.deepEqual(s.colorMisses, ["Coat Top", "Hoof", "Sock"]);
  assert.equal(s.traitHits.length, 6);
  assert.equal(s.percent, (100 * 9) / 19);
  assert.ok(s.closeness > s.percent && s.closeness <= 100);
  assert.ok(s.partDeltaE["Coat Top"] > 0 && s.partDeltaE["Coat Top"] < s.partDeltaE["Sock"] + 100);
  assert.equal(deltaE("Zest", "zest", palette), 0);
  assert.equal(scoreHorse(horses[0], target).closeness, s.percent); // no palette → no partial credit
});

test("progress ignores sold horses and reports per-item ownership", () => {
  const p = progress(state, target, { palette });
  assert.equal(p.bestHorseId, "thunder");
  assert.equal(p.parts["Coat Top"].have, false); // only the sold horse has Zest
  assert.ok(p.parts["Coat Top"].closest.deltaE > 0);
  assert.equal(p.parts.Hoof.have, true);
  assert.equal(p.traits["Head Diamond"].have, false);
  assert.deepEqual(p.traits["Dark Green"].horseIds.sort(), ["clover", "thunder", "willow"]);
});

test("trait probabilities: union formula + exclusive-category normalization", () => {
  const [clover, juniper] = horses;
  const thunder = horses.find((h) => h.id === "thunder");
  const a = childTraitProbs(clover, thunder, ["Dark Green", "Back Patch", "Short Beard", "Head Diamond"], traits);
  assert.ok(Math.abs(a["Dark Green"] - (1 - 0.65 * 0.65)) < 1e-9);
  assert.ok(Math.abs(a["Back Patch"] - 0.75) < 1e-9);
  assert.ok(Math.abs(a["Short Beard"] - 0.35) < 1e-9);
  assert.equal(a["Head Diamond"], 0);
  // Juniper: Dark Brown (0.75) × Thunder: Dark Green (0.35) → sum 1.1 > 1 → normalized
  const b = childTraitProbs(juniper, thunder, ["Dark Green"], traits);
  assert.ok(Math.abs(b["Dark Green"] - 0.35 / 1.1) < 1e-9);
});

test("recommendPairs ranks Mare × Stallion pairs with unlocks", () => {
  const pairs = recommendPairs(state, target, { ...opts, limit: 5 });
  assert.equal(pairs.length, 5);
  for (let i = 1; i < pairs.length; i++) assert.ok(pairs[i - 1].score >= pairs[i].score);
  const byId = new Map(horses.map((h) => [h.id, h]));
  for (const p of pairs) {
    assert.equal(byId.get(p.mareId).gender, "Mare");
    assert.equal(byId.get(p.stallionId).gender, "Stallion");
    assert.notEqual(p.stallionId, "sold");
    assert.ok(p.expectedPercent >= 0 && p.expectedPercent <= 100);
    assert.ok(p.pNewHit >= 0 && p.pNewHit <= 1);
    assert.ok(Array.isArray(p.perPart["Coat Top"]));
    assert.equal(Object.keys(p.perTrait).length, target.traits.length);
  }
  // Glowvine × Edamame → Zest (nobody active owns Zest Coat Top): top pair should unlock it.
  const top = pairs[0];
  assert.equal(top.mareId, "clover");
  assert.equal(top.stallionId, "thunder");
  assert.ok(top.unlocks.includes("Coat Top"));
  assert.ok(!top.unlocks.includes("Head Diamond"));
  const all = recommendPairs(state, target, { ...opts, limit: 1000 });
  assert.equal(all.length, 6 * 5); // 6 mares × 5 active stallions
  assert.ok(all.at(-1).score < top.score);
});

test("missing() finds Coat Top Zest paths and unowned traits", () => {
  const m = missing(state, target, opts);
  assert.deepEqual(m.traits, ["Head Diamond"]);
  assert.deepEqual(m.colors.map((c) => c.part), ["Coat Top"]);
  const { paths } = m.colors[0];
  assert.ok(paths.length >= 1 && paths.length <= 3);
  for (let i = 1; i < paths.length; i++) assert.ok(paths[i - 1].p >= paths[i].p);
  assert.equal(paths[0].steps.length, 1);
  assert.equal(paths[0].steps[0].child, "Zest");
  assert.ok(paths[0].p >= 0.5);
  for (const path of paths) assert.equal(path.steps.at(-1).child, "Zest");
});

test("missing() builds multi-step paths when no direct cross exists", () => {
  // Only Heather + Glowvine coat tops: no direct cross gives Zest, but Heather×Glowvine→Cabbage, Cabbage×Glowvine→Zest.
  const few = {
    ...emptyState(),
    horses: [
      H("a", "A", "Mare", C("Heather", "Tan", "Bark", "Charcoal", "Cocoa", "Wood"), []),
      H("b", "B", "Stallion", C("Glowvine", "Tan", "Bark", "Charcoal", "Cocoa", "Wood"), []),
    ],
  };
  const m = missing(few, target, opts);
  const zest = m.colors.find((c) => c.part === "Coat Top");
  assert.ok(zest.paths.length > 0, "expected at least one path to Zest");
  for (const path of zest.paths) {
    assert.ok(path.steps.length <= 3);
    assert.equal(path.steps.at(-1).child, "Zest");
    const prod = path.steps.reduce((x, s) => x * s.p, 1);
    assert.ok(Math.abs(prod - path.p) < 1e-12);
    const kids = path.steps.map((st) => st.child);
    assert.equal(new Set(kids).size, kids.length, "no loops");
  }
  // Intermediate color depends on the palette (which grows as colors.csv is updated), so only check shape.
  assert.ok(zest.paths[0].steps.length >= 2, "best path should need an intermediate step");
});

test("releasable() flags dominated horses not used by top pairs", () => {
  const ids = releasable(state, [target]);
  for (const keep of ["clover", "juniper", "willow", "maple", "thunder", "ranger", "comet"]) assert.ok(!ids.includes(keep), keep);
  assert.ok(!ids.includes("sold"));
  // Pebble / Dusty (mares) and Biscuit / Oat (stallions) hit nothing: dominated by any same-gender horse with hits.
  assert.deepEqual([...ids].sort(), ["biscuit", "dusty", "oat", "pebble"]);
  // Two identical horses: the older one is kept.
  const twins = { ...emptyState(), horses: [horses[0], { ...horses[0], id: "clover2", createdAt: 99999 }] };
  assert.deepEqual(releasable(twins, [target]), ["clover2"]);
  const withPairs = releasable(state, [target], opts);
  for (const id of withPairs) assert.ok(ids.includes(id));
  assert.deepEqual(releasable(state, []), []);
});

test("perf: 40 mares × 40 stallions × 9 parts < 100ms", () => {
  let seed = 42;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const names = palette.map((c) => c.name);
  const traitNames = allTraitNames();
  const big = [];
  for (let i = 0; i < 80; i++) {
    big.push(newHorse({
      id: "h" + i,
      gender: i < 40 ? "Mare" : "Stallion",
      colors: Object.fromEntries(BODY_PARTS.map((p) => [p, pick(names)])),
      traits: Array.from({ length: 6 }, () => pick(traitNames)),
    }));
  }
  const fullTarget = newTarget({
    colors: Object.fromEntries(BODY_PARTS.map((p) => [p, pick(names)])),
    traits: target.traits,
  });
  const s = { ...emptyState(), horses: big };
  const t = performance.now();
  const pairs = recommendPairs(s, fullTarget, { ...opts, limit: 5 });
  const ms = performance.now() - t;
  console.log(`# recommendPairs 40x40x9 (cold memo, stub model): ${ms.toFixed(1)}ms`);
  assert.equal(pairs.length, 5);
  assert.ok(ms < 100, `took ${ms}ms`);
});
