// Layout math for the 3D color map pop-up. Pure ES module, no DOM.
// Axes are L / a / b of the same OKLab variant the breeding model uses, at one shared scale,
// so distance in the cloud is the distance the model ranks by.
import { rawOklab } from "./color-model.js";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Palette colors placed relative to the target color (target = 0,0,0).
 * +x redder, +y lighter, +z bluer (so a view from above has yellow at the top).
 */
export function mapPoints(palette, targetName) {
  const t = palette.find((c) => norm(c.name) === norm(targetName));
  if (!t) return [];
  const [tL, ta, tb] = rawOklab(t.rgb);
  return palette.map((c) => {
    const [L, a, b] = rawOklab(c.rgb);
    return { name: c.name, hex: c.hex, lab: [L, a, b], x: a - ta, y: L - tL, z: tb - b };
  });
}

/** Camera distance in LAB units. Every color is closer than this to every other one. */
const CAMERA = 2.8;

/** Turn a point by yaw / pitch (radians). Returns screen-plane x, y (up) and s, the perspective size factor (bigger = nearer). */
export function project(p, yaw, pitch) {
  const x = p.x * Math.cos(yaw) + p.z * Math.sin(yaw);
  const z = p.z * Math.cos(yaw) - p.x * Math.sin(yaw);
  const y = p.y * Math.cos(pitch) - z * Math.sin(pitch);
  const depth = p.y * Math.sin(pitch) + z * Math.cos(pitch);
  const s = CAMERA / (CAMERA - depth);
  return { x: x * s, y: y * s, s };
}

/** Straight-line distance between two map points. */
export const dist3 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);

/** Active horses grouped by their color for one body part. unknown = horses with no usable color there. */
export function groupHorses(horses, part, palette) {
  const byKey = new Map(palette.map((c) => [norm(c.name), c.name]));
  const groups = new Map();
  const unknown = [];
  for (const x of horses || []) {
    if (x.status === "sold") continue;
    const color = byKey.get(norm(x.colors?.[part]));
    if (!color) unknown.push(x);
    else if (groups.has(color)) groups.get(color).horses.push(x);
    else groups.set(color, { color, horses: [x] });
  }
  return { groups: [...groups.values()], unknown };
}

/** Can some horse in one group breed with some horse in the other? */
export function canBreed(g1, g2) {
  const has = (g, stallion) => g.horses.some((x) => (x.gender === "Stallion") === stallion);
  return (has(g1, true) && has(g2, false)) || (has(g1, false) && has(g2, true));
}

/** Largest scale (px per unit) that keeps every point in a w x h view centered on 0,0. */
export function fitScale(points, w, h, pad = 24) {
  const hw = Math.max(10, w / 2 - pad), hh = Math.max(10, h / 2 - pad);
  let k = Infinity;
  for (const p of points) {
    if (p.x) k = Math.min(k, hw / Math.abs(p.x));
    if (p.y) k = Math.min(k, hh / Math.abs(p.y));
  }
  return Number.isFinite(k) ? k : 1000;
}

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Place labels next to their dots without covering dots or each other where possible.
 * items: {x, y, r, w, h} in px, most important first. avoid: boxes of on-screen controls. Returns [{x, y, far}] (top-left corner).
 */
export function placeLabels(items, W, H, avoid = []) {
  const dots = items.map((i) => ({ x: i.x - i.r, y: i.y - i.r, w: 2 * i.r, h: 2 * i.r }));
  const placed = [];
  return items.map((it) => {
    let best = null;
    search: for (const gap of [4, 16, 30, 46, 64, 84]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1], [0.7, -0.7], [0.7, 0.7], [-0.7, -0.7], [-0.7, 0.7]]) {
        const d = it.r + gap;
        const x = it.x + dx * d + (dx > 0 ? 0 : dx < 0 ? -it.w : -it.w / 2);
        const y = it.y + dy * d + (dy > 0 ? 0 : dy < 0 ? -it.h : -it.h / 2);
        const box = { x: Math.min(Math.max(x, 2), W - it.w - 2), y: Math.min(Math.max(y, 2), H - it.h - 2), w: it.w, h: it.h };
        let cost = gap / 10;
        for (const o of avoid) cost += 4 * overlap(box, o);
        for (const o of [...dots, ...placed]) cost += overlap(box, o);
        if (!best || cost < best.cost) best = { ...box, cost, far: gap > 4 };
        if (cost <= gap / 10) break search;
      }
    }
    placed.push(best);
    return { x: best.x, y: best.y, far: best.far };
  });
}
