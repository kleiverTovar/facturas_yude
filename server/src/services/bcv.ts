import { db, getSetting, setSetting } from '../db.js';

const BCV_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';
const BCV_HISTORY_API_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos
const HISTORY_SYNC_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas

export interface ExchangeRateInfo {
  rate: number;
  date: string | null;
  requestedDate?: string | null;
  source: string;
  cached: boolean;
  exactMatch?: boolean;
  warning?: string;
}

function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeRate(raw: number): number {
  return Math.round((raw + Number.EPSILON) * 10000) / 10000;
}

function saveHistoryRate(date: string, rate: number, source: string, now = new Date().toISOString()): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(rate) || rate <= 0) return;
  db.prepare(`
    INSERT INTO exchange_rates (date, rate, source, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      rate = excluded.rate,
      source = excluded.source,
      updated_at = excluded.updated_at
  `).run(date, normalizeRate(rate), source, now);
}

function readCachedRate(): ExchangeRateInfo | null {
  const rateRow = getSetting('bcv_rate');
  if (!rateRow) return null;
  const parsed = Number(rateRow.value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  const dateRow = getSetting('bcv_rate_date');
  const sourceRow = getSetting('bcv_rate_source');

  return {
    rate: normalizeRate(parsed),
    date: dateRow?.value ?? rateRow.updated_at,
    source: sourceRow?.value ?? 'BCV (caché local)',
    cached: true,
    exactMatch: true,
  };
}

function lookupHistoryRate(targetDate: string): ExchangeRateInfo | null {
  const exact = db
    .prepare(`SELECT date, rate, source FROM exchange_rates WHERE date = ?`)
    .get(targetDate) as { date: string; rate: number; source: string } | undefined;

  if (exact) {
    return {
      rate: normalizeRate(exact.rate),
      date: exact.date,
      requestedDate: targetDate,
      source: exact.source,
      cached: true,
      exactMatch: true,
    };
  }

  const previous = db
    .prepare(`
      SELECT date, rate, source FROM exchange_rates
      WHERE date <= ?
      ORDER BY date DESC
      LIMIT 1
    `)
    .get(targetDate) as { date: string; rate: number; source: string } | undefined;

  if (previous) {
    return {
      rate: normalizeRate(previous.rate),
      date: previous.date,
      requestedDate: targetDate,
      source: previous.source,
      cached: true,
      exactMatch: false,
      warning: `Sin tasa exacta para ${targetDate}; usando tasa del ${previous.date}.`,
    };
  }

  return null;
}

async function syncHistoricalRates(force = false): Promise<void> {
  const lastSync = getSetting('bcv_history_synced_at');
  if (!force && lastSync) {
    const ageMs = Date.now() - new Date(lastSync.value).getTime();
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < HISTORY_SYNC_TTL_MS) {
      return;
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(BCV_HISTORY_API_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    }).finally(() => clearTimeout(timer));

    if (!response.ok) return;

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) return;

    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO exchange_rates (date, rate, source, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        rate = excluded.rate,
        source = excluded.source,
        updated_at = excluded.updated_at
    `);

    for (const item of payload) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as { promedio?: number; fecha?: string; fechaActualizacion?: string };
      const rawRate = Number(rec.promedio);
      const rawDate = (rec.fecha ?? rec.fechaActualizacion ?? '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate) && Number.isFinite(rawRate) && rawRate > 0) {
        stmt.run(rawDate, normalizeRate(rawRate), 'BCV histórico', now);
      }
    }

    setSetting('bcv_history_synced_at', now, now);
  } catch {
    // Si no hay conexión, se usará el caché existente en SQLite
  }
}

export async function getBcvExchangeRate(forceRefresh = false): Promise<ExchangeRateInfo> {
  const cached = readCachedRate();
  const rateRow = getSetting('bcv_rate');
  const today = getTodayISO();

  if (!forceRefresh && cached && rateRow) {
    const ageMs = Date.now() - new Date(rateRow.updated_at).getTime();
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < CACHE_TTL_MS) {
      return cached;
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(BCV_API_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      promedio?: number;
      fechaActualizacion?: string;
    };

    const rawRate = Number(payload?.promedio);
    if (!Number.isFinite(rawRate) || rawRate <= 0) {
      throw new Error('Respuesta inválida de la API BCV');
    }

    const rate = normalizeRate(rawRate);
    const date = payload.fechaActualizacion ?? new Date().toISOString();
    const source = 'BCV oficial';
    const now = new Date().toISOString();

    setSetting('bcv_rate', String(rate), now);
    setSetting('bcv_rate_date', date, now);
    setSetting('bcv_rate_source', source, now);
    saveHistoryRate(today, rate, source, now);
    if (/^\d{4}-\d{2}-\d{2}/.test(date)) {
      saveHistoryRate(date.slice(0, 10), rate, source, now);
    }

    return {
      rate,
      date,
      requestedDate: today,
      source,
      cached: false,
      exactMatch: true,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Error de conexión';
    if (cached) {
      return {
        ...cached,
        requestedDate: today,
        warning: `No se pudo actualizar la tasa BCV (${reason}). Usando última tasa guardada.`,
      };
    }

    return {
      rate: 0,
      date: null,
      requestedDate: today,
      source: 'BCV no disponible',
      cached: true,
      exactMatch: false,
      warning: `No se pudo consultar la tasa oficial del BCV (${reason}).`,
    };
  }
}

export async function getBcvExchangeRateByDate(
  targetDate: string,
  forceRefresh = false,
): Promise<ExchangeRateInfo> {
  const today = getTodayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || targetDate >= today) {
    return getBcvExchangeRate(forceRefresh);
  }

  let match = lookupHistoryRate(targetDate);
  if (match?.exactMatch && !forceRefresh) {
    return match;
  }

  await syncHistoricalRates(forceRefresh);
  match = lookupHistoryRate(targetDate);
  if (match) {
    return match;
  }

  const todayInfo = await getBcvExchangeRate(false);
  if (todayInfo.rate > 0) {
    return {
      ...todayInfo,
      requestedDate: targetDate,
      exactMatch: false,
      warning: `No se encontró tasa histórica para ${targetDate}. Usando la tasa disponible más reciente.`,
    };
  }

  return {
    rate: 0,
    date: null,
    requestedDate: targetDate,
    source: 'BCV no disponible',
    cached: true,
    exactMatch: false,
    warning: `No hay tasa disponible para ${targetDate}.`,
  };
}
