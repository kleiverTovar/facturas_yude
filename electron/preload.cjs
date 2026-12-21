/**
 * Preload de Yude Facturas (Electron).
 *
 * Se ejecuta en el contexto entre el proceso main y el renderer. Con
 * contextIsolation + sandbox expone una API limitada al cliente a través de
 * window.electronAPI, sin exponer Node.js completo (seguridad).
 *
 * Canales expuestos:
 *  - electronAPI.downloadUpdate(url)  → descarga el ZIP en el main (Node.js)
 *                                       y deja un marcador para instalar al cerrar.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  downloadUpdate: async (url) => {
    const result = await ipcRenderer.invoke('download-update', url);
    return result === true;
  },
});
