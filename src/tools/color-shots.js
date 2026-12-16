// `npm run color`: tiny always-on-top screenshot widget for color-tool batches.
// Press ⌥S (or the button) to capture the Roblox window into <repo>/quickshots/, then tell Claude to read them.
// Standalone: does not touch the main app's state and can run alongside it (the main app uses ⌥⇧S for its own quick shot).
const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, globalShortcut, ipcMain, shell, Notification } = require("electron");

app.setName("horse-life-color-shots");
app.setPath("userData", path.join(app.getPath("appData"), "horse-life-color-shots"));

const capturer = require("../main/capture");

const ROOT = path.join(__dirname, "..", "..");
const DIR = path.join(ROOT, "quickshots");
const HOTKEY = process.env.HLA_SHOT_KEY || "Alt+S";
const isMac = process.platform === "darwin";

// Crash diagnostics: append to quickshots/color-shots.log (gitignored with the folder).
const LOG = path.join(DIR, "color-shots.log");
function log(...a) {
  const line = `[${new Date().toISOString()}] ${a.map((x) => (x instanceof Error ? x.stack : String(x))).join(" ")}\n`;
  try { fs.mkdirSync(DIR, { recursive: true }); fs.appendFileSync(LOG, line); } catch {}
  console.error(line.trim());
}
process.on("uncaughtException", (e) => log("uncaughtException", e));
process.on("unhandledRejection", (e) => log("unhandledRejection", e));
app.on("child-process-gone", (_e, d) => log("child-process-gone", d.type, d.reason, d.exitCode));

let win = null;
let busy = false;

const count = () => {
  try {
    return fs.readdirSync(DIR).filter((f) => f.endsWith(".png")).length;
  } catch {
    return 0;
  }
};
const push = (msg) => win && !win.isDestroyed() && win.webContents.send("status", { count: count(), dir: DIR, hotkey: HOTKEY, ...msg });

async function shoot() {
  if (busy) return;
  busy = true;
  push({ text: "Capturing…" });
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const shot = await capturer.capture({ overlay: win, excludeIds: win ? [win.getMediaSourceId()] : [] });
    const n = count() + 1;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const dest = path.join(DIR, `${String(n).padStart(3, "0")}_${stamp}.png`);
    fs.renameSync(shot.pngPath, dest);
    push({ text: `Saved #${n} (${shot.source.type === "window" ? shot.source.name : "full screen"})`, ok: true });
  } catch (e) {
    log("shot failed", e);
    push({ text: e.message, error: true });
    if (Notification.isSupported()) new Notification({ title: "Color shot failed", body: e.message }).show();
  } finally {
    busy = false;
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 250,
    height: 118,
    x: 24,
    y: 80,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    fullscreenable: false,
    transparent: isMac,
    backgroundColor: isMac ? "#00000000" : "#1e1b2e",
    ...(isMac ? { type: "panel" } : {}),
    webPreferences: { preload: path.join(__dirname, "color-shots-preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  capturer.setOverlayWindow(win);
  win.webContents.on("render-process-gone", (_e, d) => { log("renderer gone", d.reason, d.exitCode); if (!win.isDestroyed()) win.reload(); });
  win.on("unresponsive", () => log("window unresponsive"));
  win.loadFile(path.join(__dirname, "color-shots.html"));
  win.webContents.on("did-finish-load", () => push({ text: hotkeyOk ? `Press ${HOTKEY.replace("Alt", "⌥")} to shoot` : `${HOTKEY} is taken; use the button` }));
}

let hotkeyOk = false;
app.whenReady().then(() => {
  if (isMac && app.dock) app.dock.hide();
  try {
    hotkeyOk = globalShortcut.register(HOTKEY, shoot);
  } catch {}
  ipcMain.handle("shoot", shoot);
  ipcMain.handle("open", () => shell.openPath((fs.mkdirSync(DIR, { recursive: true }), DIR)));
  ipcMain.handle("clear", () => {
    for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) if (f.endsWith(".png")) fs.unlinkSync(path.join(DIR, f));
    push({ text: "Cleared" });
  });
  ipcMain.handle("quit", () => app.quit());
  createWindow();
  console.log(`[color-shots] saving to ${DIR}; hotkey ${HOTKEY}${hotkeyOk ? "" : " (unavailable)"}`);
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => app.quit());
