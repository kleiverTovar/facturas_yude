# Yude Facturas — Guía de distribución y actualizaciones

## ¿Qué se entrega?

`release/Yude-Facturas-Setup-0.2.0.exe` — **instalador para Windows** (NSIS, por usuario).

- Se ejecuta **una sola vez** en cada PC.
- Crea el acceso directo en el Escritorio y en el menú Inicio.
- Instala en `C:\Users\<USUARIO>\AppData\Local\Programs\Yude Facturas` (no pide administrador).
- **No requiere Node.js** ni ningún otro programa.
- A partir de esta versión la app **se actualiza sola** desde GitHub Releases.

> El ZIP de la versión 0.1.0 quedó obsoleto. Ya no se entrega el ZIP ni la carpeta portable.

## Cómo instalarlo en otra PC

1. Copia `Yude-Facturas-Setup-0.2.0.exe` por el medio que prefieras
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
https://github.com/kleiverTovar/YUDE_FACTURAS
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

> El repositorio debe ser **público** para que las PCs puedan descargar las actualizaciones
> sin credenciales. Si algún día se vuelve privado, el actualizador dejará de funcionar
> en las PCs de los usuarios.

## Cómo publicar una versión nueva (para el desarrollador)

### 1. Subir el número de versión

Edita `package.json` y cambia `"version"`, por ejemplo de `0.2.0` a `0.2.1`.
La versión del instalador y la que compara el actualizador salen de ese campo.

### 2. Compilar y publicar en GitHub Releases

```bash
# Token de GitHub con permiso "repo" (solo la primera vez en la sesión)
set GH_TOKEN=ghp_tu_token_personal

pnpm electron:publish
```

`electron:publish` hace todo:

1. Compila servidor y cliente.
2. Bundlea el servidor con esbuild.
3. Genera el instalador NSIS en `release/`.
4. Crea/actualiza el **Release** en GitHub con la etiqueta `v0.2.1`.
5. Sube el instalador, `latest.yml` y el archivo `.blockmap`.

En unos minutos las PCs con la app abierta verán el aviso de actualización.

### 3. Publicar sin `electron:publish` (manual)

Si prefieres subir los archivos a mano:

```bash
pnpm electron:build
```

Luego, en GitHub → **Releases → Draft a new release**:

- Etiqueta: `v0.2.1` (debe coincidir con la versión de `package.json`).
- Adjunta estos archivos de `release/`:
  - `Yude-Facturas-Setup-0.2.1.exe`
  - `latest.yml`
  - `Yude-Facturas-Setup-0.2.1.exe.blockmap`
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
