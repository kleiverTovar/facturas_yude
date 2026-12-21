# Yude Facturas

Sistema local y escalable de control y registro de facturas. Aplicación de
escritorio para Windows (Electron) con base de datos SQLite 100% local.

## Autor

**Kleiver Tovar** — TSU en Informática  
https://github.com/kleiverTovar

## ¿Qué hace esta app?

Yude Facturas permite registrar, editar y eliminar facturas localmente en una
PC con Windows, sin necesidad de instalar Node.js ni ninguna otra herramienta.
Todo funciona sin conexión a internet (excepto para consultar la tasa oficial
del BCV).

- Base de datos SQLite local (`%APPDATA%\Yude Facturas\data\facturas.db`)
- Cálculo automático de IVA (configurable, 16% por defecto)
- Conversión automática a USD usando la tasa oficial del BCV
- Exportación a Excel (`.xlsx`)
- Interfaz moderna con pestañas: Facturas, Proveedores, Configuración

## Actualizaciones automáticas

La aplicación se actualiza sola. Cada vez que se publica una nueva versión en
GitHub Releases, los usuarios ven un botón de actualización en el menú lateral
y pueden descargarla e instalarla silenciosamente sin intervención manual.

## Licencia y términos

© 2026 Kleiver Tovar (TSU en Informática). Todos los derechos reservados.

- **Prohibida la venta** sin permiso explícito del autor.
- Véase el archivo `LICENSE` para los términos completos.
- Atribución obligatoria al usar o distribuir el software.

## Cómo usar

1. Descarga el ZIP más reciente desde los **Releases** de GitHub.
2. Descomprímelo en una carpeta local (no ejecutes directamente desde el ZIP).
3. Haz doble clic en `Yude Facturas.exe`.
4. Si Windows muestra SmartScreen, haz clic en "Más información" → "Ejecutar de todas formas".

No requiere Node.js ni pnpm en la PC del usuario.

## Para desarrolladores

Si deseas contribuir o modificar el código:

```bash
git clone https://github.com/kleiverTovar/facturas_yude.git
cd facturas_yude
pnpm install
pnpm electron:dev
```

Requisitos: Node.js 22+ y pnpm.

## Contacto

https://github.com/kleiverTovar
