/**
 * Crea el ZIP distribuible final con la carpeta "Yude Facturas" en la raiz.
 *
 * electron-builder (target "dir") deja la app desempaquetada en release/win-unpacked.
 * Aqui se copia a un staging con el nombre de la carpeta y se comprime con el tar
 * incluido en Windows (bsdtar, -a = zip segun la extension).
 *
 * Resultado: release/Yude-Facturas-<version>-win-x64.zip
 *   Yude Facturas/
 *     Yude Facturas.exe
 *     resources/...
 *     locales/...
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const productName = pkg.build?.productName || 'Yude Facturas';

const releaseDir = path.join(root, 'release');
const unpackedDir = path.join(releaseDir, 'win-unpacked');
const stageRoot = path.join(root, 'build', 'zip-pack');
const stageApp = path.join(stageRoot, productName);
const outZip = path.join(releaseDir, `Yude-Facturas-${version}-win-x64.zip`);

if (!fs.existsSync(path.join(unpackedDir, `${productName}.exe`))) {
  console.error(`ERROR: no se encontro la app empaquetada en ${unpackedDir}`);
  console.error('Ejecuta primero: electron-builder --win');
  process.exit(1);
}

console.log('Empaquetando ZIP final...');
fs.rmSync(stageRoot, { recursive: true, force: true });
fs.mkdirSync(stageRoot, { recursive: true });
fs.cpSync(unpackedDir, stageApp, { recursive: true });

// El target "dir" no genera ZIP; se eliminan restos de ZIPs anteriores con el mismo proposito
for (const f of fs.readdirSync(releaseDir)) {
  if (/^Yude-Facturas-.*\.zip$/i.test(f)) {
    fs.rmSync(path.join(releaseDir, f), { force: true });
  }
}

try {
  execFileSync('tar', ['-a', '-c', '-f', outZip, '-C', stageRoot, productName], {
    stdio: 'inherit',
  });
} finally {
  fs.rmSync(stageRoot, { recursive: true, force: true });
}

const sizeMb = (fs.statSync(outZip).size / 1024 / 1024).toFixed(1);
console.log(`ZIP creado: ${outZip} (${sizeMb} MB)`);

// Verificacion: sin bases de datos y con la carpeta correcta
const list = execFileSync('tar', ['-tf', outZip], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split(/\r?\n/);
const db = list.filter((n) => /\.(db|db-wal|db-shm|sqlite|sqlite3)$/i.test(n));
if (db.length) {
  console.error('ERROR: el ZIP contiene bases de datos:');
  db.forEach((d) => console.error('  ' + d));
  fs.rmSync(outZip, { force: true });
  process.exit(1);
}
const hasExe = list.includes(`${productName}/${productName}.exe`);
const hasEntry = list.includes(`${productName}/resources/server/dist/index.mjs`);
if (!hasExe || !hasEntry) {
  console.error(`ERROR: al ZIP le falta ${productName}.exe o el servidor bundleado.`);
  fs.rmSync(outZip, { force: true });
  process.exit(1);
}
console.log(`Verificado: ${productName}/${productName}.exe + servidor bundleado, sin .db (${list.length} entradas).`);
