# Reglas del Proyecto — Sistema de Control y Registro de Facturas

## Regla Principal de Trabajo
- **Preguntar antes de generar:** Siempre que falte contexto, exista ambigüedad en los requerimientos o se deba tomar una decisión de diseño/arquitectura relevante, **pregunta al usuario antes de generar o modificar código**.
- **Desarrollo por fases:** Este proyecto se construye de forma iterativa y escalable. En cada fase se implementa únicamente el alcance acordado, manteniendo una arquitectura limpia que facilite agregar nuevas funciones y reorganizar módulos sin reescribir la base.

## Base de Datos y Entorno
- La base de datos debe funcionar **completamente en local** (sin dependencia de servicios en la nube).

## Convenciones de Stack y Diseño (Confirmado — Fase 1)
- **Arquitectura:** Monorepo local con `client/` (frontend) y `server/` (API REST local).
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS + Lucide Icons.
- **Backend:** Node.js + Express + TypeScript + Zod.
- **Base de Datos:** SQLite local (`server/data/facturas.db`) vía `node:sqlite` (`DatabaseSync`) — archivo único local, sin compilación nativa.
- **Tipografía:** `Inter` para interfaz y `JetBrains Mono` / `tabular-nums` para montos, RIF, N° Factura y N° Control.
- **Paleta de colores:** Canvas `#F8FAFC`, superficies `#FFFFFF` con borde `#E2E8F0`, primario `#2563EB` (`#1D4ED8` hover), texto `#0F172A` / `#64748B`, acentos semánticos Emerald `#059669`, Amber `#D97706`, Red `#DC2626`.

## Alcance Fase 1
- **Monto global** por factura (sin líneas/productos en esta fase).
- **Proveedor / Cliente unificados:** `RIF de Proveedor` (formato estricto `J-12345678-9`, solo dígitos tras `J-`) + `Proveedor / Cliente` (guardables opcionalmente).
- **Monedas:** Todos los registros se guardan en Bolívares (`Bs.`), con conversión automática a USD usando la tasa oficial BCV de la fecha de la factura.
- **IVA configurable:** 16% predeterminado, editable en el apartado de Configuración y persistido en SQLite.
- **Listado con filtros** (búsqueda, rango de fechas) y gestión de proveedores guardados.
- **Campos de fecha:** `Fecha` (registro / tasa BCV automática) y `Fecha de emisión` (guardada en BD para futura exportación a Excel).

## Notas Pendientes — Lanzador de un solo clic (sin terminal manual)
- **RESUELTO (2026-12-16 / 2026-12-17):** se implementó la app de escritorio Electron. El `.bat` se eliminó (el usuario usa terminal para desarrollo). Se distribuye el ZIP `release/Yude-Facturas-0.1.0-win-x64.zip` (carpeta `Yude Facturas/` con `Yude Facturas.exe`), que reemplaza al `.bat` para el uso final.

---

## Estado 2026-12-16 — App de escritorio Electron (FASE 2)

### Decisiones tomadas
- **Opción 2 (Electron)** elegida: app de escritorio real, ventana propia, sin consola, sin Node.js instalado en la PC del usuario.
- **Distribución:** ZIP con la carpeta de la app (`release/Yude-Facturas-0.1.0-win-x64.zip`, ~140 MB). Dentro va `Yude Facturas.exe`; se descomprime **una sola vez** y luego arranca en 1–4 s. Se eliminó el instalador NSIS, el launcher `.bat` y el target `portable` (extraía ~312 MB a `%TEMP%` en cada arranque → ~100 s de espera).
- **Base de datos:** SIN migración. Cada instalación crea su BD vacía en `%APPDATA%\Yude Facturas\data\facturas.db`. Los datos son de prueba, no se preservan entre máquinas.

### Arquitectura Electron
```
electron/
  main.cjs              Proceso principal: instancia única, ventana, servidor embebido, logs
  build/icon.ico        Ícono multirresolución de la app (generado, 16→256 px)
scripts/
  bundle-server.cjs     Bundlea el servidor con esbuild → server/dist-bundle/index.mjs (~1,8 MB)
  prepare-electron.cjs  Prepara build/electron-stage/ (servidor bundleado + client dist)
```

