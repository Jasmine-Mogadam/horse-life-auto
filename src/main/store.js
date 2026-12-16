// AppState persistence in userData/state.json (atomic writes + one backup),
// plus a small prefs file for main-process-only things (window bounds, chosen capture window).
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const { pathToFileURL } = require("url");
const { app } = require("electron");

const SRC_DIR = path.join(__dirname, "..");
const LEGACY_HORSES = path.join(SRC_DIR, "data", "horse-info.json");
const LEGACY_COMBOS = path.join(SRC_DIR, "data", "color-combos.json");

const userFile = (name) => path.join(app.getPath("userData"), name);
const statePath = () => userFile("state.json");
const backupPath = () => userFile("state.backup.json");
const prefsPath = () => userFile("window.json");

let _schema = null;
async function schema() {
  if (_schema) return _schema;
  const file = path.join(SRC_DIR, "core", "schema.js");
  const isModule = (pj) => {
    try {
      return JSON.parse(fs.readFileSync(pj, "utf-8")).type === "module";
    } catch {
      return false;
    }
  };
  if (isModule(path.join(SRC_DIR, "core", "package.json")) || isModule(path.join(SRC_DIR, "..", "package.json"))) {
    _schema = await import(pathToFileURL(file).href);
  } else {
    // The package isn't "type":"module" and Electron 30's Node doesn't detect ESM in .js files,
    // so load the dependency-free schema module from a data: URL.
    const src = await fsp.readFile(file, "utf-8");
    _schema = await import(`data:text/javascript;base64,${Buffer.from(src).toString("base64")}`);
  }
  return _schema;
}

async function readJson(file) {
  try {
    return JSON.parse(await fsp.readFile(file, "utf-8"));
  } catch (e) {
    if (e.code !== "ENOENT") console.warn(`[store] could not read ${file}: ${e.message}`);
    return undefined;
  }
}

async function writeAtomic(file, text, { backup } = {}) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, text, "utf-8");
  if (backup) await fsp.copyFile(file, backup).catch(() => {});
  await fsp.rename(tmp, file);
}

async function loadState() {
  const { migrate } = await schema();
  let raw = await readJson(statePath());
  if (raw === undefined && fs.existsSync(statePath())) {
    console.warn("[store] state.json corrupt, falling back to state.backup.json");
    raw = await readJson(backupPath());
  }
  if (raw && typeof raw === "object") return migrate(raw);

  // First run: migrate v1 files from the app folder (dev: src/data, packaged: inside app.asar).
  const legacy = await readJson(LEGACY_HORSES);
  const combos = await readJson(LEGACY_COMBOS);
  if (legacy === undefined && combos === undefined) return null;
  const state = migrate(legacy || {}, Array.isArray(combos) ? combos : []);
  await saveState(state);
  console.log(`[store] migrated legacy data: ${state.horses.length} horses, ${state.observations.length} observations`);
  return state;
}

let saveChain = Promise.resolve();
function saveState(state) {
  if (!state || typeof state !== "object") return Promise.reject(new Error("saveState: state must be an object"));
  const text = JSON.stringify(state, null, 2);
  saveChain = saveChain.catch(() => {}).then(() => writeAtomic(statePath(), text, { backup: backupPath() }));
  return saveChain;
}

// ---- prefs (sync, tiny) ----
let prefs = null;
function getPrefs() {
  if (!prefs) {
    try {
      prefs = JSON.parse(fs.readFileSync(prefsPath(), "utf-8"));
    } catch {
      prefs = {};
    }
  }
  return prefs;
}
let prefsTimer = null;
function setPrefs(patch) {
  Object.assign(getPrefs(), patch);
  clearTimeout(prefsTimer);
  prefsTimer = setTimeout(() => writeAtomic(prefsPath(), JSON.stringify(prefs, null, 2)).catch(console.warn), 400);
}

module.exports = { schema, loadState, saveState, getPrefs, setPrefs, userFile };
