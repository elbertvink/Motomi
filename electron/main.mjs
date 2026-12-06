import { app, BrowserWindow, ipcMain, session, shell, systemPreferences } from "electron";
import fs from "node:fs";
import http from "node:http";
import { Readable } from "node:stream";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const preloadPath = path.join(__dirname, "preload.cjs");
const clientDir = path.join(__dirname, "..", "dist", "client");
const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

/** @type {BrowserWindow | null} */
let uiWindow = null;
/** @type {BrowserWindow | null} */
let workerWindow = null;
let isQuitting = false;
/** @type {http.Server | null} */
let internalServer = null;
let internalServerUrl = null;
/** @type {unknown[]} */
let pendingCommands = [];

function rendererUrl(search = "") {
  if (isDev) {
    return `${process.env.VITE_DEV_SERVER_URL}/${search}`;
  }
  if (!internalServerUrl) {
    throw new Error("Renderer server is not started");
  }
  return `${internalServerUrl}/${search}`;
}

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

/** Serve a built client asset from `dist/client`; returns false when the path is not a file there. */
async function serveClientAsset(pathname, method, res) {
  if (method !== "GET" && method !== "HEAD") return false;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const filePath = path.resolve(clientDir, `.${decoded}`);
  if (!filePath.startsWith(clientDir + path.sep)) return false;
  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  res.statusCode = 200;
  res.setHeader(
    "Content-Type",
    CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream",
  );
  res.setHeader("Content-Length", stat.size);
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (method === "HEAD") {
    res.end();
  } else {
    fs.createReadStream(filePath).pipe(res);
  }
  return true;
}

async function startInternalServer() {
  if (internalServer || isDev) return;
  // Resolve relative to this file (not process.cwd(), which is "/" when the packaged app is opened
  // from Finder) so the bundled server is found both in development and inside app.asar.
  const entryPath = path.join(__dirname, "..", "dist", "server", "index.js");
  const entryUrl = pathToFileURL(entryPath).toString();
  const serverEntry = await import(entryUrl);
  const handler = serverEntry.default;
  if (!handler?.fetch) {
    throw new Error("Server bundle does not expose a fetch handler.");
  }

  internalServer = http.createServer(async (req, res) => {
    try {
      const origin = internalServerUrl ?? "http://127.0.0.1";
      const url = new URL(req.url ?? "/", origin);
      if (await serveClientAsset(url.pathname, req.method ?? "GET", res)) return;
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          value.forEach((v) => headers.append(key, v));
        } else if (value != null) {
          headers.set(key, value);
        }
      }
      const request = new Request(url, {
        method: req.method ?? "GET",
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : req,
        duplex: "half",
      });
      const response = await handler.fetch(request);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      if (!response.body) {
        res.end();
        return;
      }
      Readable.fromWeb(response.body).pipe(res);
    } catch (error) {
      console.error(error);
      res.statusCode = 500;
      res.end("Internal Server Error");
    }
  });

  await new Promise((resolve, reject) => {
    internalServer?.listen(0, "127.0.0.1", (error) => {
      if (error) reject(error);
      else resolve(undefined);
    });
  });

  const address = internalServer.address();
  if (address && typeof address === "object") {
    internalServerUrl = `http://127.0.0.1:${address.port}`;
  }
}

async function createUiWindow() {
  uiWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 760,
    autoHideMenuBar: true,
    backgroundColor: "#070a12",
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      additionalArguments: ["--motomi-role=ui"],
    },
  });

  uiWindow.on("close", (event) => {
    if (isQuitting) return;
    event.preventDefault();
    uiWindow?.hide();
  });

  uiWindow.on("closed", () => {
    uiWindow = null;
  });

  await uiWindow.loadURL(rendererUrl(""));
}

async function createWorkerWindow() {
  workerWindow = new BrowserWindow({
    show: false,
    width: 10,
    height: 10,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      additionalArguments: ["--motomi-role=worker"],
    },
  });

  workerWindow.on("closed", () => {
    workerWindow = null;
  });
  workerWindow.webContents.on("did-finish-load", () => {
    for (const command of pendingCommands) {
      workerWindow?.webContents.send("runtime:command:to-worker", command);
    }
    pendingCommands = [];
  });

  await workerWindow.loadURL(rendererUrl("?worker=1"));
}

/** Origin of the app's own renderer (Vite dev server or the internal localhost server). */
function appOrigin() {
  const base = isDev ? process.env.VITE_DEV_SERVER_URL : internalServerUrl;
  if (!base) return null;
  try {
    return new URL(base).origin;
  } catch {
    return null;
  }
}

function isAppUrl(url) {
  const origin = appOrigin();
  if (!origin || !url) return false;
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
}

/**
 * Web MIDI runs in the hidden worker renderer; Electron needs both handlers or `requestMIDIAccess()`
 * never exposes outputs (e.g. IAC). Permissions are only granted to the app's own origin, never to
 * external pages.
 */
function configureSessionPermissions() {
  const ses = session.defaultSession;
  ses.setPermissionCheckHandler((_webContents, _permission, requestingOrigin) =>
    isAppUrl(requestingOrigin),
  );
  ses.setPermissionRequestHandler((webContents, _permission, callback, details) => {
    callback(isAppUrl(details?.requestingUrl ?? webContents?.getURL()));
  });
}

/** Open external links in the system browser and keep app windows on the app's own origin. */
function configureNavigationGuards() {
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url) && !isAppUrl(url)) {
        void shell.openExternal(url);
      }
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, url) => {
      if (isAppUrl(url)) return;
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url);
      }
    });
  });
}

function setupIpcRelay() {
  ipcMain.on("runtime:command", (event, command) => {
    const sender = event.sender;
    const senderIsWorker = sender === workerWindow?.webContents;
    if (senderIsWorker) return;
    if (workerWindow && !workerWindow.isDestroyed()) {
      workerWindow.webContents.send("runtime:command:to-worker", command);
    } else {
      pendingCommands.push(command);
    }
  });

  ipcMain.on("runtime:state:from-worker", (event, state) => {
    if (event.sender !== workerWindow?.webContents) return;
    uiWindow?.webContents.send("runtime:state:to-ui", state);
  });
}

/**
 * macOS only lets the app use the camera after the user allows it (System Settings → Privacy &
 * Security → Camera). Ask up front so the prompt appears even though capture runs in the hidden
 * worker window.
 */
async function ensureCameraAccess() {
  if (process.platform !== "darwin") return;
  const status = systemPreferences.getMediaAccessStatus("camera");
  if (status === "granted") return;
  if (status === "not-determined") {
    const granted = await systemPreferences.askForMediaAccess("camera");
    if (granted) return;
  }
  console.warn(
    "Camera access is not allowed. Enable Motomi under System Settings → Privacy & Security → Camera.",
  );
}

app.on("before-quit", () => {
  isQuitting = true;
  internalServer?.close();
});

app.on("activate", async () => {
  if (!uiWindow) {
    await createUiWindow();
    return;
  }
  uiWindow.show();
  uiWindow.focus();
});

app.whenReady().then(async () => {
  // Packaged builds get their icon from electron-builder; in dev, show it in the Dock too.
  if (isDev && process.platform === "darwin") {
    app.dock?.setIcon(path.join(__dirname, "..", "build", "icon.png"));
  }
  configureSessionPermissions();
  configureNavigationGuards();
  await startInternalServer();
  setupIpcRelay();
  await createUiWindow();
  await ensureCameraAccess();
  await createWorkerWindow();
});
