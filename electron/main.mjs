import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, session, shell, Tray } from 'electron';
import { handleMusicBridgeRequest } from './services/musicServer.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(APP_ROOT, 'dist');
const PREFERRED_PORT = 43821;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

let mainWindow = null;
let appTray = null;
let isQuitting = false;
let localServer = null;
let localApiBase = `http://127.0.0.1:${PREFERRED_PORT}`;
let pendingSpotifyResolve = null;

function serveStaticDist(reqUrl, res) {
  let relPath = decodeURIComponent(reqUrl.pathname || '/');
  if (relPath === '/') relPath = '/index.html';

  const resolvedDist = path.resolve(DIST_DIR);
  let targetFile = path.resolve(resolvedDist, `.${relPath}`);

  if (!targetFile.startsWith(resolvedDist)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    targetFile = path.join(resolvedDist, 'index.html');
  }

  if (!fs.existsSync(targetFile)) {
    res.statusCode = 404;
    res.end('Renderer bundle not found. Run npm run build first.');
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  res.end(fs.readFileSync(targetFile));
}

function handleSpotifyCallback(reqUrl, res) {
  const code = reqUrl.searchParams.get('code') || undefined;
  const error = reqUrl.searchParams.get('error') || undefined;

  if (pendingSpotifyResolve) {
    const resolve = pendingSpotifyResolve;
    pendingSpotifyResolve = null;
    resolve(error ? { error } : { code });
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>AURALIS — Spotify Connected</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0e0c0a; color:#f4efe6; font-family:system-ui,sans-serif; }
  .card { padding:28px 34px; border-radius:18px; background:#191512; border:1px solid rgba(224,159,62,0.35); text-align:center; max-width:420px; }
  h2 { margin:0 0 8px; color:#f5c774; }
  p { margin:0; font-size:14px; color:#b8ada0; line-height:1.5; }
</style>
</head>
<body>
  <div class="card">
    <h2>${error ? 'Spotify Sign-In Cancelled' : 'Spotify Connected'}</h2>
    <p>${error ? `Spotify returned: ${error}` : 'Authorization succeeded. You may close this browser tab and return to AURALIS 3D Record Player.'}</p>
  </div>
  <script>setTimeout(() => window.close(), 1600);</script>
</body>
</html>`);
}

function startEmbeddedServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname === '/spotify-callback') {
          handleSpotifyCallback(reqUrl, res);
          return;
        }

        const handled = await handleMusicBridgeRequest(req, res, undefined, { desktop: true });
        if (handled) return;

        serveStaticDist(reqUrl, res);
      } catch (err) {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: String(err?.message || err) }));
        }
      }
    });

    const listenOnPort = (port) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port === PREFERRED_PORT) {
          listenOnPort(0);
        } else {
          reject(err);
        }
      });

      server.listen(port, '127.0.0.1', () => {
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : port;
        localServer = server;
        localApiBase = `http://127.0.0.1:${actualPort}`;
        resolve(localApiBase);
      });
    };

    listenOnPort(PREFERRED_PORT);
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    backgroundColor: '#0e0c0a',
    title: 'AURALIS — 3D Record Player',
    icon: path.join(APP_ROOT, 'build', 'icon.ico'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: [`--auralis-api-base=${localApiBase}`],
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadURL(localApiBase);
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting && appTray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendMediaAction(action) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('auralis:media-action', action);
  }
}

function setupSystemTrayAndMediaKeys() {
  const iconPng = path.join(APP_ROOT, 'build', 'icon.png');
  const iconIco = path.join(APP_ROOT, 'build', 'icon.ico');
  const iconPath = fs.existsSync(iconPng) ? iconPng : iconIco;

  if (fs.existsSync(iconPath)) {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
    appTray = new Tray(img);
    appTray.setToolTip('AURALIS — 3D Record Player');
    appTray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Show AURALIS 3D',
          click: () => {
            if (!mainWindow) createMainWindow();
            mainWindow?.show();
            mainWindow?.focus();
          },
        },
        { type: 'separator' },
        { label: 'Play / Pause', click: () => sendMediaAction('toggle-play') },
        { label: 'Previous Track', click: () => sendMediaAction('prev') },
        { label: 'Next Track', click: () => sendMediaAction('next') },
        { type: 'separator' },
        {
          label: 'Quit AURALIS',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ])
    );
    appTray.on('click', () => {
      if (!mainWindow) {
        createMainWindow();
      } else if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
      }
    });
  }

  try {
    globalShortcut.register('MediaPlayPause', () => sendMediaAction('toggle-play'));
    globalShortcut.register('MediaNextTrack', () => sendMediaAction('next'));
    globalShortcut.register('MediaPreviousTrack', () => sendMediaAction('prev'));
  } catch {
    // Ignore if another media app exclusively locks media keys
  }
}

