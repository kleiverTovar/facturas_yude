import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { normalizeKey } from './lib/text.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', 'data');

export const DB_PATH = process.env.YUDE_DB_PATH
  ? path.resolve(process.env.YUDE_DB_PATH)
  : path.join(DATA_DIR, 'facturas.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA busy_timeout = 5000;');

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rif TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      issue_date TEXT NOT NULL DEFAULT '',
      supplier_rif TEXT NOT NULL,
      supplier_name TEXT NOT NULL,
      invoice_number TEXT NOT NULL,
      control_number TEXT NOT NULL,
      client_name TEXT NOT NULL,
      currency TEXT NOT NULL CHECK(currency IN ('USD', 'BS')),
      amount_type TEXT NOT NULL DEFAULT 'taxable' CHECK(amount_type IN ('taxable', 'exempt', 'both')),
      taxable_base REAL NOT NULL,
      exempt_base REAL NOT NULL DEFAULT 0,
      iva_rate REAL NOT NULL,
      iva_amount REAL NOT NULL,
      total_amount REAL NOT NULL,
      exchange_rate REAL NOT NULL DEFAULT 0,
      converted_total REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exchange_rates (
      date TEXT PRIMARY KEY,
      rate REAL NOT NULL,
      source TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(date);
    CREATE INDEX IF NOT EXISTS idx_invoices_supplier_rif ON invoices(supplier_rif);
    CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
    CREATE INDEX IF NOT EXISTS idx_invoices_currency ON invoices(currency);
  `);

  // Migración segura para bases de datos existentes creadas antes de estos campos
  ensureColumn('invoices', 'issue_date', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn('invoices', 'amount_type', `TEXT NOT NULL DEFAULT 'taxable'`);
  ensureColumn('invoices', 'exempt_base', `REAL NOT NULL DEFAULT 0`);
  ensureColumn('invoices', 'exchange_rate', `REAL NOT NULL DEFAULT 0`);
  ensureColumn('invoices', 'converted_total', `REAL NOT NULL DEFAULT 0`);

  const now = new Date().toISOString();
  const insertDefaultSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);
  insertDefaultSetting.run('iva_rate', '16', now);

  ensureInvoiceUniqueness();
}

/**
 * Evita facturas duplicadas: mismo RIF de proveedor + N° de factura + N° de control.
 *
 * Se aplica en dos capas:
 *  1. Índice UNIQUE (si la base no tiene duplicados previos).
 *  2. Triggers BEFORE INSERT/UPDATE: bloquean duplicados incluso si el índice no
 *     pudo crearse por datos viejos repetidos.
 * Las comparaciones son exactas porque la API guarda los números normalizados
 * (mayúsculas y sin espacios sobrantes).
 */
function ensureInvoiceUniqueness(): void {
  // Normaliza datos existentes para que coincidan con las claves nuevas
  const legacyRows = db
    .prepare(`SELECT id, supplier_rif, invoice_number, control_number FROM invoices`)
    .all() as unknown as Array<{
    id: number;
    supplier_rif: string;
    invoice_number: string;
    control_number: string;
  }>;
  const updateKey = db.prepare(`
    UPDATE invoices
    SET supplier_rif = ?, invoice_number = ?, control_number = ?
    WHERE id = ?
  `);
  for (const row of legacyRows) {
    const rif = normalizeKey(row.supplier_rif ?? '');
    const invoiceNumber = normalizeKey(row.invoice_number ?? '');
    const controlNumber = normalizeKey(row.control_number ?? '');
    if (
      rif !== row.supplier_rif ||
      invoiceNumber !== row.invoice_number ||
      controlNumber !== row.control_number
    ) {
      updateKey.run(rif, invoiceNumber, controlNumber, row.id);
    }
  }

  const duplicates = db
    .prepare(`
      SELECT supplier_rif, invoice_number, control_number, COUNT(*) AS total
      FROM invoices
      GROUP BY supplier_rif, invoice_number, control_number
      HAVING total > 1
    `)
    .all() as unknown as Array<{
    supplier_rif: string;
    invoice_number: string;
    control_number: string;
    total: number;
  }>;

  if (duplicates.length === 0) {
    try {
      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_unique_key
        ON invoices(supplier_rif, invoice_number, control_number)
      `);
    } catch (err) {
      console.warn(
        '[db] No se pudo crear el índice único de facturas:',
        err instanceof Error ? err.message : err,
      );
    }
  } else {
    console.warn(
      `[db] Hay ${duplicates.length} grupo(s) de facturas duplicadas en la base actual. ` +
        'No se creó el índice único; los triggers impedirán nuevos duplicados. ' +
        'Revisa y elimina las repetidas para habilitar la restricción completa.',
    );
  }

  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_invoices_unique_insert
    BEFORE INSERT ON invoices
    FOR EACH ROW
    WHEN EXISTS (
      SELECT 1 FROM invoices
      WHERE supplier_rif = NEW.supplier_rif
        AND invoice_number = NEW.invoice_number
        AND control_number = NEW.control_number
    )
    BEGIN
      SELECT RAISE(ABORT, 'DUPLICATE_INVOICE');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_invoices_unique_update
    BEFORE UPDATE OF supplier_rif, invoice_number, control_number ON invoices
    FOR EACH ROW
    WHEN EXISTS (
      SELECT 1 FROM invoices
      WHERE id <> NEW.id
        AND supplier_rif = NEW.supplier_rif
        AND invoice_number = NEW.invoice_number
        AND control_number = NEW.control_number
    )
    BEGIN
      SELECT RAISE(ABORT, 'DUPLICATE_INVOICE');
    END;
  `);
}

/** Ejecuta varias sentencias como una transacción atómica. */
export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // noop
    }
    throw err;
  }
}

/** Detecta si un error de SQLite corresponde al trigger de duplicados. */
export function isDuplicateInvoiceError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes('DUPLICATE_INVOICE');
}

function ensureColumn(table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{
    name: string;
  }>;
  if (!columns.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function setSetting(key: string, value: string, now = new Date().toISOString()): void {
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `).run(key, value, now);
}

export function getSetting(key: string): { value: string; updated_at: string } | null {
  const row = db.prepare(`SELECT value, updated_at FROM settings WHERE key = ?`).get(key) as
    | { value: string; updated_at: string }
    | undefined;
  return row ?? null;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getIvaRate(): number {
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'iva_rate'`).get() as
    | { value: string }
    | undefined;
  const parsed = row ? Number(row.value) : 16;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 16;
}
