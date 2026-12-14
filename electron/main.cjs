'use strict';

const { app, BrowserWindow, shell, ipcMain, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const isDevelopment = !app.isPackaged;
let mainWindow = null;

// 允许合成背景音乐在页面加载后自动播放，无需用户首次点击。
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function registerDataHandlers() {
  ipcMain.on('desktop:quit', (event) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    mainWindow.close();
  });
  ipcMain.handle('desktop:save-csv', async (event, payload) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      return { ok: false, canceled: true, error: 'invalid-window' };
    }
    const content = typeof payload?.content === 'string' ? payload.content : '';
    const suggestedName = typeof payload?.suggestedName === 'string'
      ? payload.suggestedName.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80)
      : 'playtest-records.csv';
    if (!content || content.length > 5_000_000) {
      return { ok: false, error: 'invalid-content' };
    }
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出试玩记录',
      defaultPath: suggestedName,
      filters: [{ name: 'CSV 文件', extensions: ['csv'] }]
    });
    if (result.canceled || !result.filePath) {
      return { ok: true, canceled: true };
    }
    await fs.writeFile(result.filePath, content, 'utf8');
    return { ok: true, canceled: false, filePath: result.filePath };
  });
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 720,
    show: false,
    backgroundColor: '#f7f3e8',
    title: '微型工坊',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDevelopment
    }
  });

  mainWindow = window;
  window.setMenuBarVisibility(false);
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    const currentUrl = window.webContents.getURL();
    if (url !== currentUrl) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        shell.openExternal(url);
      }
    }
  });

  window.loadFile(path.join(__dirname, '..', 'index.html'));
}

app.whenReady().then(() => {
  registerDataHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
