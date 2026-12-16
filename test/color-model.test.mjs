import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPalette, parsePaletteCSV, findColor, nearestColor } from "../src/core/palette.js";
import { predict, evaluate, fit, rankColors, toolList, setParams, getParams, DEFAULT_PARAMS, observedTop } from "../src/core/color-model.js";

const palette = await loadPalette();
const observations = JSON.parse(fs.readFileSync(new URL("../research/observations.json", import.meta.url), "utf8"));
const legacy = JSON.parse(fs.readFileSync(new URL("../src/data/color-combos.json", import.meta.url), "utf8")).map((c) => ({
  p1: c.parent1,
  p2: c.parent2,
  results: c.results,
  source: "legacy",
  at: 0,
}));
const isBatch = (o) => String(o.origin || "").startsWith("batch-");
const ordered = observations.filter((o) => o.ordered && !isBatch(o));
const batch1 = observations.filter((o) => o.origin === "batch-01");
const batch2 = observations.filter((o) => o.origin === "batch-02");
const batch3 = observations.filter((o) => o.origin === "batch-03");
const batches = observations.filter(isBatch);
const sheetUpdated = observations.filter((o) => !o.ordered && !o.outdated);

test("palette: 447 colors in Color Predict order, parsed correctly", () => {
  assert.equal(palette.length, 447);
  assert.equal(palette[0].name, "Cipheris");
  assert.deepEqual(palette[0].rgb, [68, 70, 87]);
  assert.equal(palette[0].hex, "#444657");
  assert.equal(palette.at(-1).name, "Black");
  assert.equal(new Set(palette.map((c) => c.name)).size, palette.length);
  assert.deepEqual(parsePaletteCSV('"#0A0B0C (10, 11, 12)",Foo\n\n"#FFFFFF (255, 255, 255)",Bar'), [
    { name: "Foo", hex: "#0A0B0C", rgb: [10, 11, 12], index: 0 },
    { name: "Bar", hex: "#FFFFFF", rgb: [255, 255, 255], index: 1 },
  ]);
});

test("palette: findColor is case/space-insensitive and fuzzy", () => {
  assert.equal(findColor(palette, "butterfly pea")?.name, "ButterflyPea");
  assert.equal(findColor(palette, "Mahogany")?.name, "Mahogony");
  assert.equal(findColor(palette, "Carib6ean")?.name, "Caribbean");
  assert.equal(findColor(palette, "Butterfly")?.name, "ButterflyPea");
  assert.equal(findColor(palette, "zzzzzzzzzz"), null);
  assert.equal(nearestColor(palette, [184, 41, 10]).name, "Burn");
});

test("predict: distribution sorted, sums to 1, parents included with flat chance", () => {
  for (const [a, b] of [["Ruby", "Veil"], ["Burn", "Burn"], ["Cyan", "Canopy"], ["Ghost", "Black"]]) {
    const d = predict(a, b, palette);
    assert.ok(d.length >= 3);
    assert.ok(Math.abs(d.reduce((s, x) => s + x.p, 0) - 1) < 1e-9);
    for (let i = 1; i < d.length; i++) assert.ok(d[i - 1].p >= d[i].p);
    assert.ok(d.some((x) => x.color === a) && d.some((x) => x.color === b));
  }
  const burn = predict("Burn", "Burn", palette);
  assert.equal(burn[0].color, "Burn");
  assert.ok(burn.filter((x) => x.rank >= 4).every((x) => x.p < 0.05), "ranks 4-5 must be rare");
  const pp = predict("Ruby", "Veil", palette, { params: { parentP: 0.2 } });
  assert.ok(Math.abs(pp.find((x) => x.color === "Veil").p - 0.2) < 1e-9);
  assert.deepEqual(predict("Nope", "Ruby", palette), [{ color: "Ruby", p: 1, parent: true }]);
});

test("model reproduces the wiki screenshots' most likely result", () => {
  // Nebula+ButterflyPea -> Violet, Aetherion, Celestial ; Bubblegum+Buttermilk -> Pearl, Pink, Tulip
  assert.equal(predict("Nebula", "ButterflyPea", palette)[0].color, "Violet");
  // ranks 2-3 are a near-tie (Pink vs Tulip); check rank 1 and the top-3 set
  const bb = rankColors("Bubblegum", "Buttermilk", palette).slice(0, 3).map((r) => r.color);
  assert.equal(bb[0], "Pearl");
  assert.deepEqual([...bb].sort(), ["Pearl", "Pink", "Tulip"]);
});

function slotScore(rows) {
  let s5 = 0, s3 = 0;
  for (const o of rows) {
    const t = toolList(o.p1, o.p2, palette);
    assert.equal(t.length, 5);
    s5 += o.results.filter((x) => t.includes(x)).length;
    s3 += o.results.slice(0, 3).filter((x) => t.slice(0, 3).includes(x)).length;
  }
  return { s5, s3 };
}

