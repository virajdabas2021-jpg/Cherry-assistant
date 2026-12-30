import { app, BrowserWindow, globalShortcut, ipcMain, Menu, Tray, nativeImage } from 'electron';
import path from 'node:path';
import { executeValidatedAction, type DesktopActionPayload } from './actions';
import { LocalWakeWordBridge } from './wakeWordBridge';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let wakeBridge: LocalWakeWordBridge | null = null;
let isMuted = false;

const isDev = process.env.NODE_ENV !== 'production';

function createDesktopWindow(): void {
  mainWindow = new BrowserWindow({
    width: 320,
    height: 360,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Always accessible across Windows virtual desktops
  mainWindow.setAlwaysOnTop(true, 'floating');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // Allow mouse click-through on transparent padding around the character
  ipcMain.on('cherry:set-ignore-mouse', (_event, ignore: boolean) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000/?mode=desktop-overlay');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
      query: { mode: 'desktop-overlay' },
    });
  }
}

function createSystemTray(): void {
  // Replace with your 32x32 .ico/.png cherry icon asset during packaging
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('CHERRY — Hands-Free Desktop Assistant');

  const rebuildMenu = () => {
    const menu = Menu.buildFromTemplate([
      {
        label: isMuted ? 'Unmute "Hey Cherry"' : 'Mute "Hey Cherry"',
        click: () => toggleMute(),
      },
      {
        label: 'Show / Hide Character',
        click: () => {
          if (!mainWindow) return;
          if (mainWindow.isVisible()) mainWindow.hide();
          else mainWindow.show();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit CHERRY',
        click: () => app.quit(),
      },
    ]);
    tray?.setContextMenu(menu);
  };

  rebuildMenu();
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function toggleMute(): void {
  isMuted = !isMuted;
  wakeBridge?.setMuted(isMuted);
  mainWindow?.webContents.send('cherry:mute-changed', isMuted);
}

app.whenReady().then(() => {
  createDesktopWindow();
  createSystemTray();

  // Start offline wake-word worker independently from Gemini API
  wakeBridge = new LocalWakeWordBridge({
    engine: 'openwakeword', // or 'porcupine'
    keyword: 'hey_cherry',
    onWakeDetected: () => {
      if (!isMuted) {
        mainWindow?.webContents.send('cherry:wake-detected', {
          timestamp: new Date().toISOString(),
        });
      }
    },
  });
  wakeBridge.start();

  // Global keyboard shortcut for instant privacy mute
  globalShortcut.register('CommandOrControl+Shift+M', toggleMute);

  // Strict validated desktop action IPC handler
  ipcMain.handle('cherry:execute-action', async (_event, payload: DesktopActionPayload) => {
    return executeValidatedAction(payload);
  });

  ipcMain.handle('cherry:set-muted', (_event, nextMuted: boolean) => {
    isMuted = Boolean(nextMuted);
    wakeBridge?.setMuted(isMuted);
    return isMuted;
  });

  ipcMain.handle('cherry:get-app-version', () => app.getVersion());
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  wakeBridge?.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