**Flujo de arranque** (`electron/main.cjs`):
1. `app.requestSingleInstanceLock()` — solo una instancia; la segunda enfoca la ventana existente.
2. Calcula rutas: `serverEntry`, `clientDist`, `dataDir` (`%APPDATA%\Yude Facturas\data`), `logsDir` (`%APPDATA%\Yude Facturas\logs`).
3. Spawnea el servidor con `process.execPath` + `ELECTRON_RUN_AS_NODE=1`, en un **puerto libre** (no 3001 fijo), con env `YUDE_DB_PATH`, `YUDE_CLIENT_DIST`, `PORT`, `HOST=127.0.0.1`, `NODE_PATH`.
4. Espera `/api/health` hasta 30 s; si el hijo muere, muestra error y cierra.
5. Abre `BrowserWindow` (1280×820, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, menú oculto).
6. Al cerrar la ventana → `app.quit()` → mata el proceso del servidor.

**Decisiones de seguridad en la ventana:** navegación externa bloqueada (`will-navigate` → `shell.openExternal`), `setWindowOpenHandler` deniega aperturas no locales, descargas de Excel con diálogo "Guardar como".

### Variables de entorno del servidor (nuevas)
| Variable | Uso |
|---|---|
| `YUDE_DB_PATH` | Ruta absoluta del archivo SQLite. Si no existe, usa `server/data/facturas.db` (modo dev). |
| `YUDE_CLIENT_DIST` | Ruta absoluta del frontend compilado. Si no existe, usa `../../client/dist` (modo dev). |
| `HOST` | Interfaz de escucha. Default `127.0.0.1` (solo local). |
| `PORT` | Puerto. Default `3001`. |

### Optimización: `exceljs` con carga diferida
`exceljs` pesa mucho y tardaba ~15 s en cargar. Se cambió de `import` estático a `await import('exceljs')` **dentro del handler `/export`** (`server/src/routes/invoices.ts`). El arranque del servidor ahora es inmediato; ExcelJS solo se carga cuando el usuario exporta.

### Optimización de arranque (2026-12-17) — bundle + ZIP
Diagnóstico: el target `portable` extraía ~350 MB a `%TEMP%` **en cada ejecución**
→ **101 s servidor / 104 s ventana**. El mismo build en `win-unpacked` (sin extraer)
arrancaba en **0,9 s / 2,1 s**. El problema era el formato, no la app.

Solución aplicada:
1. **Servidor bundleado con esbuild** (`scripts/bundle-server.cjs` → `server/dist-bundle/index.mjs`, **1,81 MB**):
   reemplaza 232 paquetes de `node_modules` por un solo archivo ESM. `external: ['node:sqlite']`;
   `exceljs` queda dentro del bundle pero sigue cargándose diferido (`await import`).
   `prepare-electron.cjs` ya NO instala dependencias: stage = bundle + `client/dist` (~2,2 MB).
2. **Distribución en ZIP** (`win.target = "zip"`, `artifactName: Yude-Facturas-${version}-win-x64.zip`):
   se descomprime una vez en disco y se ejecuta `Yude Facturas.exe`. El target `portable` se eliminó.
3. `electron/main.cjs` resuelve el entry del servidor buscando `server/dist/index.mjs` (empaquetada)
   o `server/dist/index.js` (dev) y ya no depende de `NODE_PATH`.

Tiempos medidos (SSD, PC local):

| Modo | Servidor listo | Ventana visible |
|---|---|---|
| Portable anterior (sin bundle) | 101 s | 104 s |
| Portable con bundle (solo medición) | 13,6 s | 16,5 s |
| **Carpeta del ZIP (actual)** | **~1,2 s** | **~4,3 s** |

### Comandos
| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor (tsx watch) + cliente (Vite) en paralelo, para desarrollo. |
| `pnpm build` | Compila servidor (`tsc`) y cliente (`vite build`). |
| `pnpm start` | Solo el servidor ya compilado en `http://localhost:3001`. |
| `pnpm electron:dev` | Compila y abre la app Electron en modo dev (usa `server/dist` y `client/dist` del repo). |
| `pnpm electron:stage` | Compila + bundle + `build/electron-stage/` (sin red, ~2,2 MB). |
| `pnpm electron:build` | Compila + bundle + stage + `electron-builder --win` (target `dir`) + `package-zip.cjs` → `release/Yude-Facturas-0.1.0-win-x64.zip` (~140 MB). |
| `pnpm electron:zip` | Solo rehace el ZIP final desde `release/win-unpacked` (carpeta `Yude Facturas/` adentro, verifica sin `.db`). |
| `pnpm bundle:server` | Solo regenera `server/dist-bundle/index.mjs` y verifica que cargue. |

