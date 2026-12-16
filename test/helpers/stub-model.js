// Stub color model (until src/core/color-model.js lands):
// nearest palette color to the RGB mean of the parents gets most of the mass,
// each parent color gets ~10%. Same signature as the real predict().
const byName = new WeakMap();
function index(palette) {
  let m = byName.get(palette);
  if (!m) {
    m = new Map(palette.map((c) => [c.name.trim().toLowerCase(), c]));
    byName.set(palette, m);
  }
  return m;
}

export function nearestColor(palette, [r, g, b]) {
  let best = null, bd = Infinity;
  for (const c of palette) {
    const d = (c.rgb[0] - r) ** 2 + (c.rgb[1] - g) ** 2 + (c.rgb[2] - b) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export function predict(p1, p2, palette) {
  const m = index(palette);
  const a = m.get(String(p1).trim().toLowerCase());
  const b = m.get(String(p2).trim().toLowerCase());
  if (!a || !b) return [];
  const mid = nearestColor(palette, [0, 1, 2].map((i) => (a.rgb[i] + b.rgb[i]) / 2));
  const mass = new Map();
  const add = (c, p) => mass.set(c.name, (mass.get(c.name) || 0) + p);
  add(mid, 0.8);
  add(a, 0.1);
  add(b, 0.1);
  return [...mass].map(([color, p]) => ({ color, p })).sort((x, y) => y.p - x.p);
}
