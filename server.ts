import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { runLiveScan } from './src/lib/liveFetch.ts';
import type { AssetSymbol, ScanResponse } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALL_ASSETS: AssetSymbol[] = ['BTC', 'ETH', 'XAUT'];
const ASSET_SET = new Set<string>(ALL_ASSETS);

interface CacheEntry {
  timestamp: number;
  data: ScanResponse;
}

const SCAN_CACHE_TTL_MS = 2000;
const scanCache = new Map<string, CacheEntry>();

async function runCachedScan(assets: AssetSymbol[]): Promise<ScanResponse> {
  const cacheKey = assets.join(',');
  const cached = scanCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SCAN_CACHE_TTL_MS) {
    return cached.data;
  }

  const data = await runLiveScan(assets);
  scanCache.set(cacheKey, { timestamp: Date.now(), data });
  return data;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/scan', async (req, res) => {
    try {
      const rawAssets =
        typeof req.query.assets === 'string' ? req.query.assets : '';
      let requested: AssetSymbol[] = ALL_ASSETS;

      if (rawAssets.trim().length > 0) {
        const filtered = rawAssets
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s): s is AssetSymbol => ASSET_SET.has(s));
        if (filtered.length > 0) {
          requested = Array.from(new Set(filtered));
        }
      }

      const data = await runCachedScan(requested);
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Scan failed';
      res.status(502).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Build output not found.');
        }
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Options Cross Scanner server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
