# Yude Facturas — Guía de distribución y actualizaciones

## ¿Qué se entrega?

`release/Yude-Facturas-Setup-0.2.1.exe` — **instalador para Windows** (NSIS, por usuario).

- Se ejecuta **una sola vez** en cada PC.
- Crea el acceso directo en el Escritorio y en el menú Inicio.
- Instala en `C:\Users\<USUARIO>\AppData\Local\Programs\Yude Facturas` (no pide administrador).
- **No requiere Node.js** ni ningún otro programa.
- A partir de esta versión la app **se actualiza sola** desde GitHub Releases.

> El ZIP de la versión 0.1.0 quedó obsoleto. Ya no se entrega el ZIP ni la carpeta portable.

## Cómo instalarlo en otra PC

1. Copia `Yude-Facturas-Setup-0.2.1.exe` por el medio que prefieras
   (Google Drive, OneDrive, WhatsApp, USB…).
2. Doble clic en el instalador.
3. Si Windows muestra SmartScreen ("Windows protegió tu PC"):
   - **Más información** → **Ejecutar de todas formas**.
   - Es normal: el programa no está firmado con un certificado de pago.
4. Sigue el asistente (puedes cambiar la carpeta de instalación si quieres).
5. Al terminar se abre Yude Facturas y queda el acceso directo en el Escritorio.

Los datos **no** se guardan en la carpeta del programa. Cada PC crea su propia base de datos en:

```
C:\Users\<USUARIO>\AppData\Roaming\Yude Facturas\data\facturas.db
```

Registro de errores:

```
C:\Users\<USUARIO>\AppData\Roaming\Yude Facturas\logs\app.log
```

Por eso **actualizar la app nunca borra las facturas**.

## Cómo funcionan las actualizaciones automáticas

La app usa `electron-updater` con GitHub Releases del repositorio:

```
https://github.com/kleiverTovar/YUDE_FACTURAS_RELEASES
```

Comportamiento:

1. Al abrir la app (10 segundos después) comprueba si hay una versión nueva.
2. Vuelve a comprobar cada **4 horas** mientras esté abierta.
3. También se puede comprobar a mano en **Configuración → Versión y actualizaciones → Buscar actualizaciones**.
4. Si hay una versión nueva, muestra un aviso y pregunta si descargarla.
5. Al terminar la descarga ofrece **Reiniciar e instalar**. Si el usuario elige "Al cerrar",
   la actualización se aplica sola la próxima vez que cierre la app.
6. La descarga ocurre en segundo plano; la app sigue funcionando normalmente.

Requisitos: **internet** para buscar y descargar la actualización. Sin internet la app
funciona igual, solo no puede actualizarse.

El código fuente se mantiene en `kleiverTovar/YUDE_FACTURAS` (privado). Los instaladores
y metadatos de actualización se publican en `kleiverTovar/YUDE_FACTURAS_RELEASES` (público).
La app solo consulta el repositorio público de Releases; no contiene ni necesita un token
de GitHub. Cualquiera que encuentre ese repositorio público podrá descargar sus instaladores.

### Primera instalación con el nuevo repositorio de Releases

Las instalaciones anteriores a `0.2.1` tienen configurado el feed del repositorio antiguo.
Como ese repositorio ahora es privado, no pueden descubrir por sí solas el nuevo feed público.
Hay que instalar `Yude-Facturas-Setup-0.2.1.exe` manualmente una vez en cada PC. Después,
esa versión ya consulta `YUDE_FACTURAS_RELEASES` y podrá recibir futuras actualizaciones
automáticamente. La base local de facturas se conserva durante esta instalación.

## Cómo publicar una versión nueva (para el desarrollador)

### 1. Preparar la versión

Para la primera publicación en el nuevo repositorio, usa la versión `0.2.1` actual. Para
las siguientes entregas, incrementa la versión en `package.json`, `server/package.json` y
`client/package.json`. Los tres manifiestos deben tener el mismo número; por ejemplo,
cambia `0.2.1` a `0.2.2`. La versión del instalador y la que compara el actualizador salen
del manifiesto raíz.

