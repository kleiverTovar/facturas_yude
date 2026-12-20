import { Router } from 'express';
import { getBcvExchangeRate, getBcvExchangeRateByDate } from '../services/bcv.js';

export const exchangeRateRouter = Router();

exchangeRateRouter.get('/', async (req, res) => {
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';

  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const info = await getBcvExchangeRateByDate(dateParam, forceRefresh);
    res.json(info);
    return;
  }

  const info = await getBcvExchangeRate(forceRefresh);
  res.json(info);
});
