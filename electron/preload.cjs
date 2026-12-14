'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// The game remains a plain browser-compatible application. Future Steamworks
// achievements/cloud saves can be exposed here without granting the renderer
// direct Node.js access.
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  isDesktop: true,
  version: '0.8.0',
  saveCsv: async function (content, suggestedName) {
    return ipcRenderer.invoke('desktop:save-csv', { content, suggestedName });
  },
  quit: function () {
    ipcRenderer.send('desktop:quit');
  },
  steam: {
    available: false,
    status: 'not-configured',
    achievements: false,
    cloudSaves: false
  }
});
