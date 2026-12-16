const { contextBridge, ipcRenderer } = require('electron');

const apiBaseArg = process.argv.find((arg) => arg.startsWith('--auralis-api-base='));
const apiBase = apiBaseArg ? apiBaseArg.slice('--auralis-api-base='.length) : 'http://127.0.0.1:43821';

contextBridge.exposeInMainWorld('auralisDesktop', {
  isDesktop: true,
  apiBase,
  openQqLoginWindow: () => ipcRenderer.invoke('auralis:qq-login'),
  openSpotifyAuth: (authUrl) => ipcRenderer.invoke('auralis:spotify-auth', authUrl),
  onMediaAction: (cb) => {
    const listener = (_evt, action) => cb(action);
    ipcRenderer.on('auralis:media-action', listener);
    return () => ipcRenderer.removeListener('auralis:media-action', listener);
  },
  toggleDesktopLyrics: () => ipcRenderer.invoke('auralis:desktop-lyrics-toggle'),
  updateDesktopLyrics: (payload) => ipcRenderer.send('auralis:desktop-lyrics-update', payload),
  resetDesktopLyricsPosition: () => ipcRenderer.send('auralis:desktop-lyrics-reset-pos'),
  setDesktopLyricsLock: (locked) => ipcRenderer.send('auralis:desktop-lyrics-set-lock', Boolean(locked)),
  onDesktopLyricsState: (cb) => {
    const listener = (_evt, open) => cb(Boolean(open));
    ipcRenderer.on('auralis:desktop-lyrics-state', listener);
    return () => ipcRenderer.removeListener('auralis:desktop-lyrics-state', listener);
  },
  onDesktopLyricsLockState: (cb) => {
    const listener = (_evt, locked) => cb(Boolean(locked));
    ipcRenderer.on('auralis:desktop-lyrics-lock-state', listener);
    return () => ipcRenderer.removeListener('auralis:desktop-lyrics-lock-state', listener);
  },
  windowMinimize: () => ipcRenderer.send('auralis:win-minimize'),
  windowMaximize: () => ipcRenderer.send('auralis:win-maximize'),
  windowClose: () => ipcRenderer.send('auralis:win-close'),
});
