import type { Currency, RifPrefix } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency: Currency): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);
  return currency === 'USD' ? `$ ${formatted}` : `Bs. ${formatted}`;
}

export function formatExchangeRate(rate: number): string {
  const safe = Number.isFinite(rate) && rate > 0 ? rate : 0;
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(safe);
}

export function formatDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTime(isoDateTime: string | null): string {
  if (!isoDateTime) return '—';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat('es-VE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function getRifPrefix(rif: string): RifPrefix {
  return rif.trim().toUpperCase().startsWith('V') ? 'V' : 'J';
}

/**
 * Enmascara el RIF con prefijo seleccionado ("J-" o "V-"), solo dígitos,
 * guion automático entre el 8° y el 9° dígito (máximo 9 dígitos): J-12345678-9 o V-12345678-9
 */
export function formatRifInput(raw: string, prefix: RifPrefix = 'J'): string {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  if (digits.length === 0) return '';
  if (digits.length <= 8) return `${prefix}-${digits}`;
  return `${prefix}-${digits.slice(0, 8)}-${digits.slice(8)}`;
}

export function isValidRif(rif: string): boolean {
  return /^[JV]-\d{8}-\d$/.test(rif.trim().toUpperCase());
}

/**
 * Convierte el N° de control a mayúsculas permitiendo letras, números y guiones.
 */
export function formatControlInput(raw: string): string {
  return raw.toUpperCase();
}

/**
 * Formatea un número con separadores de miles (.) y 2 decimales (,) estilo es-VE.
 */
export function formatNumberInput(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? value : 0;
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Entrada estilo cajero/POS: siempre mantiene visible la coma decimal y 2 decimales (0,00).
 * Los dígitos entran de derecha a izquierda:
 * "1" -> "0,01", "12" -> "0,12", "125050" -> "1.250,50".
 */
export function formatAmountPOS(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '0,00';
  const cents = Number(digits);
  if (!Number.isFinite(cents)) return '0,00';
  return formatNumberInput(cents / 100);
}

/**
 * Parsea un string con formato es-VE (ej. "1.234,56") a número JS.
 */
export function parseAmountInput(formatted: string): number {
  const trimmed = formatted.trim();
  if (!trimmed) return 0;
  const normalized = trimmed.replace(/\./g, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}
