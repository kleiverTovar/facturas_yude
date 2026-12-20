/** Normalización y saneamiento de texto para datos de facturas. */

/**
 * Clave canónica para comparar documentos: sin espacios sobrantes y en mayúsculas.
 * Se usa tanto al guardar como al buscar duplicados, así "F-001" y " f-001 " coinciden.
 */
export function normalizeKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

/** Colapsa espacios internos (para nombres). */
export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** Escapa los comodines de SQL LIKE (%, _ y \) para búsquedas literales. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
