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
| `pnpm electron:build` | Compila + bundle + stage + `electron-builder --win` (instalador NSIS) → `release/Yude-Facturas-Setup-<versión>.exe`. |
| `pnpm electron:publish` | Igual que el anterior y además publica el release en GitHub (requiere `GH_TOKEN`). |
| `pnpm electron:zip` | (Opcional/legado) Rehace el ZIP portable desde `release/win-unpacked`. |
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

### Cosas a tener en cuenta al trabajar
- **El input de montos es tipo POS/cajero**: los dígitos entran de derecha a izquierda. Para escribir Bs. 250 hay que digitar `25000` (centavos). `parseAmountInput` espera formato es-VE ("1.234,56").
- **`Yude Facturas.exe` no funciona suelto:** necesita las carpetas `resources/` y `locales/` que están a su lado. Para mover la app hay que copiar/descomprimir la carpeta completa.
- **Para probar la app empaquetada** hay que descomprimir el ZIP en una carpeta local y lanzar el `.exe` de ahí. El script de prueba debe cerrar la ventana con `CloseMainWindow` (no `taskkill`), esperar a que mueran los procesos `Yude*` y comprobar que el puerto quedó libre.
- **`pnpm electron:build` tarda unos minutos** (electron-builder descarga/verifica Electron y comprime ~313 MB al instalador).

---

## Estado 2026-12-20 — Validaciones, duplicados y actualizaciones (FASE 3)

### Decisiones tomadas
- **Entrega:** instalador **NSIS por usuario** (`release/Yude-Facturas-Setup-<versión>.exe`). Se elimina el ZIP como formato principal. El instalador crea accesos directos y no pide administrador.
- **Actualizaciones:** `electron-updater` consulta GitHub Releases en `kleiverTovar/YUDE_FACTURAS_RELEASES` (público); el código fuente vive en `kleiverTovar/YUDE_FACTURAS` (privado).
- **Versión de esta entrega:** `0.2.0`.
- **Duplicado:** una factura es duplicada cuando coinciden **RIF del proveedor + N° de factura + N° de control** (normalizados a mayúsculas y sin espacios sobrantes).
- **Fechas:** se rechazan fechas de registro/emisión futuras y fechas inexistentes (ej. 31/02).

### Validaciones y duplicados (servidor)
- `server/src/lib/dates.ts`: `todayISO`, `isRealISODate`, `isFutureISODate`, `MIN_INVOICE_DATE = 2000-01-01`.
- `server/src/lib/text.ts`: `normalizeKey` (trim + espacios colapsados + mayúsculas), `normalizeName`, `escapeLike`.
- `server/src/schemas.ts`:
  - Fechas reales, no futuras, no anteriores a 2000.
  - RIF `J/V-12345678-9` en mayúsculas.
  - N° factura/control 1–50 caracteres, solo letras/números/`- . / _` y espacios.
  - Nombres 2–150 caracteres sin caracteres de control.
  - Montos ≥ 0 con tope `9.999.999.999,99`; tasa > 0 y tope `1.000.000`; IVA 0–100.
  - Validación cruzada según `amount_type` (imponible/exento/ambos).
- `server/src/db.ts`:
  - `PRAGMA busy_timeout = 5000`.
  - `ensureInvoiceUniqueness()`: normaliza datos viejos, crea índice `UNIQUE(supplier_rif, invoice_number, control_number)` si no hay duplicados previos y **siempre** crea triggers `BEFORE INSERT/UPDATE` que abortan con `DUPLICATE_INVOICE`.
  - `isDuplicateInvoiceError()` para traducir el error de SQLite a HTTP 409.
