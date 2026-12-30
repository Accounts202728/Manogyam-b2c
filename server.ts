import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app';
import { createStoreEngine } from './server/db/storeEngine';
import {
  getAllowedDevHosts,
  resolveServerBindHost,
} from './server/security/network';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const bindHost = resolveServerBindHost(process.env);
  const allowedDevHosts = getAllowedDevHosts(process.env);
  const engine = await createStoreEngine();
  const runtime = engine.getRuntimeStatus();
  const app = createApiApp(engine);

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: allowedDevHosts,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build artifacts missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, bindHost, () => {
    console.log(
      `[Manogyam B2C] Server running on http://${bindHost}:${PORT} | Mode: ${runtime.mode} | Seeded: ${runtime.syntheticSeeded}`
    );
  });
}

startServer().catch((err) => {
  console.error('[Manogyam B2C] Startup aborted:', err.message);
  process.exit(1);
});
