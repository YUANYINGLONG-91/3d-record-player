const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('auralisDesktopLyrics', {
  onLyricUpdate: (cb) => {
    const listener = (_evt, payload) => cb(payload);
    ipcRenderer.on('auralis:desktop-lyrics-data', listener);
    return () => ipcRenderer.removeListener('auralis:desktop-lyrics-data', listener);
  },
  onLockChange: (cb) => {
    const listener = (_evt, locked) => cb(Boolean(locked));
    ipcRenderer.on('auralis:desktop-lyrics-lock', listener);
    return () => ipcRenderer.removeListener('auralis:desktop-lyrics-lock', listener);
  },
  sendMediaAction: (action) => ipcRenderer.send('auralis:lyrics-media-action', action),
  toggleLock: () => ipcRenderer.send('auralis:lyrics-toggle-lock'),
  closeWindow: () => ipcRenderer.send('auralis:lyrics-close'),
});
