const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shots", {
  shoot: () => ipcRenderer.invoke("shoot"),
  open: () => ipcRenderer.invoke("open"),
  clear: () => ipcRenderer.invoke("clear"),
  quit: () => ipcRenderer.invoke("quit"),
  onStatus: (cb) => ipcRenderer.on("status", (_e, s) => cb(s)),
});
