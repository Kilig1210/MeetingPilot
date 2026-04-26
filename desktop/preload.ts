import { contextBridge, ipcRenderer } from "electron";

type Mode = "local" | "cloud";

contextBridge.exposeInMainWorld("recorderApi", {
  session: {
    start: (mode: Mode) => ipcRenderer.invoke("session:start", mode),
    stop: () => ipcRenderer.invoke("session:stop"),
    get: () => ipcRenderer.invoke("session:get")
  },
  secure: {
    set: (key: string, value: string) => ipcRenderer.invoke("secure:set", key, value),
    get: (key: string) => ipcRenderer.invoke("secure:get", key)
  }
});
