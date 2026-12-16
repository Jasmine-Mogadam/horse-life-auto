// Window listing + screenshot capture via desktopCapturer (no native modules).
const fs = require("fs");
const path = require("path");
const { desktopCapturer, screen, systemPreferences, shell } = require("electron");
const { userFile } = require("./store");

const ROBLOX_RE = /roblox/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let guardWin = null; // overlay window, set by main
function setOverlayWindow(w) {
  guardWin = w;
}
// Electron 30 bug: desktopCapturer.getSources() grows a macOS `type:"panel"` window by a
// phantom title bar (~28px). Snapshot the overlay bounds and put them back afterwards.
async function getSources(opts) {
  const w = guardWin && !guardWin.isDestroyed() ? guardWin : null;
  const before = w?.getBounds();
  try {
    return await desktopCapturer.getSources(opts);
  } finally {
    if (w && !w.isDestroyed()) {
      const after = w.getBounds();
      if (after.height !== before.height || after.y !== before.y) w.setBounds(before);
    }
  }
}

function screenPermission() {
  if (process.platform !== "darwin") return "granted";
  try {
    return systemPreferences.getMediaAccessStatus("screen");
  } catch {
    return "unknown";
  }
}

function permissionError() {
  const err = new Error(
    "Screen Recording permission is needed to capture Roblox. Open System Settings → Privacy & Security → Screen & System Audio Recording, enable Horse Life Auto (or Electron/your terminal when running from source), then quit and reopen the app."
  );
  err.code = "SCREEN_PERMISSION";
  return err;
}

function openPermissionSettings(kind = "screen") {
  if (process.platform !== "darwin") return;
  const pane = kind === "accessibility" ? "Privacy_Accessibility" : kind === "automation" ? "Privacy_Automation" : "Privacy_ScreenCapture";
  shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${pane}`);
}

/** @param {string[]} excludeIds media source ids to hide (our own window) */
async function listWindows(excludeIds = []) {
  if (screenPermission() === "denied") throw permissionError();
  const sources = await getSources({ types: ["window"], thumbnailSize: { width: 320, height: 200 } });
  return sources
    .filter((s) => !excludeIds.includes(s.id) && s.name)
    .map((s) => ({ id: s.id, name: s.name, thumbnail: s.thumbnail.isEmpty() ? "" : s.thumbnail.toDataURL(), isRoblox: ROBLOX_RE.test(s.name) }))
    .sort((a, b) => b.isRoblox - a.isRoblox);
}

function maxPixelSize() {
  let w = 0;
  let h = 0;
  for (const d of screen.getAllDisplays()) {
    w = Math.max(w, Math.round(d.size.width * d.scaleFactor));
    h = Math.max(h, Math.round(d.size.height * d.scaleFactor));
  }
  return { width: w || 3840, height: h || 2160 };
}

/**
 * @param {{selected?:{id?:string,name?:string}, overlay?:Electron.BrowserWindow, excludeIds?:string[]}} opts
 * @returns {Promise<{pngPath:string, dataUrl:string, source:{id:string,name:string,type:"window"|"screen"}}>}
 */
async function capture({ selected, overlay, excludeIds = [] } = {}) {
  const perm = screenPermission();
  if (perm === "denied" || perm === "restricted") throw permissionError();
  const thumbnailSize = maxPixelSize();

  const windows = (await getSources({ types: ["window"], thumbnailSize })).filter((s) => !excludeIds.includes(s.id));
  let src =
    (selected?.id && windows.find((s) => s.id === selected.id)) ||
    (selected?.name && windows.find((s) => s.name === selected.name)) ||
    windows.find((s) => ROBLOX_RE.test(s.name));
  let type = "window";

  if (!src || src.thumbnail.isEmpty()) {
    // Fallback: whole primary screen, with the overlay temporarily hidden.
    type = "screen";
    const wasVisible = overlay && !overlay.isDestroyed() && overlay.isVisible();
    if (wasVisible) {
      overlay.hide();
      await sleep(250);
    }
    try {
      const screens = await getSources({ types: ["screen"], thumbnailSize });
      const primaryId = String(screen.getPrimaryDisplay().id);
      src = screens.find((s) => s.display_id === primaryId) || screens[0];
    } finally {
      if (wasVisible) overlay.showInactive();
    }
  }
  if (!src || src.thumbnail.isEmpty()) {
    // On macOS an empty thumbnail almost always means Screen Recording isn't granted (yet).
    if (process.platform === "darwin") throw permissionError();
    throw new Error("Capture failed: no image returned for any window or screen.");
  }

  const dir = userFile("captures");
  fs.mkdirSync(dir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const pngPath = path.join(dir, `${ts}.png`);
  await fs.promises.writeFile(pngPath, src.thumbnail.toPNG());
  const { width } = src.thumbnail.getSize();
  const preview = width > 960 ? src.thumbnail.resize({ width: 960, quality: "good" }) : src.thumbnail;
  return { pngPath, dataUrl: preview.toDataURL(), source: { id: src.id, name: src.name, type } };
}

module.exports = { setOverlayWindow, listWindows, capture, screenPermission, openPermissionSettings, ROBLOX_RE };
