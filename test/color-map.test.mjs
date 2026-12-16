import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPalette } from "../src/core/palette.js";
import { rankColors } from "../src/core/color-model.js";
import { mapPoints, groupHorses, canBreed, fitScale, placeLabels, project, dist3 } from "../src/core/color-map.js";

const palette = await loadPalette();
const horse = (name, gender, hair, status = "active") => ({ id: name, name, gender, status, colors: { Hair: hair, Nose: "Ruby" } });

test("mapPoints: every color, target at the center, axes point the right way", () => {
  const pts = mapPoints(palette, "Ash");
  const at = (n) => pts.find((p) => p.name === n);
  assert.equal(pts.length, palette.length);
  assert.ok(dist3(at("Ash"), { x: 0, y: 0, z: 0 }) < 1e-12);
  assert.ok(at("Ruby").x > 0 && at("Lime").x < 0);
  assert.ok(at("Ghost").y > 0 && at("Onyx").y < 0);
  assert.ok(at("Sun").z < 0 && at("Iris").z > 0);
  assert.deepEqual(mapPoints(palette, "Nope"), []);
});

test("distance from halfway on the map gives the model's own ranking", () => {
  const pts = mapPoints(palette, "Mist");
  const [a, b] = ["Wood", "Eclipse"].map((n) => pts.find((p) => p.name === n));
  const half = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  const order = [...pts].sort((p, q) => dist3(p, half) - dist3(q, half)).slice(0, 8).map((p) => p.name);
  assert.deepEqual(order, rankColors("Wood", "Eclipse", palette).slice(0, 8).map((r) => r.color));
  assert.equal(order[0], "Dust");
});

test("project: front, above and near/far", () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const light = { x: 0, y: 0.1, z: 0 }, red = { x: 0.1, y: 0, z: 0 }, yellow = { x: 0, y: 0, z: -0.1 };
  assert.ok(project(light, 0, 0).y > 0 && near(project(light, 0, 0).x, 0));
  assert.ok(project(red, 0, 0).x > 0);
  assert.ok(project(yellow, 0, Math.PI / 2).y > 0); // from above: yellow is up
  assert.ok(project(light, 0, Math.PI / 2).s > 1 && project(yellow, 0, 0).s < 1);
});

test("groupHorses: uses only the asked body part, merges same colors, skips sold", () => {
  const { groups, unknown } = groupHorses([horse("A", "Mare", "Tide"), horse("B", "Stallion", "tide"), horse("C", "Mare", "Sea"), horse("D", "Mare", ""), horse("E", "Mare", "Sea", "sold")], "Hair", palette);
  assert.deepEqual(groups.map((g) => [g.color, g.horses.map((x) => x.name)]), [["Tide", ["A", "B"]], ["Sea", ["C"]]]);
  assert.deepEqual(unknown.map((x) => x.name), ["D"]);
  assert.ok(canBreed(groups[0], groups[1]));
  assert.ok(!canBreed(groups[1], { horses: [horse("F", "Mare", "Ash")] }));
});

test("fitScale keeps every point in view", () => {
  const pts = mapPoints(palette, "Strawberry").map((p) => project(p, -0.5, 0.35));
  const k = fitScale(pts, 360, 400, 20);
  assert.ok(pts.every((p) => Math.abs(p.x * k) <= 160.001 && Math.abs(p.y * k) <= 180.001));
});

test("placeLabels: stays in view and avoids overlaps when there is room", () => {
  const items = [[200, 200], [206, 204], [10, 10], [395, 390]].map(([x, y]) => ({ x, y, r: 8, w: 70, h: 16 }));
  const out = placeLabels(items, 400, 400);
  for (const o of out) assert.ok(o.x >= 0 && o.y >= 0 && o.x + 70 <= 400 && o.y + 16 <= 400);
  for (let i = 0; i < out.length; i++)
    for (let j = 0; j < i; j++) assert.ok(Math.abs(out[i].x - out[j].x) >= 70 || Math.abs(out[i].y - out[j].y) >= 16);
});
