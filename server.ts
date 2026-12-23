import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AssetSymbol,
  ExchangeLeg,
  MatchedContract,
  OptionType,
  ScanResponse,
  SourceStatus,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALL_ASSETS: AssetSymbol[] = ['BTC', 'ETH', 'XAUT'];
const ASSET_SET = new Set<string>(ALL_ASSETS);

const MONTH_MAP: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

const DELTA_BASE = 'https://api.india.delta.exchange/v2/tickers';
const BYBIT_BASE = 'https://api.bybit.com/v5/market/tickers';

function toNum(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function toOptNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizeStrikeKey(strike: number): string {
  return Number.isInteger(strike) ? String(strike) : String(Number(strike.toFixed(6)));
}

/**
 * Parses Delta Exchange India option symbol.
 * Format: C-BTC-99000-251226  or  P-XAUT-3760-080127
 */
function parseDeltaSymbol(
  symbol: string,
  expectedAsset: AssetSymbol
): { asset: AssetSymbol; expiry: string; strike: number; optionType: OptionType } | null {
  const parts = symbol.split('-');
  if (parts.length < 4) return null;
  const [cpChar, assetRaw, strikeRaw, dateRaw] = parts;
  if (cpChar !== 'C' && cpChar !== 'P') return null;
  if (assetRaw !== expectedAsset) return null;
  if (!/^\d{6}$/.test(dateRaw)) return null;

  const strike = Number(strikeRaw);
  if (!Number.isFinite(strike) || strike <= 0) return null;

  const dd = dateRaw.slice(0, 2);
  const mm = dateRaw.slice(2, 4);
  const yy = dateRaw.slice(4, 6);
  const expiry = `20${yy}-${mm}-${dd}`;
  const optionType: OptionType = cpChar === 'C' ? 'Call' : 'Put';

  return { asset: expectedAsset, expiry, strike, optionType };
}

/**
 * Parses Bybit V5 option symbol.
 * Format: BTC-26DEC26-46250-P-USDT  or  XAUT-8JAN27-3725-C-USDT
 */
function parseBybitSymbol(
  symbol: string,
  expectedAsset: AssetSymbol
): { asset: AssetSymbol; expiry: string; strike: number; optionType: OptionType } | null {
  const parts = symbol.split('-');
  if (parts.length < 4) return null;
  const [assetRaw, dateRaw, strikeRaw, cpChar] = parts;
  if (assetRaw !== expectedAsset) return null;
  if (cpChar !== 'C' && cpChar !== 'P') return null;

  const match = /^(\d{1,2})([A-Z]{3})(\d{2})$/.exec(dateRaw);
  if (!match) return null;
  const [, dayRaw, monRaw, yearRaw] = match;
  const mm = MONTH_MAP[monRaw];
  if (!mm) return null;

  const strike = Number(strikeRaw);
  if (!Number.isFinite(strike) || strike <= 0) return null;

  const dd = dayRaw.padStart(2, '0');
  const expiry = `20${yearRaw}-${mm}-${dd}`;
  const optionType: OptionType = cpChar === 'C' ? 'Call' : 'Put';

  return { asset: expectedAsset, expiry, strike, optionType };
}

interface ParsedLeg {
  key: string;
  asset: AssetSymbol;
  expiry: string;
  strike: number;
  optionType: OptionType;
  leg: ExchangeLeg;
}

interface DeltaTickerItem {
  symbol?: string;
  spot_price?: string | number;
  mark_price?: string | number;
  volume?: string | number;
  oi_contracts?: string | number;
  quotes?: {
    best_bid?: string | number | null;
    best_ask?: string | number | null;
    bid_size?: string | number | null;
    ask_size?: string | number | null;
    bid_iv?: string | number | null;
    ask_iv?: string | number | null;
    mark_iv?: string | number | null;
  };
  greeks?: {
    delta?: string | number | null;
    spot?: string | number | null;
  };
}

interface BybitTickerItem {
  symbol?: string;
  bid1Price?: string | number;
  bid1Size?: string | number;
  bid1Iv?: string | number;
  ask1Price?: string | number;
  ask1Size?: string | number;
  ask1Iv?: string | number;
  markPrice?: string | number;
  markIv?: string | number;
  indexPrice?: string | number;
  underlyingPrice?: string | number;
  delta?: string | number;
  volume24h?: string | number;
  openInterest?: string | number;
}

async function fetchDeltaAsset(asset: AssetSymbol): Promise<{
  status: SourceStatus;
  legs: Map<string, ParsedLeg>;
}> {
  const url = `${DELTA_BASE}?contract_types=call_options,put_options&underlying_asset_symbols=${asset}`;
  const legs = new Map<string, ParsedLeg>();
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      success?: boolean;
      result?: DeltaTickerItem[];
    };
    const items = Array.isArray(payload.result) ? payload.result : [];
    let spotPrice: number | null = null;

    for (const item of items) {
      if (!item || typeof item.symbol !== 'string') continue;
      const parsed = parseDeltaSymbol(item.symbol, asset);
      if (!parsed) continue;

      const itemSpot = toOptNum(item.spot_price) ?? toOptNum(item.greeks?.spot);
      if (spotPrice === null && itemSpot !== null && itemSpot > 0) {
        spotPrice = itemSpot;
      }

      const key = `${parsed.asset}|${parsed.expiry}|${normalizeStrikeKey(parsed.strike)}|${parsed.optionType}`;
      legs.set(key, {
        key,
        ...parsed,
        leg: {
          symbol: item.symbol,
          bid: toNum(item.quotes?.best_bid),
          ask: toNum(item.quotes?.best_ask),
          bidSize: toNum(item.quotes?.bid_size),
          askSize: toNum(item.quotes?.ask_size),
          markPrice: toOptNum(item.mark_price),
          spotPrice: itemSpot,
          underlyingPrice: itemSpot,
          bidIv: toOptNum(item.quotes?.bid_iv),
          askIv: toOptNum(item.quotes?.ask_iv),
          markIv: toOptNum(item.quotes?.mark_iv),
          deltaGreek: toOptNum(item.greeks?.delta),
          volume: toOptNum(item.volume),
          openInterest: toOptNum(item.oi_contracts),
        },
      });
    }

    return {
      status: {
        exchange: 'Delta',
        asset,
        contracts: items.length,
        spotPrice,
        ok: true,
      },
      legs,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Request failed';
    return {
      status: {
        exchange: 'Delta',
        asset,
        contracts: 0,
        spotPrice: null,
        ok: false,
        error: message,
      },
      legs,
    };
  }
}

