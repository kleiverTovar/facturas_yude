'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('yudeApp', {
  getVersion: () => ipcRenderer.invoke('yude:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('yude:check-updates'),
  installUpdate: () => ipcRenderer.invoke('yude:install-update'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('yude:update-status', listener);
    return () => ipcRenderer.removeListener('yude:update-status', listener);
  },
});