test("in-game tool batches 01-03 (32 pairs x 5 ranked outcomes)", () => {
  assert.equal(batch1.length, 12);
  assert.equal(batch2.length, 10);
  assert.equal(batch3.length, 10);
  const { s5, s3 } = slotScore(batches);
  assert.ok(s5 >= 110, `observed in predicted 5: ${s5}/160`);
  assert.ok(s3 >= 62, `top-3 set hits: ${s3}/96`);
  // the mix is symmetric (batch-03: Navy + Evergreen == Evergreen + Navy)
  assert.deepEqual(toolList("Navy", "Evergreen", palette), toolList("Evergreen", "Navy", palette));
  // identical parents: parent is rank 1 and the 5-color set is (mostly) reproduced
  for (const o of batches.filter((x) => x.p1 === x.p2)) {
    const t = toolList(o.p1, o.p1, palette);
    assert.equal(t[0], o.p1);
    assert.ok(o.results.filter((x) => t.includes(x)).length >= 3, `${o.p1}+${o.p1}: ${t}`);
  }
  // distinct parents are ordinary ranking candidates (Surf + Canopy -> Surf, Canopy, ...)
  const sc = toolList("Surf", "Canopy", palette);
  assert.ok(sc.slice(0, 2).includes("Surf") && sc.slice(0, 2).includes("Canopy"));
  // every color seen as a tool result is breedable
  for (const o of batches) for (const n of o.results) assert.ok(!getParams().nonBreedable.includes(n), n);
});

test("quad model: all four tool batches, mauve vs grey, and the old blend rule as a floor", () => {
  const batch4 = observations.filter((o) => o.origin === "batch-04");
  assert.equal(batch4.length, 11);
  const { s5, s3 } = slotScore(batches);
  assert.ok(s5 >= 180, `observed in predicted 5 (batches 1-4): ${s5}/215`);
  assert.ok(s3 >= 100, `top-3 set hits (batches 1-4): ${s3}/129`);
  // the mauve rows go mauve and the grey rows stay grey
  for (const [a, b] of [["Cyan", "Ruby"], ["Sun", "Iris"], ["Butter", "Iris"]])
    assert.ok(toolList(a, b, palette).slice(0, 3).includes("Thistle") || toolList(a, b, palette).slice(0, 3).includes("Violet"), `${a}+${b}`);
  for (const [a, b] of [["Iris", "Lime"], ["Sun", "Navy"]]) {
    const t = toolList(a, b, palette);
    assert.ok(["Algae", "Pewter", "Ash"].every((x) => t.includes(x)), `${a}+${b}: ${t}`);
  }
  // the quad rule must beat the previous shipped rule on the tool rows
  const old = { mix: "blend", p: 0.35, alpha: 0.2, pv: 0.25, q: 0.75 };
  let o5 = 0;
  for (const o of batches) {
    const t = toolList(o.p1, o.p2, palette, { params: old });
    o5 += o.results.filter((x) => t.includes(x)).length;
  }
  assert.ok(s5 > o5 + 15, `quad ${s5} vs blend ${o5}`);
  // symmetric
  assert.deepEqual(toolList("Cyan", "Ruby", palette), toolList("Ruby", "Cyan", palette));
});

test("model beats the plain RGB-mean baseline on every data set", () => {
  const rgb = { mix: "pow", p: 1, q: 1, w: [1, 1, 1], nonBreedable: [] };
  for (const [name, set, floor] of [["ordered (legacy+wiki)", ordered, 0.72], ["sheet updated", sheetUpdated, 0.68]]) {
    const m = evaluate(set, palette);
    const base = evaluate(set, palette, rgb);
    assert.ok(m.rate >= floor, `${name}: top-3 hit ${m.rate.toFixed(3)} < ${floor}`);
    assert.ok(m.rate > base.rate + 0.1, `${name}: ${m.rate.toFixed(3)} vs baseline ${base.rate.toFixed(3)}`);
  }
});

test("legacy combos: most observed results are in the predicted top 3", () => {
  let hit = 0;
  let total = 0;
  for (const o of legacy) {
    const top = new Set(rankColors(o.p1, o.p2, palette).slice(0, 3).map((r) => r.color));
    for (const x of observedTop(o)) {
      total++;
      if (top.has(x)) hit++;
    }
  }
  assert.ok(total >= 25);
  assert.ok(hit / total >= 0.7, `legacy hit rate ${hit}/${total}`);
});

test("fit: returns valid params that score at least as well as its start; setParams round-trips", () => {
  const set = [...ordered, ...batches];
  const before = evaluate(set, palette).score;
  const p = fit(set, palette, { iterations: 1 });
  assert.ok(p.score >= before - 1e-9);
  assert.equal(p.w.length, 3);
  setParams({ parentP: 0.25 });
  assert.equal(getParams().parentP, 0.25);
  setParams(DEFAULT_PARAMS);
  assert.equal(getParams().parentP, DEFAULT_PARAMS.parentP);
});
