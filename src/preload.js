// Bridge exposed to the renderer as window.horseAPI (contract: docs/ARCHITECTURE.md).
// contextIsolation on, nodeIntegration off, sandboxed: only ipcRenderer is used here.
const { contextBridge, ipcRenderer } = require("electron");

const on = (channel) => (cb) => {
  const fn = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld("horseAPI", {
  // storage
  loadState: () => ipcRenderer.invoke("state:load"),
  saveState: (state) => ipcRenderer.invoke("state:save", state),

  // window targeting
  listWindows: () => ipcRenderer.invoke("windows:list"),
  selectWindow: (id) => ipcRenderer.invoke("windows:select", id),

  // capture + Claude parse
  capture: () => ipcRenderer.invoke("capture"),
  parseCapture: (pngPath, mode = "horse", jobId) => ipcRenderer.invoke("capture:parse", pngPath, mode, jobId), // up to 3 run at once
  cancelParse: (jobId) => ipcRenderer.invoke("capture:cancel", jobId), // no id = cancel all

  // quick shots (capture-only batch folder)
  quickShot: () => ipcRenderer.invoke("quickshot:take"),
  quickShotInfo: () => ipcRenderer.invoke("quickshot:info"), // {dir, count}
  openQuickShots: () => ipcRenderer.invoke("quickshot:open"),
  clearQuickShots: () => ipcRenderer.invoke("quickshot:clear"),
  onQuickShot: on("quickshot"), // cb({status:"saved"|"error", n?, path?, dir?, error?})

  // overlay
  setClickThrough: (on) => ipcRenderer.invoke("overlay:clickThrough", !!on),
  setOpacity: (n) => ipcRenderer.invoke("overlay:opacity", n),
  setDock: (side) => ipcRenderer.invoke("overlay:dock", side),
  hide: () => ipcRenderer.invoke("overlay:hide"),
  setCompact: (on) => ipcRenderer.invoke("overlay:compact", !!on), // pill mode

  // events (each returns an unsubscribe function)
  onHotkey: on("hotkey"), // cb(name: "capture"|"toggle"|"clickThrough", overlayStatus)
  onCaptureParsed: on("capture-parsed"), // cb({status:"captured"|"parsed"|"error"|"cancelled", jobId, mode, pngPath?, dataUrl?, result?, error?, code?})

  // extras
  getInfo: () => ipcRenderer.invoke("app:info"),
  openPermissionSettings: (kind) => ipcRenderer.invoke("app:openPermissionSettings", kind), // "screen"|"accessibility"|"automation"
  quit: () => ipcRenderer.invoke("app:quit"),
});
