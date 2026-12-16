import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, session, shell, Tray } from 'electron';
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
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

let mainWindow = null;
let lyricsWindow = null;
let lyricsClickThroughLocked = false;
let lastLyricsPayload = null;
let appTray = null;
let isQuitting = false;
let localServer = null;
let localApiBase = `http://127.0.0.1:${PREFERRED_PORT}`;
let pendingSpotifyResolve = null;

function serveStaticDist(req, reqUrl, res) {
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
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const stat = fs.statSync(targetFile);
  const rangeHeader = req.headers?.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mime);

  if (rangeHeader && stat.size > 0) {
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(targetFile, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.statusCode = 200;
  res.setHeader('Content-Length', String(stat.size));
  fs.createReadStream(targetFile).pipe(res);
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
<title>VinylFM — Spotify Connected</title>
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
    <p>${error ? `Spotify returned: ${error}` : 'Authorization succeeded. You may close this browser tab and return to VinylFM.'}</p>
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

        serveStaticDist(req, reqUrl, res);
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
    title: 'VinylFM — 3D Vinyl Listening Room',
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

function notifyDesktopLyricsState(open) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('auralis:desktop-lyrics-state', open);
  }
}

function notifyDesktopLyricsLockState(locked) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('auralis:desktop-lyrics-lock-state', Boolean(locked));
  }
}

function getLyricsBoundsFile() {
  return path.join(app.getPath('userData'), 'desktop-lyrics-bounds.json');
}

function loadSavedLyricsBounds(area) {
  const defaultW = Math.min(880, Math.max(580, Math.round(area.width * 0.56)));
  const defaultH = 148;
  const fallback = {
    width: defaultW,
    height: defaultH,
    x: Math.round(area.x + (area.width - defaultW) / 2),
    y: Math.round(area.y + area.height - defaultH - 30),
  };
  try {
    const file = getLyricsBoundsFile();
    if (!fs.existsSync(file)) return fallback;
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    const w = Math.max(420, Math.min(area.width, Number(saved.width) || defaultW));
    const h = Math.max(108, Math.min(360, Number(saved.height) || defaultH));
    const x = Math.max(area.x - 40, Math.min(area.x + area.width - 140, Number(saved.x) ?? fallback.x));
    const y = Math.max(area.y, Math.min(area.y + area.height - 80, Number(saved.y) ?? fallback.y));
    return { width: Math.round(w), height: Math.round(h), x: Math.round(x), y: Math.round(y) };
  } catch {
    return fallback;
  }
}

function saveLyricsBounds(bounds) {
  try {
    fs.writeFileSync(getLyricsBoundsFile(), JSON.stringify(bounds), 'utf8');
  } catch {
    // ignore write error
  }
}

function resetDesktopLyricsBounds() {
  if (!lyricsWindow || lyricsWindow.isDestroyed()) return;
  const area = screen.getPrimaryDisplay().workArea;
  const winW = Math.min(880, Math.max(580, Math.round(area.width * 0.56)));
  const winH = 148;
  const next = {
    width: winW,
    height: winH,
    x: Math.round(area.x + (area.width - winW) / 2),
    y: Math.round(area.y + area.height - winH - 30),
  };
  lyricsWindow.setBounds(next);
  saveLyricsBounds(next);
}

function setDesktopLyricsLock(locked) {
  lyricsClickThroughLocked = Boolean(locked);
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.setIgnoreMouseEvents(lyricsClickThroughLocked, { forward: true });
    lyricsWindow.webContents.send('auralis:desktop-lyrics-lock', lyricsClickThroughLocked);
  }
  notifyDesktopLyricsLockState(lyricsClickThroughLocked);
  refreshTrayMenu();
}

function openDesktopLyricsWindow() {
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.showInactive();
    notifyDesktopLyricsState(true);
    notifyDesktopLyricsLockState(lyricsClickThroughLocked);
    return true;
  }

  const area = screen.getPrimaryDisplay().workArea;
  const bounds = loadSavedLyricsBounds(area);

  lyricsWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 420,
    minHeight: 108,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, 'lyrics-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  lyricsWindow.setAlwaysOnTop(true, 'screen-saver');
  lyricsClickThroughLocked = false;

  let saveTimer = null;
  const scheduleBoundsSave = () => {
    if (!lyricsWindow || lyricsWindow.isDestroyed()) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (lyricsWindow && !lyricsWindow.isDestroyed()) {
        saveLyricsBounds(lyricsWindow.getBounds());
      }
    }, 350);
  };
  lyricsWindow.on('moved', scheduleBoundsSave);
  lyricsWindow.on('resized', scheduleBoundsSave);

  void lyricsWindow.loadFile(path.join(__dirname, 'desktop-lyrics.html'));
  lyricsWindow.webContents.on('did-finish-load', () => {
    if (lastLyricsPayload && lyricsWindow && !lyricsWindow.isDestroyed()) {
      lyricsWindow.webContents.send('auralis:desktop-lyrics-data', lastLyricsPayload);
    }
  });
  lyricsWindow.on('closed', () => {
    clearTimeout(saveTimer);
    lyricsWindow = null;
    lyricsClickThroughLocked = false;
    notifyDesktopLyricsState(false);
    notifyDesktopLyricsLockState(false);
    refreshTrayMenu();
  });

  notifyDesktopLyricsState(true);
  notifyDesktopLyricsLockState(false);
  refreshTrayMenu();
  return true;
}