- `server/src/routes/invoices.ts`:
  - POST/PUT comprueban duplicado antes de guardar y responden `409` con `code: DUPLICATE_INVOICE` + `existing` (id, fecha, proveedor, números, total).
  - Se captura también el error del trigger como red de seguridad.
  - Búsquedas `LIKE` escapan `%`, `_` y `\`.
  - Export valida mes/fechas reales.
- `server/src/routes/suppliers.ts`: búsqueda escapada y POST devuelve `409 DUPLICATE_SUPPLIER` si el RIF ya existe.
- `server/src/index.ts`:
  - CORS restringido a `localhost`/`127.0.0.1`.
  - `express.json({ limit: '100kb' })`, cabeceras de seguridad, 404 JSON para `/api`, handler de errores JSON (`INVALID_JSON`, `PAYLOAD_TOO_LARGE`).
  - `uncaughtException` registra y cierra; `unhandledRejection` registra y **no** tumba el servidor.
  - `/api/health` devuelve `version` (la pasa Electron como `APP_VERSION`).

### Manejo de errores (cliente)
- `client/src/lib/api.ts`: `ApiError` con `status`, `code`, `details` y `existing`; mensaje claro si no hay conexión con el servidor local.
- `InvoiceModal`: errores por campo desde `details`, aviso de duplicado con la factura existente, bloqueo de doble envío, fechas máximas = hoy y validación de fechas futuras.
- `ErrorBoundary` en `main.tsx` para evitar pantalla en blanco.
- `SuppliersView`/`SettingsView` ya muestran el mensaje del servidor en el formulario.

### Actualizaciones automáticas
Archivos nuevos:
```
electron/updater.cjs   Lógica de electron-updater + IPC + diálogos
electron/preload.cjs   Puente seguro (contextBridge) para la interfaz
client/src/components/UpdateChecker.tsx   Tarjeta en Configuración
client/src/global.d.ts Tipos de window.yudeApp
```

Flujo:
1. Al abrir (10 s después) y cada 4 h, `autoUpdater.checkForUpdates()` (solo si `app.isPackaged`).
2. Si hay versión nueva: diálogo **Descargar ahora / Más tarde** (`autoDownload = false`).
3. Progreso visible en **Configuración → Versión y actualizaciones**.
4. Al descargar: **Reiniciar e instalar** o instalar al cerrar (`autoInstallOnAppQuit = true`).
5. IPC: `yude:get-version`, `yude:check-updates`, `yude:install-update`, evento `yude:update-status`.
6. Los datos en `%APPDATA%\Yude Facturas` **no se tocan** en una actualización.

Publicación: `GH_TOKEN` solo se configura en el entorno de desarrollo y debe tener permiso
`Contents: Read and write` en el repositorio público `YUDE_FACTURAS_RELEASES`. Nunca incluir
ese token en el código ni en el instalador.
```bash
pnpm electron:publish
```
Genera `release/Yude-Facturas-Setup-<versión>.exe`, `latest.yml`, `.blockmap` y crea el release `v<versión>`.
El repositorio de Releases debe ser **público** para que las instalaciones descarguen sin credenciales;
el repositorio del código fuente puede ser privado. Si no hay releases publicados, el actualizador
registra "No published versions on GitHub" y la app sigue funcionando.

### Empaquetado NSIS
- `package.json`: `win.target = nsis` (x64), `nsis.oneClick = false`, `perMachine = false`, accesos directos, `deleteAppDataOnUninstall = false`.
- `files` incluye `electron/preload.cjs` y `electron/updater.cjs`.
- `extraResources` sigue llevando `server/` (bundle) y `client/`.
- `electron-builder` incluye automáticamente `node_modules` de producción (`electron-updater` y sus dependencias) dentro de `app.asar`, y genera `resources/app-update.yml` desde la sección `publish`.
- Verificado: `app.asar` contiene `node_modules/electron-updater`, `builder-util-runtime`, etc.; `app-update.yml` debe apuntar a `kleiverTovar/YUDE_FACTURAS_RELEASES`.

### Pruebas realizadas (2026-12-20)
- API (28/28): duplicado exacto y normalizado → 409 con `existing`; RIF+factura con distinto control → 201; RIF+control con distinta factura → 201; editar a duplicado → 409; fechas futuras/inexistentes → 400; montos y tasa inválidos → 400; búsqueda con `%` literal; JSON inválido; 404 API; proveedor duplicado; export inválido; export xlsx; delete.
- Migración (5/5): BD vieja con duplicados arranca, avisa que no crea el índice, normaliza a mayúsculas, el trigger bloquea inserciones y la API responde 409.
- App empaquetada 0.2.0: arranca, `/api/health` con versión 0.2.0, CRUD y duplicado 409, el actualizador consulta GitHub sin tumbar la app, cierre limpio y puerto liberado.

