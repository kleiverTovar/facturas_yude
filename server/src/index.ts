import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { DB_PATH, initDatabase } from './db.js';
import { exchangeRateRouter } from './routes/exchangeRate.js';
import { invoicesRouter } from './routes/invoices.js';
import { settingsRouter } from './routes/settings.js';
import { suppliersRouter } from './routes/suppliers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST = process.env.YUDE_CLIENT_DIST
  ? path.resolve(process.env.YUDE_CLIENT_DIST)
  : path.resolve(__dirname, '..', '..', 'client', 'dist');

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: DB_PATH });
});

app.use('/api/invoices', invoicesRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/exchange-rate', exchangeRateRouter);

// Servir frontend compilado en producción / lanzador de 1 clic
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Error no controlado en API:', err);
  res.status(500).json({ error: 'Error interno del servidor local' });
});

// Rutas no definidas: devolver JSON en vez de HTML (útil para el cliente SPA)
app.use((_req: express.Request, res: express.Response) => {
  res.status(404).json({ error: 'Endpoint no encontrado' });
});

const HOST = process.env.HOST || '127.0.0.1';
const server = app.listen(PORT, HOST, () => {
  console.log(`Yude Facturas ejecutándose en http://${HOST}:${PORT}`);
  console.log(`Base de datos SQLite local: ${DB_PATH}`);
});

const shutdown = () => {
  server.close(() => {
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
