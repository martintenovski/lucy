const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("widget", {
  do: (channel, ...args) => ipcRenderer.send(channel, ...args),
  on: (handler) => ipcRenderer.on("ui", (_, message) => handler(message)),
});
