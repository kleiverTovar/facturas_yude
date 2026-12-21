import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', 'data');

export const DB_PATH = process.env.YUDE_DB_PATH
  ? path.resolve(process.env.YUDE_DB_PATH)
  : path.join(DATA_DIR, 'facturas.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);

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
    CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_rif_number_issue
      ON invoices(supplier_rif, invoice_number, issue_date);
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
