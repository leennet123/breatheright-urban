import path from 'node:path';
import { createApp } from './server/app.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction =
  process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

async function startServer() {
  const distDir = path.resolve(import.meta.dirname, 'dist');
  const app = createApp({
    serveStatic: isProduction,
    distDir,
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `BreatheRight Urban (${isProduction ? 'production' : 'development'}) running on http://localhost:${PORT}`,
    );
  });
}

startServer();