### Reglas de empaquetado (aprendidas)
1. **`extraResources` solo lleva lo que existe en el stage:** con el bundle ya no se copia `node_modules`. (Antes: `extraResources` excluía `node_modules` silenciosamente y había que declararlo como entrada aparte; eso ya no aplica.)
2. **El servidor es un archivo ESM (`index.mjs`)** con banner `createRequire(import.meta.url)` para los paquetes CJS internos (express, etc.). `node:sqlite` queda como `external` (builtin de Node).
3. **`esbuild` se invoca por API JS** (`require('esbuild')`), no por CLI: funciona sin depender del PATH. El script de verificación importa el bundle y hace `process.exit(0)` (el servidor queda escuchando al importarse).
4. **El ZIP final lo arma `scripts/package-zip.cjs`** (no el target `zip` de electron-builder, que deja los archivos sueltos en la raíz y no acepta sección `build.zip` en v26). El script copia `release/win-unpacked` a `build/zip-pack/Yude Facturas`, comprime con `tar -a -c -f` (bsdtar de Windows) y valida que estén el `.exe` y el bundle. El target de electron-builder es `dir`.
5. **El target `portable` de electron-builder extrae TODO a `%TEMP%` en cada ejecución.** Electron 45 pesa ~312 MB desempaquetado; cualquier `.exe` portable pagará ~14 s de extracción por arranque. Por eso se distribuye ZIP con la carpeta.
6. **`exceljs` se carga diferido** para no retrasar el arranque (ver arriba). Verificado dentro del bundle: export en ~265 ms.
7. **Logs de diagnóstico:** `%APPDATA%\Yude Facturas\logs\app.log`. Es el primer lugar a mirar si la app no arranca.
8. **Sin firma de código:** Windows SmartScreen mostrará aviso "origen no reconocido". Para distribuir a conocidos, compartir por Drive/WhatsApp/email. Para distribución pública, hace falta un certificado de firma de código (pago).

### Verificación final limpia del ZIP (2026-12-17) — TODO OK
Prueba hecha desde el ZIP real: se descomprimió en una carpeta local nueva
(`%TEMP%\yude-final-test\Yude Facturas`, 312,7 MB extraídos en ~1 s) y se ejecutó
`Yude Facturas.exe` desde ahí, con `%APPDATA%\Yude Facturas` borrado antes.

- **Arranque:** 1er arranque de esa copia **3,3 s servidor / 4,0 s ventana**;
  2º arranque (carpeta ya usada) **0,6 s / 1,2 s**.
- Contenido: `Yude Facturas/Yude Facturas.exe`, `resources/server/dist/index.mjs` (bundle),
  sin `node_modules` y sin ninguna `.db` (verificado por `scripts/package-zip.cjs`).
- Crea `%APPDATA%\Yude Facturas\data\facturas.db` vacía, IVA 16% por defecto.
- API: `/api/health`, `/api/invoices` (vacía), `/api/settings`, `/api/exchange-rate` (BCV real), `/` (frontend).
- CRUD: crear (base 100 + IVA 16% = 116), proveedor automático, listado, editar (200 + 16% = 232), eliminar.
- Export Excel `.xlsx` válido (7542 bytes, ~96 ms) con `exceljs` diferido dentro del bundle.
- Cierre con `CloseMainWindow`: todos los procesos `Yude*` terminan (code=0), servidor detenido y puerto liberado.

### Distribución
- Guía completa en `DISTRIBUCION.md`.
- Se entrega `release/Yude-Facturas-0.1.0-win-x64.zip`; el usuario lo descomprime **una vez** en disco y ejecuta `Yude Facturas.exe`. No ejecutar desde el pendrive.
- La BD **no** viaja con el paquete (cada PC genera la suya en `%APPDATA%`).
- Sin firma de código: SmartScreen pedirá "Ejecutar de todas formas". Requiere certificado (~$70–400/año) para distribución pública.

### Paquete de transferencia a otro equipo (pendrive)
- Script: `node scripts/preparar-pendrive.cjs [destino]` → genera la carpeta limpia + un ZIP.
- **Incluye:** `release/Yude-Facturas-*-win-x64.zip`, todo el código fuente, scripts y documentación.
- **Excluye:** `node_modules/` (~650 MB), `build/`, `release/win-unpacked/` (~313 MB), `server/data/` (BD de desarrollo), `server/dist-bundle`, `dist`, `.git`, caches, `*.tsbuildinfo`, `*.log`.
- El script **verifica** que no haya ninguna `.db` en el paquete y **falla** si encuentra una.
- En el equipo destino: si solo se va a USAR → copiar y descomprimir el ZIP. Si se va a SEGUIR PROGRAMANDO → `pnpm install` + `pnpm electron:dev`.
- Requisitos del equipo destino para trabajar: Node.js 22+ (usa `node:sqlite`) y pnpm.

