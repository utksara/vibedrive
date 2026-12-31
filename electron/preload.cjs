const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vibeDriveDesktop', {
  isDesktop: true,
  readStaticBin: (fileName) => ipcRenderer.invoke('vibedrive:read-static-bin', fileName),
  listLocalMusic: () => ipcRenderer.invoke('vibedrive:list-music'),
  readLocalMusicFile: (filePath) => ipcRenderer.invoke('vibedrive:read-music-file', filePath),
  pickMusicFile: () => ipcRenderer.invoke('vibedrive:pick-music-file'),

  // Signed-in system Chrome YouTube launcher + in-app persistent YouTube controls
  openInChrome: (opts) => ipcRenderer.invoke('vibedrive:open-in-chrome', opts),
  resetChromeTrack: () => ipcRenderer.invoke('vibedrive:reset-chrome-track'),
  playYouTube: (opts) => ipcRenderer.invoke('vibedrive:yt-play', opts),
  stopYouTube: () => ipcRenderer.invoke('vibedrive:yt-stop'),
  setYouTubeAudio: (opts) => ipcRenderer.invoke('vibedrive:yt-audio', opts),
  toggleYouTubeWindow: () => ipcRenderer.invoke('vibedrive:yt-toggle-window'),
  openExternalUrl: (url) => ipcRenderer.invoke('vibedrive:open-external', url),
  onYouTubeStatus: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('vibedrive:yt-status', handler);
    return () => ipcRenderer.removeListener('vibedrive:yt-status', handler);
  }
});
