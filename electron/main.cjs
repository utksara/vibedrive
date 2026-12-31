const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.webm']);
const YT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let mainWin = null;
let ytWin = null;
let ytPollTimer = null;
let isQuitting = false;
let ytState = {
  videoId: null,
  volume: 0.65,
  muted: false,
  endedReported: false
};
let lastChromeVideoId = null;

// Locate user's normal installed Google Chrome (uses their signed-in profile — NOT incognito!)
function findSystemChromePath() {
  if (process.platform === 'win32') {
    const candidates = [
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['LOCALAPPDATA'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ];
    for (const p of candidates) {
      if (p && fs.existsSync(p)) return p;
    }
  } else if (process.platform === 'darwin') {
    const p = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (fs.existsSync(p)) return p;
  } else {
    for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

function openTrackInSignedInChrome(videoId, forceReopen = false) {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return { ok: false, reason: 'Invalid YouTube ID' };
  }
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  if (!forceReopen && lastChromeVideoId === videoId) {
    return { ok: true, url, reused: true };
  }
  lastChromeVideoId = videoId;

  const chromeBin = findSystemChromePath();
  try {
    if (chromeBin) {
      // Launch normal Google Chrome with NO incognito/profile override -> uses user's signed-in profile (no ads!)
      const child = spawn(chromeBin, [url], { detached: true, stdio: 'ignore' });
      child.unref();
    } else {
      shell.openExternal(url);
    }
    // Keep VibeDrive game window focused right after opening Chrome tab in background
    setTimeout(() => {
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.focus();
      }
    }, 650);
    return { ok: true, url, browser: chromeBin ? 'Chrome' : 'Default Browser' };
  } catch (err) {
    shell.openExternal(url);
    return { ok: true, url, browser: 'Default Browser' };
  }
}

function getMusicDirectories() {
  const dirs = [];
  if (app.isPackaged) {
    const exeDir = path.dirname(app.getPath('exe'));
    dirs.push(path.join(exeDir, 'music'));
    dirs.push(path.join(exeDir, '..', 'music'));
    dirs.push(path.join(exeDir, '..', '..', 'music'));
    dirs.push(path.join(exeDir, '..', '..', '..', 'music'));
    dirs.push(path.join(process.resourcesPath, 'music'));
  } else {
    dirs.push(path.join(__dirname, '..', 'music'));
  }
  return dirs;
}

function scanLocalMusicFiles() {
  const found = {};
  for (const dir of getMusicDirectories()) {
    try {
      if (!fs.existsSync(dir)) continue;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!AUDIO_EXTENSIONS.has(ext)) continue;
        const base = path.basename(entry.name, ext).toLowerCase().replace(/[^a-z0-9]+/g, '_');
        if (!found[base]) {
          found[base] = path.join(dir, entry.name);
        }
      }
    } catch {
      // Ignore inaccessible candidate directories
    }
  }
  return found;
}

function sendYouTubeStatus(payload) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('vibedrive:yt-status', payload);
  }
}

function ensureYouTubeWindow() {
  if (ytWin && !ytWin.isDestroyed()) return ytWin;

  ytWin = new BrowserWindow({
    width: 480,
    height: 620,
    show: false,
    title: 'VibeDrive Radio — YouTube Player (Close to hide in background)',
    backgroundColor: '#0f0f14',
    autoHideMenuBar: true,
    webPreferences: {
      partition: 'persist:vibedrive_yt',
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  ytWin.setMenuBarVisibility(false);
  ytWin.webContents.setUserAgent(YT_USER_AGENT);

  // Closing the mini-window hides it back to background rather than stopping music
  ytWin.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      ytWin.hide();
      sendYouTubeStatus({ windowVisible: false });
    }
  });

  ytWin.on('show', () => sendYouTubeStatus({ windowVisible: true }));
  ytWin.on('hide', () => sendYouTubeStatus({ windowVisible: false }));

  ytWin.webContents.on('did-fail-load', (_e, errorCode, errorDesc, validatedURL) => {
    if (errorCode === -3 || !validatedURL || validatedURL === 'about:blank') return;
    sendYouTubeStatus({ status: 'error', reason: errorDesc || 'Network error' });
  });

  ytWin.webContents.on('did-finish-load', () => {
    if (!ytState.videoId) return;
    syncYouTubePlayback();
  });

  if (!ytPollTimer) {
    ytPollTimer = setInterval(() => {
      if (ytWin && !ytWin.isDestroyed() && ytState.videoId) {
        syncYouTubePlayback();
      }
    }, 900);
  }

  return ytWin;
}

async function syncYouTubePlayback() {
  if (!ytWin || ytWin.isDestroyed() || !ytState.videoId) return;
  const vol = Math.max(0, Math.min(1, Number(ytState.volume) || 0));
  const muted = Boolean(ytState.muted);

  try {
    const info = await ytWin.webContents.executeJavaScript(`
      (function() {
        const v = document.querySelector('video');
        if (!v) return { found: false };
        v.volume = ${vol};
        v.muted = ${muted};
        if (v.paused && !v.ended && v.readyState >= 2 && v.currentTime < 1.5) {
          v.play().catch(function(){});
        }
        return {
          found: true,
          paused: v.paused,
          ended: v.ended,
          currentTime: v.currentTime || 0,
          duration: isFinite(v.duration) ? v.duration : 0
        };
      })()
    `);

    if (!info || !info.found) return;

    if (info.ended && !ytState.endedReported) {
      ytState.endedReported = true;
      sendYouTubeStatus({ status: 'ended', videoId: ytState.videoId });
    } else if (!info.paused && info.currentTime > 0) {
      sendYouTubeStatus({
        status: 'playing',
        videoId: ytState.videoId,
        currentTime: info.currentTime,
        duration: info.duration
      });
    }
  } catch {
    // Page navigating or unloaded
  }
}