### Sistema de actualizaciones (GitHub Releases)

El repositorio vive en `https://github.com/kleiverTovar/facturas_yude.git` (privado).
Cada versión se publica como **GitHub Release** con un ZIP adjunto
(`Yude-Facturas-<version>-win-x64.zip`).

**Cómo funciona la actualización desde la app:**
1. Al iniciar, la app consulta `GET /repos/kleiverTovar/facturas_yude/releases/latest`.
2. Si hay una versión nueva, aparece un botón **"Actualizar a vX.Y.Z"** en el sidebar.
3. Al hacer clic, el proceso principal de Electron descarga el ZIP a `%TEMP%` y deja un
   marcador (`yude-update-pending.txt`).
4. Al cerrar la aplicación (`will-quit`), el main reemplaza los archivos de la carpeta
   de la app por el contenido del ZIP.

**Limitación conocida (Windows):** mientras la app está abierta, el `.exe` y algunas
DLL de Electron están bloqueados y no se pueden sobrescribir. Se instalan los archivos
que se puedan; el `.exe` se reemplaza en el próximo reinicio si el marcador persiste.
Para una actualización 100% silenciosa del ejecutable, se recomienda usar
`electron-updater` (oficial de electron-builder) o reemplazar manualmente el ZIP.

**Repositorio privado:** para que la app pueda consultar releases sin token, el repo
debe ser **público**. Si se mantiene privado, hay dos opciones:
- Hacer el repo público (recomendado si el proyecto no es sensible).
- O inyectar un Personal Access Token (PAT) con permiso `repo` en el proceso main
  (`electron/main.cjs`, variable `GITHUB_TOKEN`) y autenticar las peticiones a
  `api.github.com`.

**Acceso del otro equipo al repositorio (privado):**
- El dueño invita a la otra persona como **Collaborator** en GitHub
  (Settings → Collaborators → Add people).
- Esa persona necesita su **propia cuenta de GitHub** y acepta la invitación.
- Luego clona: `git clone https://github.com/kleiverTovar/facturas_yude.git`
  (se le pedirá usuario y contraseña/token de GitHub).
- Para trabajar: `pnpm install` + `pnpm electron:dev`. Para generar el ZIP:
  `pnpm electron:build`.

**Flujo de trabajo al publicar una actualización (automático vía GitHub Actions):**
1. Modificar código en el equipo de desarrollo.
2. Actualizar la versión en `package.json` (ej. `0.1.0` → `0.1.1`) si se quiere publicar un release nuevo.
3. `git add -A && git commit -m "..." && git push origin main`.
4. GitHub Actions detecta el push, construye el servidor, el cliente y Electron, genera el ZIP y crea automáticamente el Release en GitHub con el ZIP adjunto.
5. Los usuarios ven el botón de actualización en la app y se actualizan silenciosamente sin hacer nada.

**Repositorio:** https://github.com/kleiverTovar/facturas_yude (público)

**Para que GitHub Actions funcione:** no se necesita configurar secrets adicionales. El `GITHUB_TOKEN` automático de GitHub Actions tiene permisos para crear releases y subir assets en el repositorio donde se ejecuta el workflow.

**Electron-updater:** la app consulta `app-update.yml` (repo `kleiverTovar/facturas_yude`) y descarga/instala actualizaciones silenciosamente al cerrar.


### Cosas a tener en cuenta al trabajar
- **El input de montos es tipo POS/cajero**: los dígitos entran de derecha a izquierda. Para escribir Bs. 250 hay que digitar `25000` (centavos). `parseAmountInput` espera formato es-VE ("1.234,56").
- **`Yude Facturas.exe` no funciona suelto:** necesita las carpetas `resources/` y `locales/` que están a su lado. Para mover la app hay que copiar/descomprimir la carpeta completa.
- **Para probar la app empaquetada** hay que descomprimir el ZIP en una carpeta local y lanzar el `.exe` de ahí. El script de prueba debe cerrar la ventana con `CloseMainWindow` (no `taskkill`), esperar a que mueran los procesos `Yude*` y comprobar que el puerto quedó libre.
- **`pnpm electron:build` tarda unos minutos** (electron-builder descarga/verifica Electron y comprime ~313 MB a ZIP).
- **Validaciones:** el servidor rechaza con `409` facturas duplicadas (mismo RIF + N° factura + fecha de emisión) tanto al crear como al editar. El cliente muestra el error en un toast.
- **Actualización automática:** `electron-updater` está integrado en `electron/main.cjs`. Descarga en segundo plano y se instala al cerrar (`autoInstallOnAppQuit = true`). El usuario no hace nada.
