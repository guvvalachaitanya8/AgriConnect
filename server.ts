import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import { apiRouter } from './src/server/routes.ts';
import { attachWebSocketServer } from './src/server/ws.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProd = process.env['NODE_ENV'] === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: true,
      credentials: false,
      allowedHeaders: ['Content-Type', 'Authorization'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );

  app.use(express.json({ limit: '4mb' }));

  // Lightweight health check without eager DB probe on boot
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'agriconnect-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1', apiRouter);

  const server = http.createServer(app);
  attachWebSocketServer(server);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env['DISABLE_HMR'] !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriConnect server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
