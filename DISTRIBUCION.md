# Yude Facturas — Guía de distribución

## ¿Qué es este archivo?

`release/Yude-Facturas-0.1.0-win-x64.zip` (~140 MB) contiene la carpeta `Yude Facturas`
completa. Dentro está `Yude Facturas.exe`, que es el programa.

Se entrega como ZIP (y no como un único `.exe`) porque el `.exe` portable se
descomprimía entero en `%TEMP%` **en cada arranque** y tardaba ~100 s en abrir.
Con la carpeta ya descomprimida, la app abre en **2–5 segundos**.

## Cómo pasarlo a otra persona

1. Copia `Yude-Facturas-0.1.0-win-x64.zip` por el medio que prefieras:
   - Google Drive / OneDrive / Dropbox (enlace de descarga)
   - WhatsApp (pesa ~136 MB; si no pasa, usar Drive)
   - USB / pendrive

2. La persona **descomprime el ZIP una sola vez** en el disco local, por ejemplo:

   ```
   C:\Users\<TU_USUARIO>\Yude Facturas\
   ```

   Se crea la carpeta `Yude Facturas\` con el programa adentro.

   ⚠️ **No lo ejecutes desde el pendrive ni desde el ZIP**: la primera vez hay que
   descomprimir en el disco. Después, todos los arranques son rápidos.

3. Entra a la carpeta y hace **doble clic en `Yude Facturas.exe`**.

4. Windows puede mostrar un aviso de SmartScreen ("Windows protegió tu PC").
   Eso es porque el programa **no está firmado con un certificado de pago**.
   Para pasarlo:
   - Click en **"Más información"**
   - Click en **"Ejecutar de todas formas"**

5. Se abre la ventana de Yude Facturas. **No hay consola, no hay navegador.**

> Consejo: click derecho en `Yude Facturas.exe` → **Enviar a → Escritorio (crear acceso
> directo)** para abrirlo como cualquier otro programa.

## Dónde quedan los datos

Cada PC guarda su propia base de datos en:

```
C:\Users\<TU_USUARIO>\AppData\Roaming\Yude Facturas\data\facturas.db
```

Y el registro de errores en:

```
C:\Users\<TU_USUARIO>\AppData\Roaming\Yude Facturas\logs\app.log
```

**Importante:** la base de datos NO viaja con la aplicación. Es el mismo comportamiento
de cualquier app de escritorio: el programa se copia a cada máquina y los datos se
generan localmente en esa máquina.

### Cómo respaldar / compartir los datos

Para copiar los datos de una PC a otra, hay que copiar estos 3 archivos
(`facturas.db`, `facturas.db-wal`, `facturas.db-shm`) con la app **cerrada**, o
simplemente la carpeta completa `%APPDATA%\Yude Facturas\data`.

## Requisitos en la PC del usuario

| Requisito | Detalle |
|---|---|
| Sistema | Windows 10 u 11 (64 bits) |
| Espacio | ~350 MB libres en el disco |
| Node.js | **NO** se necesita |
| Internet | Solo para consultar la tasa BCV del día. Sin internet, el sistema funciona con la última tasa guardada. |
| Antivirus | Puede retardar el primer arranque (analiza los archivos la primera vez) |

## Comportamiento esperado

- Arranque en **2–5 segundos** (carpeta ya descomprimida).
- Si la app ya está abierta y la ejecutan otra vez, **solo enfoca la ventana existente**
  (no abre una segunda instancia).
- Al cerrar la ventana, el servidor interno se detiene solo y no queda ningún proceso
  colgado en segundo plano.
- La app abre y usa un **puerto local libre** (no el 3001 fijo), así que no choca
  con otras apps ni con la versión de desarrollo.

## Si algo falla

1. Revisar `C:\Users\<TU_USUARIO>\AppData\Roaming\Yude Facturas\logs\app.log`.
2. Si Windows bloquea el archivo: click derecho → Propiedades → marcar
   **"Desbloquear"** (caso raro, solo pasa si se descargó de internet con marca de zona).
3. Verificar que el antivirus no esté bloqueando `Yude Facturas.exe` de forma permanente.
4. No mover el `.exe` solo a otra carpeta: necesita las carpetas `resources/` y `locales/`
   que están junto a él. Para llevarlo a otro lado, copiar la carpeta completa.

## Para reconstruir la aplicación (desarrollo)

```bash
pnpm install
pnpm electron:build
```

Genera `release/Yude-Facturas-0.1.0-win-x64.zip`.

Qué hace el build, en orden:

1. `pnpm build` — compila el servidor (tsc) y el frontend (Vite).
2. `scripts/prepare-electron.cjs` — bundlea el servidor con **esbuild** en un único
   archivo (`server/dist-bundle/index.mjs`, ~1,8 MB) y prepara `build/electron-stage/`.
3. `electron-builder --win` — empaqueta Electron + app en `release/win-unpacked/`.
4. `scripts/package-zip.cjs` — arma el ZIP final con la carpeta `Yude Facturas/` adentro
   y verifica que no contenga bases de datos.

El servidor bundleado reemplazó a los 232 paquetes de `node_modules` (350 MB) y es lo
que hizo bajar el arranque de ~100 s a 2–5 s.

## Actualizaciones automáticas de la aplicación

El código fuente está en GitHub (público):
https://github.com/kleiverTovar/facturas_yude

Cada vez que se sube un cambio al repositorio (`git push origin main`), **GitHub Actions**
construye automáticamente la aplicación, genera el ZIP y crea un Release con el ZIP
adjunto. Las aplicaciones instaladas en las PCs de los usuarios se actualizan
**silenciosamente y sin intervención del usuario** mediante `electron-updater`.

### ¿Cómo recibe el usuario una actualización?

1. El usuario solo tiene que tener la aplicación instalada (descomprimida en su PC).
2. Al abrir la app, se consulta automáticamente si hay una versión nueva en GitHub Releases.
3. Si hay actualización, aparece un botón **"Actualizar a vX.Y.Z"** en el menú lateral.
4. Al hacer clic, la app descarga el ZIP en segundo plano.
5. Al cerrar la aplicación, se instala la actualización automáticamente.

### Cómo publicar una actualización (desarrollador)

Solo necesitas hacer tres cosas:

```bash
# 1. Actualiza la versión en package.json si quieres un release nuevo (ej. 0.1.0 → 0.1.1)
# 2. Sube los cambios:
git add -A
git commit -m "descripción de la mejora"
git push origin main
```

GitHub Actions se encarga del resto:
- Compila servidor y cliente.
- Empaqueta Electron y genera `release/Yude-Facturas-<version>-win-x64.zip`.
- Crea un Release en GitHub con el ZIP adjunto.
- Los usuarios reciben la actualización automáticamente.

> **Repositorio público:** el repo es público para que `electron-updater` pueda consultar
> los releases sin necesidad de token de autenticación.

### Autoría y términos

© 2026 **Kleiver Tovar** (TSU en Informática). Todos los derechos reservados.

- Está **prohibida la venta** de este software sin permiso explícito del autor.
- Véase el archivo `LICENSE` para los términos completos.
- Atribución obligatoria al usar o distribuir el software.


