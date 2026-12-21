'use strict';

const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

const APP_NAME = 'Yude Facturas';
const APP_ID = 'com.yudefacturas.app';

app.setName(APP_NAME);
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

let mainWindow = null;
let serverProcess = null;
let isQuitting = false;
let logStream = null;
let paths = null;

function getPaths() {
  const resourcesRoot = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const userDataDir = app.getPath('userData');
  const serverDir = path.join(resourcesRoot, 'server');

  // En la app empaquetada el servidor es un unico archivo bundleado (.mjs).
  // En desarrollo se usa la salida de tsc (server/dist/index.js).
  const serverEntry = ['index.mjs', 'index.js']
    .map((name) => path.join(serverDir, 'dist', name))
    .find((candidate) => fs.existsSync(candidate));

  return {
    resourcesRoot,
    dataDir: path.join(userDataDir, 'data'),
    logsDir: path.join(userDataDir, 'logs'),
    serverEntry,
    serverDir,
    clientDist: path.join(resourcesRoot, 'client', 'dist'),
    iconPath: path.join(__dirname, 'build', 'icon.ico'),
  };
}

function writeLog(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  try {
    if (logStream) logStream.write(line);
  } catch {
    // noop
  }
  if (!app.isPackaged) {
    process.stdout.write(line);
  }
}

function initLogs(logsDir) {
  try {
    fs.mkdirSync(logsDir, { recursive: true });
    logStream = fs.createWriteStream(path.join(logsDir, 'app.log'), { flags: 'a' });
  } catch {
    logStream = null;
  }
}

function prepareDatabase(dataDir) {
  // La base de datos se crea vacia en la carpeta de datos del usuario.
  // No hay migracion: cada instalacion arranca con su propia base.
  fs.mkdirSync(dataDir, { recursive: true });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function waitForServer(port, child) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 30000;
    let finished = false;

    const finish = (err) => {
      if (finished) return;
      finished = true;
      if (err) reject(err);
      else resolve();
    };

    child.once('exit', (code, signal) => {
      finish(new Error(`El servidor local se cerro antes de iniciar (codigo ${code ?? signal}).`));
    });

    const attempt = () => {
      if (finished) return;
      if (child.exitCode !== null || child.signalCode !== null) {
        finish(new Error(`El servidor local se cerro antes de iniciar (codigo ${child.exitCode ?? child.signalCode}).`));
        return;
      }
      if (Date.now() > deadline) {
        finish(new Error('Tiempo de espera agotado al iniciar el servidor local.'));
        return;
      }

      let attemptDone = false;
      const retry = () => {
        if (attemptDone) return;
        attemptDone = true;
        if (!finished) setTimeout(attempt, 150);
      };

      const req = http.get(
        { host: '127.0.0.1', port, path: '/api/health', timeout: 1500 },
        (res) => {
          res.resume();
          if (res.statusCode === 200) {
            attemptDone = true;
            finish();
          } else {
            retry();
          }
        },
      );

      req.on('timeout', () => {
        req.destroy();
        retry();
      });
      req.on('error', retry);
    };

    attempt();
  });
}

async function startServer() {
  const port = await getFreePort();
  // El servidor va bundleado: no necesita node_modules ni NODE_PATH.
  // Solo se envia NODE_PATH si la carpeta existe (modo desarrollo).
  const nodeModules = path.join(paths.serverDir, 'node_modules');
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    PORT: String(port),
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    YUDE_DB_PATH: path.join(paths.dataDir, 'facturas.db'),
    YUDE_CLIENT_DIST: paths.clientDist,
  };
  if (fs.existsSync(nodeModules)) {
    env.NODE_PATH = nodeModules;
  }

  writeLog(`Iniciando servidor local en http://127.0.0.1:${port}`);
  const child = spawn(process.execPath, [paths.serverEntry], {
    cwd: paths.serverDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  serverProcess = child;

  if (child.stdout) {
    child.stdout.on('data', (chunk) => writeLog(`[server] ${String(chunk).trimEnd()}`));
  }
  if (child.stderr) {
    child.stderr.on('data', (chunk) => writeLog(`[server:err] ${String(chunk).trimEnd()}`));
  }
  child.on('error', (err) => {
    writeLog(`Error al lanzar el servidor local: ${err.message}`);
  });
  child.on('exit', (code, signal) => {
    writeLog(`Servidor local finalizado (codigo=${code}, senal=${signal}).`);
    serverProcess = null;
    if (!isQuitting && mainWindow) {
      dialog.showErrorBox(
        APP_NAME,
        'El servicio local se detuvo inesperadamente. La aplicacion se cerrara.\n\nRevisa el archivo de registro en la carpeta de datos de la aplicacion.',
      );
      app.quit();
    }
  });

  await waitForServer(port, child);
  writeLog('Servidor local listo.');
  return port;
}

function stopServer() {
  if (!serverProcess) return;
  const child = serverProcess;
  serverProcess = null;
  try {
    child.kill();
  } catch (err) {
    writeLog(`No se pudo detener el servidor local: ${err.message}`);
  }
}

function createWindow(port) {
  const localOrigin = `http://127.0.0.1:${port}`;
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 640,
    title: APP_NAME,
    icon: paths.iconPath,
    backgroundColor: '#F8FAFC',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(localOrigin)) {
      return { action: 'allow' };
    }
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(localOrigin)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
  });

  win.webContents.session.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      title: 'Guardar archivo',
      defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
      filters: [{ name: 'Libro de Excel', extensions: ['xlsx'] }],
    });
  });

  win.loadURL(localOrigin);
}

