// Electron main process: overlay window, global hotkeys, state storage, capture + Claude parsing.
const fs = require("fs");
const path = require("path");
const { app, ipcMain, globalShortcut, systemPreferences, Notification, shell } = require("electron");
// For tests / multiple profiles: HLA_USER_DATA=/some/dir npm start
if (process.env.HLA_USER_DATA) app.setPath("userData", path.resolve(process.env.HLA_USER_DATA));
const store = require("./main/store");
const overlay = require("./main/overlay");
const capturer = require("./main/capture");
const claude = require("./main/claude-parse");

const DEFAULT_HOTKEYS = { toggle: "Alt+H", capture: "Alt+C", clickThrough: "Alt+T", quickShot: "Alt+Shift+S" };
const MAX_CAPTURES = 50;

let settings = {}; // AppState.settings (owned by the renderer, mirrored here)
let hotkeyErrors = [];
const parseCtls = new Map(); // jobId -> AbortController of a queued/running claude parse
const MAX_PARSES = 3; // concurrent `claude -p` processes
let parsesRunning = 0;
const parseWaiters = []; // resolvers waiting for a free slot
const newJobId = () => `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const send = (channel, ...args) => {
  const w = overlay.getWindow();
  if (w && !w.webContents.isDestroyed()) w.webContents.send(channel, ...args);
};
const ownSourceIds = () => {
  const w = overlay.getWindow();
  try {
    return w ? [w.getMediaSourceId()] : [];
  } catch {
    return [];
  }
};

// ---------- settings -> behaviour ----------
function registerHotkeys() {
  globalShortcut.unregisterAll();
  hotkeyErrors = [];
  const keys = { ...DEFAULT_HOTKEYS, ...(settings.hotkeys || {}) };
  const actions = {
    toggle: () => {
      overlay.toggle();
      send("hotkey", "toggle", overlay.status());
    },
    capture: () => {
      send("hotkey", "capture", overlay.status());
      hotkeyCapture();
    },
    quickShot: () => quickShot(),
    clickThrough: () => {
      overlay.setClickThrough(!overlay.status().clickThrough);
      send("hotkey", "clickThrough", overlay.status());
    },
  };
  for (const [name, accel] of Object.entries(keys)) {
    if (!accel || !actions[name]) continue;
    try {
      if (!globalShortcut.register(accel, actions[name])) hotkeyErrors.push(`${name}: ${accel} is used by another app`);
    } catch (e) {
      hotkeyErrors.push(`${name}: invalid accelerator "${accel}"`);
    }
  }
  if (hotkeyErrors.length) console.warn("[hotkeys]", hotkeyErrors.join("; "));
}

let lastApplied = "";
function applySettings(next) {
  settings = next || {};
  const sig = JSON.stringify([settings.hotkeys, settings.overlay?.opacity, settings.overlay?.dock, settings.overlay?.hideDockIcon]);
  if (sig === lastApplied) return;
  lastApplied = sig;
  registerHotkeys();
  const o = settings.overlay || {};
  if (o.opacity != null) overlay.setOpacity(o.opacity);
  if (o.dock) overlay.setDock(o.dock);
  overlay.setDockIconHidden(!!o.hideDockIcon);
}

// ---------- capture / parse ----------
function pruneCaptures() {
  try {
    const dir = store.userFile("captures");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort();
    for (const f of files.slice(0, Math.max(0, files.length - MAX_CAPTURES))) fs.unlinkSync(path.join(dir, f));
  } catch {}
}

async function doCapture() {
  const selected = store.getPrefs().selectedWindow;
  const res = await capturer.capture({ selected, overlay: overlay.getWindow(), excludeIds: ownSourceIds() });
  pruneCaptures();
  return res;
}

// Wait for one of MAX_PARSES slots; rejects (cancelled) if the job is aborted while waiting.
function acquireParseSlot(signal) {
  if (parsesRunning < MAX_PARSES) {
    parsesRunning++;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const waiter = () => {
      signal.removeEventListener("abort", onAbort);
      parsesRunning++;
      resolve();
    };
    const onAbort = () => {
      const i = parseWaiters.indexOf(waiter);
      if (i >= 0) parseWaiters.splice(i, 1);
      reject(Object.assign(new Error("Parse cancelled"), { cancelled: true }));
    };
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort);
    parseWaiters.push(waiter);
  });
}
function releaseParseSlot() {
  parsesRunning = Math.max(0, parsesRunning - 1);
  const next = parseWaiters.shift();
  if (next) next();
}

async function doParse(pngPath, mode, jobId = newJobId()) {
  parseCtls.get(jobId)?.abort(); // same job re-submitted (retry): drop the old attempt
  const ctl = new AbortController();
  parseCtls.set(jobId, ctl);
  try {
    await acquireParseSlot(ctl.signal);
    try {
      return await claude.parseCapture(pngPath, mode, {
        claudePath: settings.claude?.path || settings.claudePath,
        model: settings.claude?.model,
        signal: ctl.signal,
      });
    } finally {
      releaseParseSlot();
    }
  } finally {
    if (parseCtls.get(jobId) === ctl) parseCtls.delete(jobId);
  }
}

// Each press captures immediately and queues its own parse (up to MAX_PARSES run at once).
async function hotkeyCapture() {
  const mode = settings.captureMode || "horse";
  const jobId = newJobId();
  let shot = null;
  try {
    shot = await doCapture();
    send("capture-parsed", { status: "captured", jobId, mode, ...shot });
    const result = await doParse(shot.pngPath, mode, jobId);
    send("capture-parsed", { status: "parsed", jobId, mode, ...shot, result });
  } catch (e) {
    send("capture-parsed", { status: e.cancelled ? "cancelled" : "error", jobId, mode, pngPath: shot?.pngPath, error: e.message, code: e.code });
  }
}

// ---------- quick shots: capture only, no parsing, for batching screenshots to hand to Claude later ----------
// Dev: <repo>/quickshots (gitignored, easy to point Claude at). Packaged: userData/quickshots.
function quickShotDir() {
  const dir = app.isPackaged ? store.userFile("quickshots") : path.join(__dirname, "..", "quickshots");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function quickShotCount() {
  try {
    return fs.readdirSync(quickShotDir()).filter((f) => f.endsWith(".png")).length;
  } catch {
    return 0;
  }
}
let quickShotBusy = false;
async function quickShot() {
  if (quickShotBusy) return;
  quickShotBusy = true;
  try {
    const shot = await doCapture();
    const n = quickShotCount() + 1;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const dest = path.join(quickShotDir(), `${String(n).padStart(3, "0")}_${stamp}.png`);
    fs.copyFileSync(shot.pngPath, dest);
    if (Notification.isSupported()) new Notification({ title: `Quick shot #${n} saved`, body: path.basename(dest), silent: true }).show();
    send("quickshot", { status: "saved", n, path: dest, dir: quickShotDir() });
  } catch (e) {
    if (Notification.isSupported()) new Notification({ title: "Quick shot failed", body: e.message }).show();
    send("quickshot", { status: "error", error: e.message, code: e.code });
  } finally {
    quickShotBusy = false;
  }
}