function registerIpcHandlers() {
  ipcMain.on('auralis:win-minimize', () => mainWindow?.minimize());
  ipcMain.on('auralis:win-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('auralis:win-close', () => mainWindow?.close());

  ipcMain.handle('auralis:spotify-auth', async (_evt, authUrl) => {
    if (pendingSpotifyResolve) {
      pendingSpotifyResolve({ error: 'Replaced by a newer login request' });
      pendingSpotifyResolve = null;
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        if (pendingSpotifyResolve === wrappedResolve) {
          pendingSpotifyResolve = null;
          resolve({ error: 'Spotify login timed out' });
        }
      }, 180000);

      const wrappedResolve = (result) => {
        clearTimeout(timeout);
        resolve(result);
      };

      pendingSpotifyResolve = wrappedResolve;
      void shell.openExternal(String(authUrl));
    });
  });

  ipcMain.handle('auralis:qq-login', async () => {
    const authPartition = 'persist:qq-music-auth';
    const authSession = session.fromPartition(authPartition);

    const loginWin = new BrowserWindow({
      width: 1020,
      height: 740,
      parent: mainWindow || undefined,
      title: 'QQ Music — Scan QR to Sign In',
      backgroundColor: '#121212',
      autoHideMenuBar: true,
      webPreferences: {
        partition: authPartition,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await loginWin.loadURL('https://y.qq.com/');

    return new Promise((resolve) => {
      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        clearInterval(poller);
        if (!loginWin.isDestroyed()) loginWin.close();
        resolve(val);
      };

      const poller = setInterval(async () => {
        try {
          if (loginWin.isDestroyed()) {
            finish(null);
            return;
          }
          const cookies = await authSession.cookies.get({ domain: 'qq.com' });
          const hasKey = cookies.some((c) => (c.name === 'qm_keyst' || c.name === 'qqmusic_key') && c.value);
          const hasUin = cookies.some((c) => (c.name === 'uin' || c.name === 'wxuin' || c.name === 'p_uin') && c.value);
          if (hasKey && hasUin) {
            const cookieStr = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
            let profile;
            try {
              const pr = await fetch(`${localApiBase}/qq/profile`, {
                headers: { 'X-QQ-Cookie': cookieStr },
              });
              if (pr.ok) {
                const pd = await pr.json();
                profile = pd?.profile;
              }
            } catch {
              // ignore profile fetch failure
            }
            finish({ cookie: cookieStr, profile });
          }
        } catch {
          // ignore transient session read error
        }
      }, 1200);

      loginWin.on('closed', () => finish(null));
    });
  });
}

async function runSmokeTest() {
  try {
    const apiBase = await startEmbeddedServer();
    const health = await (await fetch(`${apiBase}/health`)).json();
    const ncmKey = await (await fetch(`${apiBase}/ncm/login/qr/key?timestamp=${Date.now()}`)).json();
    const qqQr = await (await fetch(`${apiBase}/qq/qr/create`)).json();
    const indexRes = await fetch(`${apiBase}/`);
    console.log(
      JSON.stringify({
        ok: Boolean(health?.ok && health?.desktop && ncmKey?.data?.unikey && qqQr?.qrImg && indexRes.ok),
        apiBase,
        health,
        hasNcmKey: Boolean(ncmKey?.data?.unikey),
        hasQqQr: Boolean(qqQr?.qrImg?.startsWith('data:image/png')),
        indexStatus: indexRes.status,
      })
    );
    localServer?.close();
    app.exit(0);
  } catch (err) {
    console.error('[AURALIS smoke-test failed]', err);
    localServer?.close();
    app.exit(1);
  }
}

app.setAppUserModelId('com.auralis.recordplayer');

app.whenReady().then(async () => {
  if (process.argv.includes('--smoke-test')) {
    await runSmokeTest();
    return;
  }

  await startEmbeddedServer();
  registerIpcHandlers();
  createMainWindow();
  setupSystemTrayAndMediaKeys();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  appTray?.destroy();
  appTray = null;
  localServer?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    localServer?.close();
    app.quit();
  }
});
