import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import adminLoginHandler from './api/admin/login.js';
import adminSessionHandler from './api/admin/session.js';
import adminLogoutHandler from './api/admin/logout.js';
import staffRegisterHandler from './api/staff/register.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.all('/api/admin/login', (req, res) => adminLoginHandler(req, res));
  app.all('/api/admin/session', (req, res) => adminSessionHandler(req, res));
  app.all('/api/admin/logout', (req, res) => adminLogoutHandler(req, res));
  app.all('/api/staff/register', (req, res) => staffRegisterHandler(req, res));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Medi-Psycho server listening on port ${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
