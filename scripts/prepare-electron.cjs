/**
 * Prepara los recursos que electron-builder copia junto al ejecutable:
 * - build/electron-stage/server: servidor YA BUNDLEADO (1 archivo .mjs, ~1.8 MB)
 * - build/electron-stage/client: frontend compilado
 *
 * NOTA: el servidor va bundleado con esbuild (scripts/bundle-server.cjs) y NO
 * lleva node_modules. El stage pasa de ~350 MB (232 paquetes) a ~2,2 MB y el
 * arranque medido queda en ~1-4 s desde la carpeta descomprimida del ZIP.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const stage = path.join(root, 'build', 'electron-stage');
const serverDir = path.join(root, 'server');
const clientDir = path.join(root, 'client');

function copyDir(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
}

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.join(stage, 'server'), { recursive: true });
fs.mkdirSync(path.join(stage, 'client'), { recursive: true });

// 1. Servidor bundleado (un solo archivo, sin dependencias externas)
console.log('1/2 Bundleando el servidor...');
execFileSync(process.execPath, [path.join(__dirname, 'bundle-server.cjs')], {
  cwd: root,
  stdio: 'inherit',
});

copyDir(path.join(serverDir, 'dist-bundle'), path.join(stage, 'server', 'dist'));
fs.writeFileSync(
  path.join(stage, 'server', 'package.json'),
  JSON.stringify({ name: 'yude-facturas-server', version: '0.1.0', private: true, type: 'module' }, null, 2),
);

// 2. Frontend compilado
console.log('2/2 Copiando el frontend compilado...');
copyDir(path.join(clientDir, 'dist'), path.join(stage, 'client', 'dist'));

console.log(`\nRecursos preparados en ${stage}`);
