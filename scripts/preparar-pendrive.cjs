/**
 * Prepara un paquete limpio para copiar a un pendrive y pasar a otro equipo.
 *
 * INCLUYE:
 *   - El instalador release/Yude-Facturas-Setup-*.exe (listo para usar)
 *   - latest.yml (manifiesto de actualizaciones, opcional para publicar)
 *   - El codigo fuente completo (para seguir trabajando en el otro equipo)
 *   - Documentacion (AGENTS.md, DISTRIBUCION.md, LEEME-TRANSFERENCIA.txt)
 *
 * EXCLUYE (se regeneran en el otro equipo con `pnpm install` / `pnpm electron:build`):
 *   - node_modules/ (~650 MB)
 *   - build/ (staging de electron-builder)
 *   - release/win-unpacked/ (~313 MB, intermedio del instalador)
 *   - server/data/ (bases de datos de DESARROLLO con datos de prueba)
 *   - .git, caches
 *
 * Uso:  node scripts/preparar-pendrive.cjs [carpeta-destino]
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const destino = path.resolve(process.argv[2] || path.join(root, '..', 'Yude-Facturas-pendrive'));

const EXCLUIDOS_DIRS = new Set([
  'node_modules',
  '.git',
  '.pnpm-store',
  'build',
  'win-unpacked',
  'dist-bundle',
  'dist',
  '.vite',
  '.turbo',
  'coverage',
]);

const EXCLUIDOS_EXT = new Set(['.db', '.db-wal', '.db-shm', '.sqlite', '.sqlite3', '.log', '.tsbuildinfo']);

const EXCLUIDOS_RUTA = new Set([
  path.join('server', 'data'),
  path.join('release', 'win-unpacked'),
]);

function debeExcluir(relPath, nombre, esDir) {
  const partes = relPath.split(path.sep);
  for (const parte of partes) {
    if (EXCLUIDOS_DIRS.has(parte)) return true;
  }
  for (const ex of EXCLUIDOS_RUTA) {
    if (relPath === ex || relPath.startsWith(ex + path.sep)) return true;
  }
  if (esDir) return false;
  for (const ext of EXCLUIDOS_EXT) {
    if (nombre.endsWith(ext)) return true;
  }
  return false;
}

function copiar(src, dest, rel = '') {
  const stat = fs.statSync(src);
  const nombre = path.basename(src);
  if (debeExcluir(rel, nombre, stat.isDirectory())) return 0;

  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    let total = 0;
    for (const item of fs.readdirSync(src)) {
      total += copiar(path.join(src, item), path.join(dest, item), rel ? path.join(rel, item) : item);
    }
    return total;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return stat.size;
}

console.log('Preparando paquete para pendrive...');
console.log('Origen:  ', root);
console.log('Destino: ', destino);

// El instalador distribuible debe existir antes de armar el paquete
const releaseDir = path.join(root, 'release');
const releaseFiles = fs.existsSync(releaseDir) ? fs.readdirSync(releaseDir) : [];
const installer = releaseFiles.find((f) => /^Yude-Facturas-Setup-.*\.exe$/i.test(f));
const latestYml = releaseFiles.find((f) => f === 'latest.yml');
if (!installer) {
  console.error('\nERROR: no se encontro el instalador en release/.');
  console.error('Ejecuta primero:  pnpm electron:build');
  process.exit(1);
}

fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });

const total = copiar(root, destino);
const mb = (total / 1024 / 1024).toFixed(1);

console.log(`\nPaquete creado: ${destino} (${mb} MB)`);

// Copiar el LEEME con instrucciones de transferencia al raiz del paquete
const leeme = path.join(root, 'LEEME-TRANSFERENCIA.txt');
if (fs.existsSync(leeme)) {
  fs.copyFileSync(leeme, path.join(destino, 'LEEME-TRANSFERENCIA.txt'));
}

// Verificacion: confirmar que no hay bases de datos
const dbs = [];
(function walk(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, item.name);
    if (item.isDirectory()) walk(p);
    else if (/\.(db|db-wal|db-shm|sqlite|sqlite3)$/i.test(item.name)) dbs.push(p);
  }
})(destino);

if (dbs.length > 0) {
  console.error('\nERROR: se encontraron bases de datos en el paquete:');
  dbs.forEach((d) => console.error('  ' + d));
  process.exit(1);
}
console.log('Verificado: el paquete NO contiene ninguna base de datos.');
console.log(`Instalador incluido: release/${installer}`);
if (latestYml) console.log(`Manifiesto de actualizaciones incluido: release/${latestYml}`);

// Crear ZIP con tar (incluido en Windows 10/11)
const zipSalida = `${destino}.zip`;
fs.rmSync(zipSalida, { force: true });
try {
  execFileSync('tar', ['-a', '-c', '-f', zipSalida, '-C', path.dirname(destino), path.basename(destino)], {
    stdio: 'inherit',
  });
  const zipMb = (fs.statSync(zipSalida).size / 1024 / 1024).toFixed(1);
  console.log(`\nZIP creado: ${zipSalida} (${zipMb} MB)`);
  console.log('Copia ese ZIP al pendrive.');
} catch {
  console.log('\nNo se pudo crear el ZIP automaticamente. Copia la carpeta directamente al pendrive.');
}
