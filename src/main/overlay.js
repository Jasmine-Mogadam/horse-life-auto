// Overlay window: frameless always-on-top panel that floats over (fullscreen) Roblox,
// remembers its bounds, and docks to the game window's left/right edge.
const path = require("path");
const { execFile } = require("child_process");
const { app, BrowserWindow, screen } = require("electron");
const { getPrefs, setPrefs } = require("./store");

const isMac = process.platform === "darwin";
const DEFAULT_SIZE = { width: 400, height: 760 };
const DOCK_POLL_MS = 2000;
const DOCK_MARGIN = 8;

let win = null;
let dock = "free";
let clickThrough = false;
let pollTimer = null;
let osascriptBroken = false; // set after a permission failure so we stop spamming osascript
let lastDockSource = "none"; // "roblox" | "screen" | "none"
let lastDockError = null;
let programmaticMove = false;
let compactFrom = null; // full-size bounds saved while in pill mode
const PILL_SIZE = { width: 320, height: 64 };

function boundsVisible(b) {
  return screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return b.x < a.x + a.width - 40 && b.x + b.width > a.x + 40 && b.y < a.y + a.height - 40 && b.y + b.height > a.y;
  });
}

function createOverlay() {
  const saved = getPrefs().bounds;
  const bounds = saved && boundsVisible(saved) ? saved : { ...DEFAULT_SIZE };
  win = new BrowserWindow({
    ...bounds,
    minWidth: 300,
    minHeight: 320,
    frame: false,
    // Transparent windows can't be resized on Windows, so only go transparent on macOS.
    transparent: isMac,
    backgroundColor: isMac ? "#00000000" : "#1e1b2e",
    hasShadow: true,
    resizable: true,
    fullscreenable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    title: "Horse Life Auto",
    ...(isMac ? { type: "panel" } : {}),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  applyOnTop();
  // Forward renderer warnings/errors to the terminal (always for errors; everything with HLA_DEV / ELECTRON_ENABLE_LOGGING).
  win.webContents.on("console-message", (_e, level, message, line, sourceId) => {
    const verbose = process.env.HLA_DEV || process.env.ELECTRON_ENABLE_LOGGING;
    if (level < 2 && !verbose) return; // 0 verbose, 1 info, 2 warning, 3 error
    const tag = ["log", "info", "warn", "error"][level] || "log";
    console[tag === "log" ? "log" : tag](`[renderer:${tag}] ${message} (${path.basename(sourceId || "")}:${line})`);
  });
  win.webContents.on("render-process-gone", (_e, d) => console.error("[renderer] gone:", d.reason));
  win.loadFile(path.join(__dirname, "..", "index.html"));
  win.once("ready-to-show", () => win.show());

  const remember = () => {
    if (!win || win.isDestroyed() || programmaticMove) return;
    if (compactFrom) {
      // In pill mode only the position is the user's choice; keep the full-size height/width for restore.
      const b = win.getBounds();
      compactFrom = { ...compactFrom, x: b.x, y: b.y };
      setPrefs({ bounds: compactFrom });
      return;
    }
    setPrefs({ bounds: win.getBounds() });
    // user dragged it away: stop docking until they choose a dock again
  };
  win.on("resized", remember);
  win.on("moved", remember);
  win.on("show", startDockPolling);
  win.on("hide", stopDockPolling);
  win.on("closed", () => {
    stopDockPolling();
    win = null;
  });
  return win;
}

function applyOnTop() {
  if (!win) return;
  win.setAlwaysOnTop(true, "screen-saver");
  // visibleOnFullScreen lets the panel appear inside another app's fullscreen Space on macOS.
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  if (isMac) win.setFullScreenable(false);
}

function getWindow() {
  return win && !win.isDestroyed() ? win : null;
}

function toggle() {
  const w = getWindow();
  if (!w) return createOverlay();
  if (w.isVisible()) w.hide();
  else {
    w.show();
    applyOnTop(); // some macOS versions drop the level after hide
  }
}

function hide() {
  getWindow()?.hide();
}

function setClickThrough(on) {
  clickThrough = !!on;
  const w = getWindow();
  if (!w) return clickThrough;
  if (clickThrough) w.setIgnoreMouseEvents(true, { forward: true });
  else w.setIgnoreMouseEvents(false);
  return clickThrough;
}

function setOpacity(n) {
  const v = Math.max(0.2, Math.min(1, Number(n) || 1));
  getWindow()?.setOpacity(v);
  return v;
}

let dockHidden = false;
function setDockIconHidden(hidden) {
  hidden = !!hidden;
  if (!isMac || !app.dock || hidden === dockHidden) return;
  dockHidden = hidden;
  if (hidden) app.dock.hide();
  else app.dock.show().catch?.(() => {});
  // dock.hide() can drop the window out of the fullscreen Space: re-assert.
  setTimeout(applyOnTop, 100);
}

// Pill mode: shrink to a small bar (keeping top-left), restore full size when leaving.
function setCompact(on) {
  const w = getWindow();
  if (!w) return false;
  on = !!on;
  if (on === !!compactFrom) return on;
  programmaticMove = true;
  if (on) {
    compactFrom = w.getBounds();
    w.setMinimumSize(200, 48);
    w.setSize(PILL_SIZE.width, PILL_SIZE.height);
  } else {
    const b = compactFrom;
    compactFrom = null;
    w.setMinimumSize(300, 320);
    w.setSize(b.width, b.height);
  }
  // macOS panels can add a phantom title-bar height on resize; correct it.
  const want = on ? PILL_SIZE.height : w.getBounds().height;
  const drift = w.getBounds().height - want;
  if (on && drift) w.setSize(PILL_SIZE.width, PILL_SIZE.height - drift);
  setTimeout(() => (programmaticMove = false), 300);
  return on;
}

// ---------- docking ----------
function setDock(side) {
  dock = side === "left" || side === "right" ? side : "free";
  if (dock === "free") stopDockPolling();
  else {
    startDockPolling();
    dockNow();
  }
  return dock;
}

/** macOS only: read the Roblox window bounds through System Events (needs Accessibility / Automation). */
function robloxBoundsMac() {
  return new Promise((resolve) => {
    if (!isMac || osascriptBroken) return resolve(null);
    const script =
      'tell application "System Events"\n' +
      '  set ps to (every process whose name is "RobloxPlayer")\n' +
      '  if ps is {} then return ""\n' +
      "  tell item 1 of ps\n" +
      '    if (count of windows) is 0 then return ""\n' +
      "    set {x, y} to position of window 1\n" +
      "    set {w, h} to size of window 1\n" +
      "  end tell\n" +
      "end tell\n" +
      'return (x as text) & "," & (y as text) & "," & (w as text) & "," & (h as text)';
    execFile("osascript", ["-e", script], { timeout: 3000 }, (err, stdout, stderr) => {
      if (err) {
        const msg = String(stderr || err.message);
        // -1743 = not authorized to send Apple events, -1719/-25211 = assistive access missing
        if (/-1743|-1719|-25211|not allowed|assistive/i.test(msg)) {
          osascriptBroken = true;
          lastDockError = "Allow Horse Life Auto under Privacy & Security → Accessibility and Automation (System Events) to dock to the Roblox window. Docking to the screen edge instead.";
        } else lastDockError = msg.trim().slice(0, 200);
        return resolve(null);
      }
      const n = String(stdout).trim().split(",").map(Number);
      if (n.length !== 4 || n.some((v) => !Number.isFinite(v)) || n[2] < 50) return resolve(null);
      lastDockError = null;
      resolve({ x: n[0], y: n[1], width: n[2], height: n[3] });
    });
  });
}

async function dockNow() {
  const w = getWindow();
  if (!w || dock === "free" || !w.isVisible()) return;
  let area = await robloxBoundsMac();
  lastDockSource = area ? "roblox" : "screen";
  if (!area) area = screen.getDisplayMatching(w.getBounds()).workArea;
  if (compactFrom) {
    // pill: only move along the dock edge, never resize
    const cur = w.getBounds();
    const x = dock === "left" ? area.x + DOCK_MARGIN : area.x + area.width - cur.width - DOCK_MARGIN;
    if (x !== cur.x) { programmaticMove = true; w.setPosition(Math.round(x), cur.y); setTimeout(() => (programmaticMove = false), 300); }
    return;
  }
  const cur = w.getBounds();
  const height = Math.min(cur.height, area.height - 2 * DOCK_MARGIN);
  const x = dock === "left" ? area.x + DOCK_MARGIN : area.x + area.width - cur.width - DOCK_MARGIN;
  const y = Math.max(area.y + DOCK_MARGIN, Math.min(cur.y, area.y + area.height - height - DOCK_MARGIN));
  if (x === cur.x && y === cur.y && height === cur.height) return;
  programmaticMove = true;
  // setPosition/setSize separately: setBounds on a macOS "panel" adds a phantom title-bar height.
  w.setPosition(Math.round(x), Math.round(y));
  if (Math.round(height) !== cur.height) {
    w.setSize(cur.width, Math.round(height));
    const drift = w.getBounds().height - Math.round(height);
    if (drift) w.setSize(cur.width, Math.round(height) - drift);
  }
  setTimeout(() => (programmaticMove = false), 300);
}

function startDockPolling() {
  if (pollTimer || dock === "free") return;
  pollTimer = setInterval(() => dockNow().catch(() => {}), DOCK_POLL_MS);
}
function stopDockPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

function status() {
  const w = getWindow();
  return { visible: !!w?.isVisible(), clickThrough, dock, dockSource: lastDockSource, dockError: lastDockError };
}

module.exports = { createOverlay, getWindow, toggle, hide, setClickThrough, setOpacity, setDock, setCompact, setDockIconHidden, status, applyOnTop };
