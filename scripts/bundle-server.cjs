/**
 * Empaqueta el servidor en un unico archivo JS con esbuild.
 *
 * POR QUE:
 *   Antes el paquete llevaba node_modules completo (232 paquetes, ~37 MB
 *   comprimidos / ~350 MB extraidos) y el antiguo target "portable" lo
 *   descomprimia en %TEMP% en cada arranque => ~100 s para abrir.
 *
 *   Con el servidor bundleado en 1 archivo (1,81 MB) el stage queda en ~2,2 MB
 *   y el arranque desde la carpeta del ZIP tarda ~1-4 s.
 *
 * SALIDA: server/dist-bundle/index.mjs (ESM, auto-contenido)
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const serverDir = path.join(root, 'server');
const outDir = path.join(serverDir, 'dist-bundle');
const outFile = path.join(outDir, 'index.mjs');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

console.log('Bundleando servidor...');
esbuild.buildSync({
  entryPoints: [path.join(serverDir, 'src', 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  // ESM: preserva import.meta.url (necesario para resolver rutas de __dirname)
  format: 'esm',
  outfile: outFile,
  minify: true,
  keepNames: true,
  legalComments: 'none',
  // node:sqlite es builtin de Node, no debe intentar empaquetarlo
  external: ['node:sqlite', '@aws-sdk/client-s3'],
  banner: {
    js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);",
  },
  logLevel: 'warning',
});

const size = fs.statSync(outFile).size;
console.log(`Servidor bundleado: ${outFile} (${(size / 1024 / 1024).toFixed(2)} MB)`);

// Verificacion rapida: el bundle debe cargar sin errores.
// El servidor queda escuchando al importarse, asi que se corta el proceso.
console.log('Verificando el bundle...');
const checkFile = path.join(outDir, '__check.mjs');
fs.writeFileSync(
  checkFile,
  [
    `import(${JSON.stringify('file:///' + outFile.replace(/\\/g, '/'))}).then(() => {`,
    `  console.log('carga OK');`,
    `  process.exit(0);`,
    `}).catch((err) => { console.error('ERROR:', err); process.exit(1); });`,
    '',
  ].join('\n'),
);
try {
  const check = execFileSync(process.execPath, [checkFile], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd: outDir,
    timeout: 30000,
  });
  console.log(check.trim());
} finally {
  fs.rmSync(checkFile, { force: true });
}