async function fetchBybitAsset(asset: AssetSymbol): Promise<{
  status: SourceStatus;
  legs: Map<string, ParsedLeg>;
}> {
  const url = `${BYBIT_BASE}?category=option&baseCoin=${asset}`;
  const legs = new Map<string, ParsedLeg>();
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      retCode?: number;
      result?: { list?: BybitTickerItem[] };
    };
    const items = Array.isArray(payload.result?.list) ? payload.result.list : [];
    let spotPrice: number | null = null;

    for (const item of items) {
      if (!item || typeof item.symbol !== 'string') continue;
      const parsed = parseBybitSymbol(item.symbol, asset);
      if (!parsed) continue;

      const idxPrice = toOptNum(item.indexPrice);
      const undPrice = toOptNum(item.underlyingPrice);
      if (spotPrice === null && idxPrice !== null && idxPrice > 0) {
        spotPrice = idxPrice;
      }

      const key = `${parsed.asset}|${parsed.expiry}|${normalizeStrikeKey(parsed.strike)}|${parsed.optionType}`;
      legs.set(key, {
        key,
        ...parsed,
        leg: {
          symbol: item.symbol,
          bid: toNum(item.bid1Price),
          ask: toNum(item.ask1Price),
          bidSize: toNum(item.bid1Size),
          askSize: toNum(item.ask1Size),
          markPrice: toOptNum(item.markPrice),
          spotPrice: idxPrice,
          underlyingPrice: undPrice ?? idxPrice,
          bidIv: toOptNum(item.bid1Iv),
          askIv: toOptNum(item.ask1Iv),
          markIv: toOptNum(item.markIv),
          deltaGreek: toOptNum(item.delta),
          volume: toOptNum(item.volume24h),
          openInterest: toOptNum(item.openInterest),
        },
      });
    }

    return {
      status: {
        exchange: 'Bybit',
        asset,
        contracts: items.length,
        spotPrice,
        ok: true,
      },
      legs,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Request failed';
    return {
      status: {
        exchange: 'Bybit',
        asset,
        contracts: 0,
        spotPrice: null,
        ok: false,
        error: message,
      },
      legs,
    };
  }
}

interface CacheEntry {
  timestamp: number;
  data: ScanResponse;
}

const SCAN_CACHE_TTL_MS = 2000;
const scanCache = new Map<string, CacheEntry>();

async function runScan(assets: AssetSymbol[]): Promise<ScanResponse> {
  const cacheKey = assets.join(',');
  const cached = scanCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SCAN_CACHE_TTL_MS) {
    return cached.data;
  }

  // Order sources to match the clean pairs: Delta BTC, Bybit BTC, Delta XAUT, Bybit XAUT, Delta ETH, Bybit ETH
  const orderedAssets: AssetSymbol[] = [];
  for (const preferred of ['BTC', 'XAUT', 'ETH'] as AssetSymbol[]) {
    if (assets.includes(preferred)) orderedAssets.push(preferred);
  }

  const pairResults = await Promise.all(
    orderedAssets.map(async (asset) => {
      const [deltaRes, bybitRes] = await Promise.all([
        fetchDeltaAsset(asset),
        fetchBybitAsset(asset),
      ]);
      return { asset, deltaRes, bybitRes };
    })
  );

  const sources: SourceStatus[] = [];
  const contracts: MatchedContract[] = [];
  const expirySet = new Set<string>();
  let matchedCount = 0;

  for (const { deltaRes, bybitRes } of pairResults) {
    sources.push(deltaRes.status, bybitRes.status);

    for (const [key, dLeg] of deltaRes.legs.entries()) {
      const bLeg = bybitRes.legs.get(key);
      if (!bLeg) continue;

      matchedCount += 1;
      expirySet.add(dLeg.expiry);

      // Include contracts that have at least one valid quote leg on either side
      const hasAnyActionableSide =
        (dLeg.leg.ask > 0 && bLeg.leg.bid > 0) ||
        (bLeg.leg.ask > 0 && dLeg.leg.bid > 0);
      if (!hasAnyActionableSide) continue;

      contracts.push({
        id: key,
        asset: dLeg.asset,
        expiry: dLeg.expiry,
        strike: dLeg.strike,
        optionType: dLeg.optionType,
        delta: dLeg.leg,
        bybit: bLeg.leg,
      });
    }
  }

  const data: ScanResponse = {
    updatedAt: new Date().toISOString(),
    sources,
    matchedCount,
    expiries: Array.from(expirySet).sort(),
    contracts,
  };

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

      const data = await runScan(requested);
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
