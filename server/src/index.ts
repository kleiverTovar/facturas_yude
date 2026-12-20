import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { DB_PATH, db, initDatabase } from './db.js';
import { exchangeRateRouter } from './routes/exchangeRate.js';
import { invoicesRouter } from './routes/invoices.js';
import { settingsRouter } from './routes/settings.js';
import { suppliersRouter } from './routes/suppliers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST = process.env.YUDE_CLIENT_DIST
  ? path.resolve(process.env.YUDE_CLIENT_DIST)
  : path.resolve(__dirname, '..', '..', 'client', 'dist');

const APP_VERSION = process.env.APP_VERSION?.trim() || 'dev';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '127.0.0.1';

// En producción se autoriza el origen exacto de Electron; Vite solo se permite fuera de producción.
const allowedOrigins = new Set(
  process.env.YUDE_CORS_ORIGIN ? [process.env.YUDE_CORS_ORIGIN] : [],
);
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');
}

app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      // Sin Origin = misma app, curl o descarga directa: se permite.
      callback(null, !origin || allowedOrigins.has(origin));
    },
  }),
);

app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: APP_VERSION,
    database: DB_PATH,
    uptime: Math.round(process.uptime()),
  });
});

app.use('/api/invoices', invoicesRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/exchange-rate', exchangeRateRouter);

// Cualquier otra ruta /api responde JSON (nunca HTML)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Ruta de la API no encontrada', code: 'API_NOT_FOUND' });
});

// Servir frontend compilado en producción / lanzador de 1 clic
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

interface HttpErrorLike {
  type?: string;
  status?: number;
  statusCode?: number;
  message?: string;
  stack?: string;
  code?: string;
}

app.use(
  (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const error = (err ?? {}) as HttpErrorLike;

    if (error.type === 'entity.parse.failed') {
      res.status(400).json({
        error: 'El cuerpo de la solicitud no es un JSON válido',
        code: 'INVALID_JSON',
      });
      return;
    }
    if (error.type === 'entity.too.large') {
      res.status(413).json({
        error: 'La solicitud es demasiado grande',
        code: 'PAYLOAD_TOO_LARGE',
      });
      return;
    }

    const status = Number(error.status ?? error.statusCode) || 500;
    console.error(
      `[api] ${req.method} ${req.originalUrl} → ${status}:`,
      error.stack || error.message || err,
    );

    if (res.headersSent) {
      res.end();
      return;
    }

    res.status(status).json({
      error: status >= 500 ? 'Error interno del servidor local' : error.message || 'Solicitud inválida',
      code: status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST',
    });
  },
);

const server = app.listen(PORT, HOST, () => {
  console.log(`Yude Facturas ejecutándose en http://${HOST}:${PORT}`);
  console.log(`Base de datos SQLite local: ${DB_PATH}`);
  console.log(`Versión de la aplicación: ${APP_VERSION}`);
});

server.on('error', (err: NodeJS.ErrnoException) => {
  console.error('No se pudo iniciar el servidor local:', err.message);
  process.exit(1);
});

let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Cerrando servidor local (${signal})...`);

  const forceExit = setTimeout(() => {
    console.warn('Cierre forzado: el servidor no respondió a tiempo.');
    process.exit(0);
  }, 4000);
  forceExit.unref?.();

  server.close(() => {
    try {
      db.close();
    } catch {
      // noop
    }
    clearTimeout(forceExit);
    process.exit(0);
  });
  server.closeIdleConnections?.();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('uncaughtException', (err) => {
  console.error('Excepción no controlada:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  // Se registra pero no se cierra el servidor: una promesa suelta (por ejemplo,
  // la consulta de la tasa BCV sin internet) no debe tumbar la aplicación.
  console.error('Promesa rechazada sin manejar:', reason);
});
