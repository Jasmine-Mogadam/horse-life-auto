// Test-only palette loader (src/core/palette.js is owned by another agent).
import { readFileSync } from "node:fs";

export function parsePaletteCSV(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^"?(#[0-9A-Fa-f]{6})\s*\((\d+),\s*(\d+),\s*(\d+)\)"?\s*,\s*(.+?)\s*$/);
    if (m) out.push({ name: m[5], hex: m[1].toUpperCase(), rgb: [+m[2], +m[3], +m[4]] });
  }
  return out;
}

export function loadTestPalette() {
  return parsePaletteCSV(readFileSync(new URL("../../src/data/colors.csv", import.meta.url), "utf8"));
}

export function loadTestTraits() {
  return JSON.parse(readFileSync(new URL("../../src/data/traits.json", import.meta.url), "utf8"));
}