// IPC errors lose their properties; prefix the code so the renderer can detect permission problems.
const wrap = (fn) => async (_e, ...args) => {
  try {
    return await fn(...args);
  } catch (e) {
    throw new Error(e.code ? `[${e.code}] ${e.message}` : e.message);
  }
};

function registerIpc() {
  ipcMain.handle("state:load", wrap(async () => {
    const s = await store.loadState();
    if (s) applySettings(s.settings);
    return s;
  }));
  ipcMain.handle("state:save", wrap(async (state) => {
    await store.saveState(state);
    applySettings(state.settings);
  }));
  ipcMain.handle("windows:list", wrap(() => capturer.listWindows(ownSourceIds())));
  ipcMain.handle("windows:select", wrap(async (id) => {
    if (!id) return store.setPrefs({ selectedWindow: null });
    const list = await capturer.listWindows(ownSourceIds()).catch(() => []);
    const hit = list.find((w) => w.id === id);
    store.setPrefs({ selectedWindow: { id, name: hit?.name || null } });
  }));
  ipcMain.handle("capture", wrap(doCapture));
  ipcMain.handle("capture:parse", wrap((pngPath, mode, jobId) => {
    // only parse images we produced (or test fixtures in dev)
    const resolved = path.resolve(String(pngPath));
    const allowed = [store.userFile("captures"), app.isPackaged ? null : path.join(__dirname, "..", "test")].filter(Boolean);
    if (!allowed.some((d) => resolved.startsWith(d + path.sep))) throw new Error("parseCapture: path is not a capture");
    return doParse(resolved, mode, jobId ? String(jobId) : undefined);
  }));
  ipcMain.handle("capture:cancel", (_e, jobId) => {
    if (jobId) parseCtls.get(String(jobId))?.abort();
    else for (const c of parseCtls.values()) c.abort();
  });
  ipcMain.handle("overlay:clickThrough", (_e, on) => overlay.setClickThrough(on));
  ipcMain.handle("overlay:opacity", (_e, n) => overlay.setOpacity(n));
  ipcMain.handle("overlay:dock", (_e, side) => overlay.setDock(side));
  ipcMain.handle("overlay:hide", () => overlay.hide());
  ipcMain.handle("quickshot:take", wrap(quickShot));
  ipcMain.handle("quickshot:info", () => ({ dir: quickShotDir(), count: quickShotCount() }));
  ipcMain.handle("quickshot:open", () => shell.openPath(quickShotDir()));
  ipcMain.handle("quickshot:clear", () => {
    const dir = quickShotDir();
    for (const f of fs.readdirSync(dir)) if (f.endsWith(".png")) fs.unlinkSync(path.join(dir, f));
    return 0;
  });
  ipcMain.handle("overlay:compact", (_e, on) => overlay.setCompact(on));
  ipcMain.handle("app:quit", () => app.quit());
  ipcMain.handle("app:openPermissionSettings", (_e, kind) => capturer.openPermissionSettings(kind));
  ipcMain.handle("app:info", () => ({
    platform: process.platform,
    version: app.getVersion(),
    userData: app.getPath("userData"),
    screenPermission: capturer.screenPermission(),
    accessibility: process.platform === "darwin" ? systemPreferences.isTrustedAccessibilityClient(false) : true,
    hotkeys: { ...DEFAULT_HOTKEYS, ...(settings.hotkeys || {}) },
    hotkeyErrors,
    selectedWindow: store.getPrefs().selectedWindow || null,
    overlay: overlay.status(),
  }));
}

