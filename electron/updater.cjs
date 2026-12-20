'use strict';

const { app, dialog, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');

const STARTUP_DELAY_MS = 10 * 1000;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // cada 4 horas

let getMainWindow = () => null;
let writeLog = () => {};
let initialized = false;
let manualCheck = false;
let downloading = false;
let downloaded = false;
let downloadedVersion = null;

function log(message) {
  writeLog(`[update] ${message}`);
}

function sendStatus(payload) {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send('yude:update-status', payload);
  }
}

function showMessage(options) {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) {
    return dialog.showMessageBox(win, options);
  }
  return dialog.showMessageBox(options);
}

async function promptDownload(info) {
  const { response } = await showMessage({
    type: 'info',
    title: 'Actualización disponible',
    message: `Hay una versión nueva disponible (${info.version}).`,
    detail:
      'Puedes descargarla ahora mientras sigues usando la aplicación. ' +
      'Se instalará al cerrar y volver a abrir Yude Facturas.',
    buttons: ['Descargar ahora', 'Más tarde'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0) return;

  downloading = true;
  sendStatus({ state: 'downloading', version: info.version, percent: 0 });
  try {
    await autoUpdater.downloadUpdate();
  } catch (err) {
    downloading = false;
    log(`No se pudo descargar la actualización: ${err instanceof Error ? err.message : err}`);
    sendStatus({
      state: 'error',
      message: 'No se pudo descargar la actualización. Revisa tu conexión a internet.',
    });
  }
}

async function promptInstall(info) {
  const version = info?.version ?? downloadedVersion;
  downloaded = true;
  downloadedVersion = version;
  sendStatus({ state: 'downloaded', version });

  const { response } = await showMessage({
    type: 'info',
    title: 'Actualización lista',
    message: `La versión ${version ?? 'nueva'} ya está lista para instalarse.`,
    detail: 'La aplicación se reiniciará para aplicar la actualización. Tus datos no se pierden.',
    buttons: ['Reiniciar e instalar', 'Al cerrar la aplicación'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response === 0) {
    autoUpdater.quitAndInstall();
  }
}

function registerIpcHandlers() {
  ipcMain.handle('yude:get-version', () => app.getVersion());

  ipcMain.handle('yude:check-updates', async () => {
    if (!app.isPackaged) {
      return { state: 'disabled', message: 'Las actualizaciones solo funcionan en la app instalada.' };
    }
    if (downloaded) {
      sendStatus({ state: 'downloaded', version: downloadedVersion });
      return { state: 'downloaded', version: downloadedVersion };
    }
    if (downloading) {
      sendStatus({ state: 'downloading' });
      return { state: 'downloading' };
    }

    manualCheck = true;
    sendStatus({ state: 'checking' });
    try {
      await autoUpdater.checkForUpdates();
      return { state: 'checking' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`Error al buscar actualizaciones: ${message}`);
      sendStatus({
        state: 'error',
        message: 'No se pudo comprobar si hay actualizaciones. Revisa tu conexión a internet.',
      });
      return { state: 'error', message };
    } finally {
      manualCheck = false;
    }
  });

  ipcMain.handle('yude:install-update', () => {
    if (!downloaded) {
      return { ok: false, message: 'Todavía no hay una actualización descargada.' };
    }
    autoUpdater.quitAndInstall();
    return { ok: true };
  });
}

function init(options) {
  if (initialized) return;
  initialized = true;
  getMainWindow = options.getMainWindow ?? getMainWindow;
  writeLog = options.writeLog ?? writeLog;

  registerIpcHandlers();

  if (!app.isPackaged) {
    log('Modo desarrollo: actualizaciones automáticas desactivadas.');
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = {
    info: (message) => log(String(message)),
    warn: (message) => log(String(message)),
    error: (message) => log(String(message)),
    debug: () => {},
  };

  autoUpdater.on('checking-for-update', () => {
    sendStatus({ state: 'checking' });
  });

  autoUpdater.on('update-available', (info) => {
    downloading = false;
    sendStatus({ state: 'available', version: info.version });
    log(`Actualización disponible: ${info.version}`);
    promptDownload(info).catch((err) => log(`Error mostrando el aviso: ${err.message}`));
  });

  autoUpdater.on('update-not-available', (info) => {
    downloading = false;
    sendStatus({ state: 'not-available', version: info?.version });
    log('La aplicación ya está en la última versión.');
    if (manualCheck) {
      showMessage({
        type: 'info',
        title: 'Sin actualizaciones',
        message: 'Ya tienes la última versión de Yude Facturas.',
        buttons: ['Aceptar'],
        noLink: true,
      }).catch(() => {});
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    downloading = true;
    sendStatus({
      state: 'downloading',
      percent: Math.max(0, Math.min(100, Math.round(progress.percent || 0))),
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    downloading = false;
    log(`Actualización descargada: ${info.version}`);
    promptInstall(info).catch((err) => log(`Error mostrando el aviso de instalación: ${err.message}`));
  });

  autoUpdater.on('error', (err) => {
    const showToUser = manualCheck || downloading;
    downloading = false;
    const message = err instanceof Error ? err.message : String(err);
    log(`Error del actualizador: ${message}`);
    if (showToUser) {
      sendStatus({
        state: 'error',
        message: 'No se pudo comprobar si hay actualizaciones. Revisa tu conexión a internet.',
      });
    }
  });

  const checkSilently = () => {
    if (downloading || downloaded) return;
    autoUpdater.checkForUpdates().catch((err) => {
      log(`Error en la búsqueda automática: ${err instanceof Error ? err.message : err}`);
    });
  };

  setTimeout(checkSilently, STARTUP_DELAY_MS).unref?.();
  setInterval(checkSilently, CHECK_INTERVAL_MS).unref?.();
}

module.exports = { init };