### 2. Compilar y publicar en GitHub Releases

1. Crea un fine-grained personal access token de GitHub limitado al repositorio público
   `YUDE_FACTURAS_RELEASES`, con permiso **Contents: Read and write**. Se usa solo en la PC
   de desarrollo para publicar; nunca lo escribas en archivos del proyecto ni lo incluyas
   en la app.
2. En PowerShell, solicita el token sin mostrarlo, publícalo y quítalo al terminar:

```powershell
$secureToken = Read-Host "Token de publicación" -AsSecureString
$env:GH_TOKEN = [System.Net.NetworkCredential]::new("", $secureToken).Password
try {
  pnpm electron:publish
} finally {
  Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue
  Remove-Variable secureToken
}
```

`electron:publish` hace todo:

1. Compila servidor y cliente.
2. Bundlea el servidor con esbuild.
3. Genera el instalador NSIS en `release/`.
4. Crea/actualiza el **Release** en `YUDE_FACTURAS_RELEASES` con la etiqueta de la versión,
   por ejemplo `v0.2.1` para la primera publicación o `v0.2.2` para la siguiente.
5. Sube el instalador, `latest.yml` y el archivo `.blockmap`.

En unos minutos las PCs con la app abierta verán el aviso de actualización.

### 3. Publicar sin `electron:publish` (manual)

Si prefieres subir los archivos a mano:

```bash
pnpm electron:build
```

Luego, en GitHub → **Releases → Draft a new release**:

- Etiqueta: `v<versión>` (debe coincidir con la versión de los manifiestos).
- Adjunta estos archivos de `release/`:
  - `Yude-Facturas-Setup-<versión>.exe`
  - `latest.yml`
  - `Yude-Facturas-Setup-<versión>.exe.blockmap`
- Publica el release (no lo dejes en borrador).

### 4. Probar la actualización

1. Instala la versión anterior en una PC.
2. Publica la nueva versión.
3. Abre la app → debe aparecer el aviso de versión nueva.
4. Descarga, reinicia e instala → en **Configuración** debe verse la versión nueva.
5. Verifica que las facturas anteriores siguen ahí (no se tocan).

## Comandos de desarrollo

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor + cliente en modo desarrollo (navegador). |
| `pnpm build` | Compila servidor (`tsc`) y cliente (Vite). |
| `pnpm electron:dev` | Abre la app Electron en modo desarrollo. |
| `pnpm electron:stage` | Compila + bundle + prepara `build/electron-stage/`. |
| `pnpm electron:build` | Genera el instalador NSIS en `release/` (sin publicar). |
| `pnpm electron:publish` | Genera el instalador y lo publica en GitHub Releases. |
| `pnpm bundle:server` | Solo regenera el bundle del servidor con esbuild. |
| `pnpm electron:zip` | (Opcional/legado) Rehace un ZIP portable desde `release/win-unpacked`. |

## Qué contiene el paquete

- Electron + la app (`app.asar`) con `electron-updater` incluido.
- `resources/server/dist/index.mjs` — servidor bundleado con esbuild (~1,8 MB).
- `resources/client/dist/` — interfaz compilada.
- `resources/app-update.yml` — configuración del actualizador (repo de GitHub).

El servidor bundleado reemplazó a los ~232 paquetes de `node_modules` y es lo que hace
que la app abra en **2–5 segundos** (antes tardaba ~100 s con el target portable).

## Nota sobre la firma de código

El instalador no está firmado. Windows SmartScreen mostrará el aviso "origen no reconocido"
la primera vez. Para distribución pública sin avisos hace falta un certificado de firma de
código (Code Signing, ~$70–400/año) configurado en `electron-builder` (`win.certificateFile`).
Las actualizaciones automáticas funcionan igual aunque no esté firmado.