function closeDesktopLyricsWindow() {
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.close();
    lyricsWindow = null;
  }
  lyricsClickThroughLocked = false;
  notifyDesktopLyricsState(false);
  refreshTrayMenu();
  return false;
}

function toggleDesktopLyricsWindow() {
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    return closeDesktopLyricsWindow();
  }
  return openDesktopLyricsWindow();
}

function refreshTrayMenu() {
  if (!appTray) return;
  const lyricsOpen = Boolean(lyricsWindow && !lyricsWindow.isDestroyed());
  appTray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Show VinylFM',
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
        label: lyricsOpen ? 'Hide Desktop Lyrics' : 'Show Desktop Lyrics',
        click: () => toggleDesktopLyricsWindow(),
      },
      {
        label: lyricsClickThroughLocked
          ? 'Unlock Desktop Lyrics (Ctrl+Alt+L)'
          : 'Lock Desktop Lyrics Click-Through (Ctrl+Alt+L)',
        enabled: lyricsOpen,
        click: () => setDesktopLyricsLock(!lyricsClickThroughLocked),
      },
      {
        label: 'Reset Desktop Lyrics Position',
        enabled: lyricsOpen,
        click: () => resetDesktopLyricsBounds(),
      },
      { type: 'separator' },
      {
        label: 'Quit VinylFM',
        click: () => {
          isQuitting = true;
          closeDesktopLyricsWindow();
          app.quit();
        },
      },
    ])
  );
}

function setupSystemTrayAndMediaKeys() {
  const iconPng = path.join(APP_ROOT, 'build', 'icon.png');
  const iconIco = path.join(APP_ROOT, 'build', 'icon.ico');
  const iconPath = fs.existsSync(iconPng) ? iconPng : iconIco;

  if (fs.existsSync(iconPath)) {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
    appTray = new Tray(img);
    appTray.setToolTip('VinylFM — 3D Vinyl Listening Room');
    refreshTrayMenu();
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
    globalShortcut.register('CommandOrControl+Alt+L', () => {
      if (lyricsWindow && !lyricsWindow.isDestroyed()) {
        setDesktopLyricsLock(!lyricsClickThroughLocked);
      }
    });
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

  // Desktop Floating Transparent Lyrics IPC
  ipcMain.handle('auralis:desktop-lyrics-toggle', () => toggleDesktopLyricsWindow());
  ipcMain.on('auralis:desktop-lyrics-update', (_evt, payload) => {
    lastLyricsPayload = payload;
    if (lyricsWindow && !lyricsWindow.isDestroyed()) {
      lyricsWindow.webContents.send('auralis:desktop-lyrics-data', payload);
    }
  });
  ipcMain.on('auralis:lyrics-toggle-lock', () => setDesktopLyricsLock(!lyricsClickThroughLocked));
  ipcMain.on('auralis:desktop-lyrics-set-lock', (_evt, locked) => setDesktopLyricsLock(Boolean(locked)));
  ipcMain.on('auralis:desktop-lyrics-reset-pos', () => resetDesktopLyricsBounds());
  ipcMain.on('auralis:lyrics-close', () => closeDesktopLyricsWindow());
  ipcMain.on('auralis:lyrics-media-action', (_evt, action) => sendMediaAction(action));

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
    const videoRangeRes = await fetch(`${apiBase}/scenes/malibu-sunset.mp4`, {
      headers: { Range: 'bytes=0-1023' },
    });
    console.log(
      JSON.stringify({
        ok: Boolean(
          health?.ok &&
            health?.desktop &&
            ncmKey?.data?.unikey &&
            qqQr?.qrImg &&
            indexRes.ok &&
            videoRangeRes.status === 206 &&
            videoRangeRes.headers.get('content-type') === 'video/mp4'
        ),
        apiBase,
        health,
        hasNcmKey: Boolean(ncmKey?.data?.unikey),
        hasQqQr: Boolean(qqQr?.qrImg?.startsWith('data:image/png')),
        indexStatus: indexRes.status,
        videoRangeStatus: videoRangeRes.status,
        videoMime: videoRangeRes.headers.get('content-type'),
      })
    );
    localServer?.close();
    app.exit(0);
  } catch (err) {
    console.error('[VinylFM smoke-test failed]', err);
    localServer?.close();
    app.exit(1);
  }
}

app.setAppUserModelId('com.vinylfm.desktop');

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
  closeDesktopLyricsWindow();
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
