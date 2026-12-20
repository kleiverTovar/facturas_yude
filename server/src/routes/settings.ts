import { Router } from 'express';
import { db, getIvaRate } from '../db.js';
import { settingsUpdateSchema } from '../schemas.js';

export const settingsRouter = Router();

settingsRouter.get('/', (_req, res) => {
  const row = db.prepare(`SELECT updated_at FROM settings WHERE key = 'iva_rate'`).get() as
    | { updated_at: string }
    | undefined;

  res.json({
    iva_rate: getIvaRate(),
    updated_at: row?.updated_at ?? null,
  });
});

settingsRouter.put('/', (req, res) => {
  const parsed = settingsUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Porcentaje de IVA inválido',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const rate = Math.round((parsed.data.iva_rate + Number.EPSILON) * 100) / 100;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES ('iva_rate', ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `).run(String(rate), now);

  res.json({ iva_rate: rate, updated_at: now });
});