function stopYouTubePlayback() {
  ytState.videoId = null;
  ytState.endedReported = false;
  if (ytWin && !ytWin.isDestroyed()) {
    ytWin.webContents.setAudioMuted(true);
    ytWin.loadURL('about:blank').catch(() => {});
  }
  sendYouTubeStatus({ status: 'stopped' });
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'VibeDrive: Pune',
    backgroundColor: '#090d1a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  mainWin.setMenuBarVisibility(false);

  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (fs.existsSync(distIndex)) {
    mainWin.loadFile(distIndex);
  } else {
    mainWin.loadURL('http://localhost:5173');
  }

  mainWin.on('closed', () => {
    isQuitting = true;
    if (ytPollTimer) {
      clearInterval(ytPollTimer);
      ytPollTimer = null;
    }
    if (ytWin && !ytWin.isDestroyed()) {
      ytWin.destroy();
      ytWin = null;
    }
    mainWin = null;
  });

  mainWin.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWin.setFullScreen(!mainWin.isFullScreen());
      event.preventDefault();
    }
  });
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

app.on('before-quit', () => {
  isQuitting = true;
  if (ytPollTimer) {
    clearInterval(ytPollTimer);
    ytPollTimer = null;
  }
});

app.whenReady().then(() => {
  const ALLOWED_STATIC_BINS = new Set(['heightfield.bin', 'terrain_scatter.bin']);
  ipcMain.handle('vibedrive:read-static-bin', async (_event, fileName) => {
    if (!ALLOWED_STATIC_BINS.has(fileName)) return null;
    const candidates = [
      path.join(__dirname, '..', 'dist', 'static', fileName),
      path.join(__dirname, '..', 'public', 'static', fileName)
    ];
    for (const p of candidates) {
      try {
        if (fs.existsSync(p)) {
          const buf = await fs.promises.readFile(p);
          return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        }
      } catch {
        // Try next candidate
      }
    }
    return null;
  });

  ipcMain.handle('vibedrive:list-music', () => scanLocalMusicFiles());

  ipcMain.handle('vibedrive:read-music-file', async (_event, filePath) => {
    try {
      const normalized = path.resolve(filePath);
      const allowedDirs = getMusicDirectories().map((d) => path.resolve(d));
      const inAllowed = allowedDirs.some((d) => normalized.startsWith(d + path.sep));
      if (!inAllowed) return null;
      const buf = await fs.promises.readFile(normalized);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    } catch {
      return null;
    }
  });

  ipcMain.handle('vibedrive:pick-music-file', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select an audio track for VibeDrive Radio',
      properties: ['openFile'],
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'] }]
    });
    if (res.canceled || !res.filePaths.length) return null;
    const chosen = res.filePaths[0];
    const buf = await fs.promises.readFile(chosen);
    return {
      name: path.basename(chosen),
      buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    };
  });

  // Open YouTube track directly in user's real signed-in Chrome browser (uses YouTube Premium / no ads!)
  ipcMain.handle('vibedrive:open-in-chrome', (_event, { videoId, forceReopen }) => {
    stopYouTubePlayback();
    return openTrackInSignedInChrome(videoId, Boolean(forceReopen));
  });

  ipcMain.handle('vibedrive:reset-chrome-track', () => {
    lastChromeVideoId = null;
    return { ok: true };
  });

  // Online YouTube / YouTube Music background player controls (persistent login, NOT incognito)
  ipcMain.handle('vibedrive:yt-play', async (_event, { videoId, volume, muted, service }) => {
    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return { ok: false, reason: 'Invalid YouTube ID' };
    }
    const win = ensureYouTubeWindow();
    ytState.videoId = videoId;
    ytState.volume = typeof volume === 'number' ? volume : ytState.volume;
    ytState.muted = Boolean(muted);
    ytState.endedReported = false;
    win.webContents.setAudioMuted(ytState.muted);

    const host = service === 'ytmusic' ? 'https://music.youtube.com' : 'https://www.youtube.com';
    const url = `${host}/watch?v=${videoId}`;
    sendYouTubeStatus({ status: 'loading', videoId });

    try {
      await win.loadURL(url);
      return { ok: true, url };
    } catch (err) {
      // ERR_ABORTED (-3) means user switched track or switched to Offline mid-load — not an error
      if (err?.code === 'ERR_ABORTED' || err?.errno === -3) {
        return { ok: true, superseded: true };
      }
      sendYouTubeStatus({ status: 'error', reason: err?.message || 'Load failed' });
      return { ok: false, reason: err?.message || 'Load failed' };
    }
  });

  ipcMain.handle('vibedrive:yt-stop', () => {
    stopYouTubePlayback();
    return { ok: true };
  });

  ipcMain.handle('vibedrive:yt-audio', (_event, { volume, muted }) => {
    if (typeof volume === 'number') ytState.volume = Math.max(0, Math.min(1, volume));
    if (typeof muted === 'boolean') ytState.muted = muted;
    if (ytWin && !ytWin.isDestroyed()) {
      ytWin.webContents.setAudioMuted(ytState.muted);
      syncYouTubePlayback();
    }
    return { ok: true };
  });

  ipcMain.handle('vibedrive:yt-toggle-window', () => {
    const win = ensureYouTubeWindow();
    if (win.isVisible()) {
      win.hide();
      return { visible: false };
    } else {
      win.show();
      return { visible: true };
    }
  });

  ipcMain.handle('vibedrive:open-external', (_event, url) => {
    if (typeof url === 'string' && /^https:\/\/(www\.|music\.)?youtube\.com\//.test(url)) {
      shell.openExternal(url);
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