// ---------- dev: reload renderer when electron-watch says so ----------
function devReloadChannel() {
  if (!process.env.HLA_DEV || !process.stdin) return;
  process.stdin.setEncoding("utf-8");
  process.stdin.on("data", (d) => {
    if (String(d).includes("reload")) overlay.getWindow()?.webContents.reloadIgnoringCache();
  });
  process.stdin.on("error", () => {});
}

// ---------- lifecycle ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const w = overlay.getWindow();
    if (w) {
      w.show();
      w.focus();
    }
  });
  app.whenReady().then(async () => {
    registerIpc();
    // sanity check: keep claude-parse's copy of BODY_PARTS in sync with the schema
    store.schema().then((s) => {
      if (JSON.stringify(s.BODY_PARTS) !== JSON.stringify(claude.BODY_PARTS)) console.warn("[main] BODY_PARTS mismatch between schema.js and claude-parse.js");
    }).catch((e) => console.warn("[main] schema import failed:", e.message));
    capturer.setOverlayWindow(overlay.createOverlay());
    try {
      applySettings((await store.loadState())?.settings);
    } catch (e) {
      console.warn("[main] could not preload settings:", e.message);
      registerHotkeys();
    }
    devReloadChannel();
    app.on("activate", () => {
      if (!overlay.getWindow()) capturer.setOverlayWindow(overlay.createOverlay());
      else overlay.getWindow().show();
    });
  });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  // Kill any running `claude -p` parses so quitting never leaves orphaned processes.
  app.on("before-quit", () => {
    for (const c of parseCtls.values()) c.abort();
    parseCtls.clear();
  });
  app.on("window-all-closed", () => app.quit());
}