function handleFatal(err) {
  const message = err instanceof Error ? err.message : String(err);
  writeLog(`ERROR FATAL: ${message}`);
  dialog.showErrorBox(
    `${APP_NAME} - Error`,
    `${message}\n\nRegistro: ${paths ? path.join(paths.logsDir, 'app.log') : 'no disponible'}`,
  );
  app.quit();
}

async function bootstrap() {
  paths = getPaths();
  initLogs(paths.logsDir);
  writeLog(`Arrancando ${APP_NAME} v${app.getVersion()} (empaquetada=${app.isPackaged}).`);

  if (!fs.existsSync(paths.serverEntry)) {
    throw new Error(`No se encontro el servidor compilado en: ${paths.serverEntry}`);
  }
  if (!fs.existsSync(paths.clientDist)) {
    throw new Error(`No se encontro la interfaz compilada en: ${paths.clientDist}`);
  }

  prepareDatabase(paths.dataDir);
  writeLog(`Base de datos local: ${path.join(paths.dataDir, 'facturas.db')}`);

  const port = await startServer();
  Menu.setApplicationMenu(null);
  createWindow(port);
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopServer();
  });

  app.on('will-quit', () => {
    stopServer();
    if (logStream) {
      try {
        logStream.end();
      } catch {
        // noop
      }
      logStream = null;
    }
    // Instalar actualización pendiente si existe (reemplaza los archivos de la app).
    installPendingUpdate();
  });

  app.whenReady().then(bootstrap).catch(handleFatal);
}

/* =====================================================================
   Actualizaciones automáticas (descarga silenciosa + instalación al cerrar)
   ===================================================================== */

const UPDATE_MARKER = path.join(os.tmpdir(), 'yude-update-pending.txt');

/**
 * Descarga el ZIP de la actualización a %TEMP% y deja un marcador para
 * instalarlo cuando el usuario cierre la aplicación.
 */
async function downloadUpdate(downloadUrl) {
  const tmpZip = path.join(os.tmpdir(), `yude-update-${Date.now()}.zip`);
  const writeFile = promisify(fs.writeFile);

  return new Promise((resolve, reject) => {
    const lib = downloadUrl.startsWith('https:') ? https : http;
    const req = lib.get(downloadUrl, { timeout: 120000 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`GitHub respondió ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        writeFile(tmpZip, buffer)
          .then(() => {
            try {
              fs.writeFileSync(UPDATE_MARKER, tmpZip, 'utf8');
              writeLog(`[updater] ZIP descargado: ${tmpZip} (${buffer.length} bytes)`);
              resolve(true);
            } catch (err) {
              reject(err);
            }
          })
          .catch(reject);
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Tiempo de espera agotado al descargar la actualización.'));
    });
  });
}

/**
 * Reemplaza los archivos de la carpeta de la aplicación por el contenido del
 * ZIP descargado. Se invoca en will-quit para no bloquear mientras se usa.
 * Conserva los datos de usuario (%APPDATA%) y los logs.
 */
function installPendingUpdate() {
  const marker = fs.existsSync(UPDATE_MARKER)
    ? fs.readFileSync(UPDATE_MARKER, 'utf8').trim()
    : null;
  if (!marker || !fs.existsSync(marker)) return;

  const appDir = path.dirname(path.dirname(process.execPath)); // carpeta que contiene el .exe
  const zipPath = marker;
  const zlib = require('node:zlib');
  const { execFileSync } = require('node:child_process');

  try {
    // Extraer el ZIP a una carpeta temporal con tar (disponible en Windows 10/11).
    const extractDir = path.join(os.tmpdir(), `yude-update-extract-${Date.now()}`);
    fs.mkdirSync(extractDir, { recursive: true });
    execFileSync('tar', ['-xf', zipPath, '-C', extractDir], { stdio: 'ignore' });

    // El ZIP de electron-builder (target dir) genera "Yude Facturas/" adentro.
    const inner = fs
      .readdirSync(extractDir)
      .find((f) => fs.statSync(path.join(extractDir, f)).isDirectory());
    const sourceDir = inner ? path.join(extractDir, inner) : extractDir;

    // Copiar archivos sobre la instalación actual, sin tocar ni tocar los recursos
    // que no vienen en el ZIP (la app funciona con lo que trae el ZIP).
    copyRecursive(sourceDir, appDir);

    writeLog('[updater] Actualización instalada sobre la carpeta de la aplicación.');
    // Limpiar marcador y temporales
    try { fs.unlinkSync(UPDATE_MARKER); } catch {}
    try { fs.rmSync(zipPath, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
  } catch (err) {
    writeLog(`[updater] error instalando actualización: ${err.message}`);
  }
}

function copyRecursive(src, dest) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(d, { recursive: true });
      copyRecursive(s, d);
    } else {
      // No sobrescribir el ejecutable si está en uso (Windows lo bloqueará).
      // Se reemplaza al próximo reinicio si el marcador persiste; aquí intentamos
      // copiar lo que se pueda.
      try {
        fs.copyFileSync(s, d);
      } catch {
        // archivo en uso (ej. el .exe en ejecución): se deja para el próximo arranque
      }
    }
  }
}

// Manejar solicitud de descarga desde el renderer
ipcMain.handle('download-update', async (_event, downloadUrl) => {
  try {
    return await downloadUpdate(downloadUrl);
  } catch (err) {
    writeLog(`[updater] error descargando: ${err.message}`);
    return false;
  }
});
