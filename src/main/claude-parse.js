// Screenshot -> ParseResult via the local `claude -p` CLI.
// Pure Node (no Electron imports) so it can be exercised from a plain script:
//   node src/main/claude-parse.js test/fixtures/stable-horse.png horse
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFile } = require("child_process");

const DATA_DIR = path.join(__dirname, "..", "data");

// Mirrors BODY_PARTS in src/core/schema.js (ESM; duplicated here so this file stays sync/CommonJS).
// main.js asserts at startup that the two lists agree.
const BODY_PARTS = ["Coat Top", "Coat Bottom", "Hair", "Hoof", "Nose", "Sock", "Keratin", "Paint", "Pattern"];
const MODES = ["horse", "target", "colorTool"];
const DEFAULT_TIMEOUT_MS = 90_000;

// ---------- reference data ----------
let _ref = null;
function loadReference(dataDir = DATA_DIR) {
  if (_ref && _ref.dataDir === dataDir) return _ref;
  const palette = [];
  try {
    for (const line of fs.readFileSync(path.join(dataDir, "colors.csv"), "utf-8").split(/\r?\n/)) {
      const m = line.trim().match(/^"?(#[0-9A-Fa-f]{6})\s*\((\d+),\s*(\d+),\s*(\d+)\)"?\s*,\s*(.+)$/);
      if (m) palette.push({ name: m[5].trim(), hex: m[1].toUpperCase(), rgb: [+m[2], +m[3], +m[4]] });
    }
  } catch (e) {
    console.warn("[claude-parse] colors.csv unreadable:", e.message);
  }
  let traits = [];
  try {
    const t = JSON.parse(fs.readFileSync(path.join(dataDir, "traits.json"), "utf-8"));
    traits = Object.values(t).flat().map((x) => (typeof x === "string" ? x : x.name)).filter(Boolean);
  } catch (e) {
    console.warn("[claude-parse] traits.json unreadable:", e.message);
  }
  _ref = { dataDir, palette, traits: [...new Set(traits)] };
  return _ref;
}

