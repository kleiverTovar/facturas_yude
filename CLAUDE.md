# Reglas Globales para Agentes — Yude Facturas

Estas reglas aplican a **cualquier agente** que trabaje en este proyecto,
independientemente de su rol (desarrollo, diseño, maquetado, documentación,
pruebas, despliegue, etc.). Su incumplimiento obliga a detenerse y pedir
aclaración al usuario antes de continuar.

---

## Regla de Oro: Preguntar antes de generar

**Nunca** generes, modifies o elimines código, configuración, diseño, maquetado
o documentación sin tener el contexto completo. Si falta información, es
ambigua o implica una decisión de diseño/arquitectura, **detente y pregunta al
usuario** antes de escribir una sola línea.

Esto incluye, entre otros:

- Cambios de arquitectura o pila tecnológica.
- Cambios en el formato de distribución (portable, ZIP, instalador, etc.).
- Cambios en la base de datos (migraciones, nuevos índices, nuevas tablas).
- Cambios en la UI/UX (colores, tipografía, disposición, flujos).
- Cambios en la lógica de negocio o validaciones.
- Cambios en scripts de build, empaquetado o CI/CD.
- Agregado o eliminación de dependencias.
- Cambios en nombres de archivos, rutas o variables de entorno.
- Cualquier decisión que afecte al usuario final o al otro equipo.

---

## Reglas de creación y escritura

1. **Una decisión a la vez.** No implementes múltiples cambios no relacionados
   en el mismo mensaje a menos que el usuario lo haya solicitado explícitamente.
2. **Verifica antes de tocar.** Lee el archivo completo antes de hacer un `edit`.
   No asumas contenido que no hayas leído.
3. **No elimines archivos sin preguntar.** Si un archivo parece obsoleto, pregunta
   antes de borrarlo.
4. **Mantén la consistencia.** Usa las mismas convenciones de nombres, estilos
   y patrones que el resto del código.
5. **Documenta lo que cambies.** Actualiza `AGENTS.md`, `DISTRIBUCION.md` y
   `LEEME-TRANSFERENCIA.txt` si tu cambio afecta al flujo de usuario o al
   empaquetado.

---

## Reglas de base de datos

- La base de datos es **100% local** (SQLite). Nunca agregues dependencia de
  servicios en la nube para los datos.
- **Sin migración automática de datos de prueba.** Cada instalación arranca con
  BD vacía. Los datos de desarrollo no viajan con el distribuible.
- Cualquier cambio de esquema (nuevas tablas, columnas, índices) debe incluir
  migración segura en `server/src/db.ts` (`ensureColumn`, `CREATE TABLE IF NOT
  EXISTS`, etc.).
- Nunca agregues archivos `.db` al repositorio ni al ZIP de distribución.

---

## Reglas de empaquetado y distribución

- El distribuible es un **ZIP con la carpeta `Yude Facturas/`** (no un `.exe`
  portable que se extraiga en `%TEMP%` en cada arranque).
- El servidor se bundlea con **esbuild** a un solo archivo ESM
  (`server/dist-bundle/index.mjs`) para reducir el tamaño y acelerar el arranque.
- El ZIP **no incluye** `node_modules`, `build/`, `release/win-unpacked/`,
  `server/data/`, `.git`, caches ni archivos de log.
- `scripts/package-zip.cjs` verifica que no haya `.db` en el ZIP y falla si
  encuentra uno.
- Cualquier cambio en `electron-builder` config (`package.json` > `build`)
  debe ser probado con `pnpm electron:build` antes de reportarlo como listo.

---

## Reglas de actualización automática

- La app usa **electron-updater** con GitHub Releases (repositorio público).
- La actualización es **100% silenciosa**: descarga en segundo plano y se
  instala al cerrar la app (`autoInstallOnAppQuit = true`).
- El usuario final **no hace nada** para actualizar.
- El desarrollador solo hace `git push`; GitHub Actions construye el ZIP y crea
  el Release automáticamente.
- Cualquier cambio en el flujo de actualización debe ser probado en una máquina
  limpia antes de anunciarlo.

---

## Reglas de UI/UX y maquetado

- Paleta de colores confirmada: Canvas `#F8FAFC`, superficies `#FFFFFF` con
  borde `#E2E8F0`, primario `#2563EB` (`#1D4ED8` hover), texto `#0F172A` /
  `#64748B`, acentos Emerald `#059669`, Amber `#D97706`, Red `#DC2626`.
- Tipografía: `Inter` para interfaz, `JetBrains Mono` / `tabular-nums` para
  montos, RIF, N° Factura y N° Control.
- El input de montos es tipo POS/cajero: los dígitos entran de derecha a
  izquierda. Para escribir Bs. 250 hay que digitar `25000` (centavos).
- `parseAmountInput` espera formato es-VE ("1.234,56").
- Navegación externa bloqueada; solo se permiten enlaces locales y
  `shell.openExternal` para URLs externas.
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` en la
  ventana del navegador.

---

## Reglas de Git y repositorio

- Repositorio: `https://github.com/kleiverTovar/facturas_yude.git`
- Rama principal: `main`
- Nunca subas `node_modules/`, `dist/`, `build/`, `release/`, `server/data/`,
  `*.log`, `*.tsbuildinfo`, `.env`.
- Antes de hacer `push`, ejecuta `pnpm build` (servidor + cliente) para
  verificar que no haya errores de TypeScript.
- Cualquier cambio en el repo debe ir acompañado de su respectivo `git commit`
  con mensaje descriptivo.

---

## Reglas de autoría y propiedad intelectual

- El proyecto fue creado por **Kleiver Tovar (TSU en Informática)**.
- Toda documentación, código y distribuciones deben incluir la atribución al
  autor y el enlace al repositorio.
- Está prohibida la venta o comercialización sin permiso explícito del autor
  (véase `LICENSE`).

---

## Flujo de trabajo obligatorio

1. Lee `AGENTS.md` y este archivo (`CLAUDE.md`) antes de comenzar.
2. Si algo no está claro, **detente y pregunta al usuario**.
3. Implementa un cambio pequeño y verificable a la vez.
4. Ejecuta `pnpm build` (o `pnpm exec tsc --noEmit` en server y client) antes de
   reportar un cambio como completado.
5. Si el cambio afecta al empaquetado, ejecuta `pnpm electron:build` y verifica
   que el ZIP se genere correctamente.
6. Actualiza la documentación afectada (`AGENTS.md`, `DISTRIBUCION.md`,
   `LEEME-TRANSFERENCIA.txt`).

---

**Autor del proyecto:** Kleiver Tovar (TSU en Informática)  
**Repositorio:** https://github.com/kleiverTovar/facturas_yude  
**Versión actual:** 0.1.0
