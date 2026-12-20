/** Utilidades de fecha compartidas por los esquemas y las rutas. */

export const MIN_INVOICE_DATE = '2000-01-01';

/** Fecha de hoy (hora local del equipo) en formato YYYY-MM-DD. */
export function todayISO(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Verifica formato YYYY-MM-DD y que la fecha exista en el calendario. */
export function isRealISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isFutureISODate(value: string): boolean {
  return value > todayISO();
}
