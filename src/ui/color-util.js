// Small color helpers used by the UI and the local stubs (no deps).

export const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function srgbToLinear(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function rgbToLab([r, g, b]) {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIE76 ΔE between two RGB triplets (good enough for UI hints). */
export function deltaE(a, b) {
  if (!a || !b) return Infinity;
  const A = rgbToLab(a), B = rgbToLab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

/** Readable text color on top of a swatch. */
export function inkFor(rgb) {
  if (!rgb) return "#fff";
  const [r, g, b] = rgb;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1b1230" : "#fff";
}

export function deltaLabel(d) {
  if (!isFinite(d)) return "";
  if (d < 1) return "exact";
  if (d < 5) return "very close";
  if (d < 12) return "close";
  if (d < 25) return "far";
  return "very far";
}
