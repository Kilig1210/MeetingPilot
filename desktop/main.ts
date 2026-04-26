import { app, BrowserWindow, ipcMain, safeStorage, shell } from "electron";
import path from "node:path";
import { randomUUID } from "node:crypto";

let mainWindow: BrowserWindow | null = null;

type SessionState = {
  id: string;
  startedAt: number;
  mode: "local" | "cloud";
  active: boolean;
};

const sessionState: SessionState = {
  id: randomUUID(),
  startedAt: 0,
  mode: "cloud",
  active: false
};

const secureStore = new Map<string, string>();

const createWindow = () => {
  mainWindow = new BrowserWindow({
    title: "MeetingPilot",
    width: 1200,
    height: 780,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl).catch(console.error);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow
      .loadFile(path.join(__dirname, "../dist/index.html"))
      .catch(console.error);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url).catch(console.error);
    return { action: "deny" };
  });
};

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("session:start", async (_evt, mode: "local" | "cloud") => {
  sessionState.active = true;
  sessionState.mode = mode;
  sessionState.id = randomUUID();
  sessionState.startedAt = Date.now();
  return sessionState;
});

ipcMain.handle("session:stop", async () => {
  sessionState.active = false;
  return sessionState;
});

ipcMain.handle("session:get", async () => {
  return sessionState;
});

ipcMain.handle("secure:set", async (_evt, key: string, value: string) => {
  if (!safeStorage.isEncryptionAvailable()) {
    secureStore.set(key, value);
    return;
  }
  const encrypted = safeStorage.encryptString(value).toString("base64");
  secureStore.set(key, encrypted);
});

ipcMain.handle("secure:get", async (_evt, key: string) => {
  const value = secureStore.get(key);
  if (!value) return "";
  if (!safeStorage.isEncryptionAvailable()) return value;
  try {
    return safeStorage.decryptString(Buffer.from(value, "base64"));
  } catch {
    return "";
  }
});