// ---------- fuzzy matching ----------
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
function lev(a, b) {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
/** @returns {{value:string, exact:boolean}|null} */
function fuzzyMatch(input, candidates) {
  const n = norm(input);
  if (!n) return null;
  let best = null;
  let bestD = Infinity;
  for (const c of candidates) {
    const cn = norm(c);
    if (cn === n) return { value: c, exact: true };
    const d = lev(n, cn);
    if (d < bestD) { bestD = d; best = c; }
  }
  // allow ~1 typo per 4 chars, at most 3
  const maxD = Math.min(3, Math.max(1, Math.floor(n.length / 4)));
  return best && bestD <= maxD ? { value: best, exact: false } : null;
}
function hexToRgb(hex) {
  const m = String(hex || "").match(/#?([0-9a-f]{6})/i);
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function nearestColor(palette, rgb) {
  let best = null;
  let bd = Infinity;
  for (const c of palette) {
    const d = (c.rgb[0] - rgb[0]) ** 2 + (c.rgb[1] - rgb[1]) ** 2 + (c.rgb[2] - rgb[2]) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best ? { name: best.name, hex: best.hex, dist: Math.sqrt(bd) } : null;
}

// ---------- prompt ----------
function outputSchema() {
  const part = {
    type: "object",
    properties: {
      name: { type: "string", description: "color name exactly as printed, or empty string if not fully legible" },
      swatchHex: { type: "string", description: "approximate #RRGGBB of the swatch, or empty" },
      confidence: { type: "number" },
    },
    required: ["name", "swatchHex", "confidence"],
  };
  return {
    type: "object",
    properties: {
      name: { type: "string" },
      gender: { type: "string", enum: ["Mare", "Stallion", ""] },
      colors: { type: "object", properties: Object.fromEntries(BODY_PARTS.map((p) => [p, part])) },
      traits: {
        type: "array",
        items: { type: "object", properties: { name: { type: "string" }, confidence: { type: "number" } }, required: ["name", "confidence"] },
      },
      colorTool: {
        type: "object",
        properties: { p1: { type: "string" }, p2: { type: "string" }, results: { type: "array", items: { type: "string" } } },
      },
      confidence: { type: "object", description: "0..1 for name, gender, traitsComplete, colorTool" },
      notes: { type: "string" },
    },
    required: ["name", "gender", "colors", "traits", "confidence"],
  };
}

function buildPrompt(pngPath, mode, ref = loadReference()) {
  const colorList = ref.palette.map((c) => `${c.name} ${c.hex}`).join("; ");
  const common = `You are reading ONE screenshot of the Roblox game "Horse Life". Use the Read tool on exactly this file and nothing else:
${pngPath}

Return ONLY the structured JSON (no prose). Rules:
- Never guess. If text is cut off, scrolled out of view, blurred or hidden, return "" for that field and a low confidence. A partially visible word is NOT legible.
- Confidence is 0..1 per field (1 = text fully and clearly readable).
- Palette color names (name + hex) are: ${colorList}.
`;
  if (mode === "colorTool") {
    return `${common}
The screenshot shows the in-game COLOR TEST TOOL: two parent colors are entered and every possible offspring color is listed, ordered from most to least likely.
Fill colorTool.p1 and colorTool.p2 with the two parent color names and colorTool.results with ALL outcome color names in the exact on-screen order (top-left to bottom-right). Leave name/gender empty, colors {}, traits [].`;
  }
  return `${common}
The screenshot shows a horse info panel (${mode === "target" ? "the cosmetic-contest display/target horse" : "a horse in the player's stable or inspect panel"}).
- name: the horse's name shown in the panel title (for the stables view, the name next to the pencil icon). Use "" if the panel only says a generic word like "Horse".
- gender: "Mare" if a ♀ symbol belongs to this horse, "Stallion" for ♂, else "". In the stables view the selected horse is the card whose name matches the detail panel.
- colors: the COLORS section has 9 labelled slots in this order: ${BODY_PARTS.join(", ")}. Each slot has a small label (body part), a color swatch, and the color name. For each part return the color name exactly as printed (title case) only if fully legible; otherwise name "". ALWAYS give swatchHex (approximate swatch RGB) when the swatch is visible, even if the name is unreadable. Use the swatch only as a hint to disambiguate a legible name, never to invent one.
- traits: every trait tile in the TRAITS section (multi-line labels are one trait, e.g. "ZIG ZAG STRIPE MASK"). Eye colors appear as an eye icon with a color name (e.g. "Dark Green"). Valid trait names: ${ref.traits.join(", ")}. Use the closest valid name only when the printed text clearly corresponds to it. Ignore the trailing "?" badges.
- confidence.traitsComplete: lower it if the traits list appears scrolled/cut off (compare the count shown next to TRAITS with how many tiles you could read).`;
}

// ---------- validation ----------
const clamp01 = (n, d = 0.5) => (Number.isFinite(+n) ? Math.max(0, Math.min(1, +n)) : d);

function validate(obj, mode, raw = "", ref = loadReference()) {
  const out = { kind: MODES.includes(mode) ? mode : "horse", confidence: {}, raw };
  if (!obj || typeof obj !== "object") {
    out.error = "Claude returned no JSON";
    return out;
  }
  const paletteNames = ref.palette.map((c) => c.name);
  const conf = obj.confidence && typeof obj.confidence === "object" ? obj.confidence : {};

  if (out.kind === "colorTool") {
    const ct = obj.colorTool || {};
    const fix = (s, key) => {
      const m = fuzzyMatch(s, paletteNames);
      if (!m) return "";
      if (!m.exact) out.confidence[key] = 0.4;
      return m.value;
    };
    const results = [];
    (Array.isArray(ct.results) ? ct.results : []).forEach((r, i) => {
      const v = fix(r, `colorTool.results.${i}`);
      if (v && !results.includes(v)) results.push(v);
    });
    out.colorTool = { p1: fix(ct.p1, "colorTool.p1"), p2: fix(ct.p2, "colorTool.p2"), results };
    out.confidence.colorTool = Math.min(clamp01(conf.colorTool, 0.7), out.colorTool.p1 && out.colorTool.p2 ? 1 : 0.2);
    return out;
  }

  if (typeof obj.name === "string" && obj.name.trim()) {
    out.name = obj.name.trim();
    out.confidence.name = clamp01(conf.name, 0.8);
  }
  if (obj.gender === "Mare" || obj.gender === "Stallion") {
    out.gender = obj.gender;
    out.confidence.gender = clamp01(conf.gender, 0.8);
  }

  out.colors = {};
  out.colorHints = {}; // extension: swatch-based suggestion for slots whose name was unreadable
  for (const part of BODY_PARTS) {
    const c = (obj.colors || {})[part] || {};
    const rgb = hexToRgb(c.swatchHex);
    const m = fuzzyMatch(c.name, paletteNames);
    if (m) {
      out.colors[part] = m.value;
      let cf = clamp01(c.confidence, 0.8);
      if (!m.exact) cf = Math.min(cf, 0.5);
      // swatch disagrees strongly with the named palette color -> distrust
      const pc = ref.palette.find((p) => p.name === m.value);
      if (rgb && pc && Math.hypot(pc.rgb[0] - rgb[0], pc.rgb[1] - rgb[1], pc.rgb[2] - rgb[2]) > 120) cf = Math.min(cf, 0.4);
      out.confidence[`colors.${part}`] = cf;
    } else {
      out.colors[part] = "";
      out.confidence[`colors.${part}`] = 0;
      if (rgb) {
        const n = nearestColor(ref.palette, rgb);
        if (n) out.colorHints[part] = { swatchHex: c.swatchHex, nearest: n.name, readName: c.name || "" };
      }
    }
  }

  out.traits = [];
  out.unknownTraits = []; // extension: legible traits not in traits.json
  for (const t of Array.isArray(obj.traits) ? obj.traits : []) {
    const name = typeof t === "string" ? t : t?.name;
    const m = fuzzyMatch(name, ref.traits);
    if (m) {
      if (out.traits.includes(m.value)) continue;
      out.traits.push(m.value);
      out.confidence[`traits.${m.value}`] = m.exact ? clamp01(t?.confidence, 0.8) : Math.min(clamp01(t?.confidence, 0.8), 0.5);
    } else if (name) out.unknownTraits.push(String(name));
  }
  out.confidence.traitsComplete = clamp01(conf.traitsComplete, 0.7);
  if (obj.notes) out.notes = String(obj.notes);
  return out;
}

// ---------- claude binary ----------
function resolveClaude(settingsPath) {
  return new Promise((resolve) => {
    if (settingsPath && fs.existsSync(settingsPath)) return resolve(settingsPath);
    const fallback = () => {
      const local = path.join(os.homedir(), ".local", "bin", process.platform === "win32" ? "claude.exe" : "claude");
      resolve(fs.existsSync(local) ? local : null);
    };
    if (process.platform === "win32") {
      execFile("where", ["claude"], { timeout: 5000 }, (err, stdout) => {
        const p = !err && String(stdout).split(/\r?\n/).map((s) => s.trim()).find(Boolean);
        p ? resolve(p) : fallback();
      });
    } else {
      // GUI-launched apps on macOS don't inherit the shell PATH: ask a login shell.
      const shell = process.env.SHELL || "/bin/zsh";
      execFile(shell, ["-lc", "command -v claude"], { timeout: 5000 }, (err, stdout) => {
        const p = !err && String(stdout).trim().split("\n").pop();
        p && fs.existsSync(p) ? resolve(p) : fallback();
      });
    }
  });
}

// ---------- run ----------
/**
 * @param {string} pngPath absolute path
 * @param {"horse"|"target"|"colorTool"} mode
 * @param {{claudePath?:string, model?:string, timeoutMs?:number, signal?:AbortSignal}} opts
 * @returns {Promise<ParseResult>}
 */
async function parseCapture(pngPath, mode = "horse", opts = {}) {
  if (!MODES.includes(mode)) throw new Error(`Unknown parse mode "${mode}"`);
  pngPath = path.resolve(pngPath);
  if (!fs.existsSync(pngPath)) throw new Error(`Image not found: ${pngPath}`);
  const bin = await resolveClaude(opts.claudePath);
  if (!bin) throw new Error("Claude Code CLI not found. Install it (https://claude.com/claude-code) or set its path in Settings.");
  const ref = loadReference();
  const prompt = buildPrompt(pngPath, mode, ref);
  const args = [
    "-p",
    "--output-format", "json",
    "--model", opts.model || "sonnet",
    "--max-turns", "6",
    "--tools", "Read",
    "--allowedTools", "Read",
    "--permission-mode", "default",
    "--json-schema", JSON.stringify(outputSchema()),
    "--no-session-persistence",
    "--strict-mcp-config",
    "--disable-slash-commands",
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd: path.dirname(pngPath), // Read is scoped to the image's folder
      env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: "horse-life-auto" },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener?.("abort", onAbort);
      fn(v);
    };
    const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      finish(reject, new Error(`Claude timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    const onAbort = () => {
      child.kill("SIGTERM");
      finish(reject, Object.assign(new Error("Parse cancelled"), { cancelled: true }));
    };
    if (opts.signal) {
      if (opts.signal.aborted) return onAbort();
      opts.signal.addEventListener("abort", onAbort);
    }
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => finish(reject, new Error(`Could not start claude: ${e.message}`)));
    child.on("close", (code) => {
      if (done) return;
      let env;
      try {
        env = JSON.parse(stdout);
      } catch {
        return finish(reject, new Error(`claude exited ${code}: ${(stderr || stdout).slice(0, 500)}`));
      }
      if (env.is_error) return finish(reject, new Error(`claude error: ${String(env.result || env.subtype).slice(0, 500)}`));
      let obj = env.structured_output;
      const raw = typeof env.result === "string" ? env.result : JSON.stringify(obj ?? "");
      if (!obj) {
        const m = raw.match(/\{[\s\S]*\}/);
        try { obj = m && JSON.parse(m[0]); } catch { obj = null; }
      }
      const result = validate(obj, mode, raw, ref);
      result.costUsd = env.total_cost_usd;
      finish(resolve, result);
    });
    child.stdin.end(prompt);
  });
}

module.exports = { BODY_PARTS, buildPrompt, outputSchema, validate, fuzzyMatch, nearestColor, loadReference, resolveClaude, parseCapture };

if (require.main === module) {
  const [img, mode = "horse"] = process.argv.slice(2);
  parseCapture(img, mode, { model: process.env.CLAUDE_MODEL })
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
