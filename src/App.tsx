import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { ContractDrawer } from './components/ContractDrawer.tsx';
import { ScannerTable } from './components/ScannerTable.tsx';
import { SettingsDrawer } from './components/SettingsDrawer.tsx';
import { runLiveScan } from './lib/liveFetch.ts';
import {
  DEFAULT_FEE_CONFIG,
  evaluateContract,
  exportOpportunitiesCsv,
  formatMoney,
  formatUpdatedTime,
  sortOpportunities,
  sortOptionToColumn,
} from './lib/scanner.ts';
import type {
  AssetFilter,
  DirectionMode,
  EvaluatedOpportunity,
  FeeConfig,
  ScanResponse,
  SortColumn,
  SortOption,
  TypeFilter,
} from './types.ts';

const STORAGE_KEY = 'options_cross_scanner_prefs_v1';

interface StoredPrefs {
  assetFilter: AssetFilter;
  typeFilter: TypeFilter;
  sortOption: SortOption;
  minDiffUsd: string;
  minDiffPct: string;
  minPriceUsd: string;
  direction: DirectionMode;
  refreshIntervalSec: number;
  fees: FeeConfig;
}

const DEFAULT_PREFS: StoredPrefs = {
  assetFilter: 'ALL',
  typeFilter: 'ALL',
  sortOption: 'diff_usd_desc',
  minDiffUsd: '0',
  minDiffPct: '0',
  minPriceUsd: '0',
  direction: 'delta_to_bybit',
  refreshIntervalSec: 5,
  fees: DEFAULT_FEE_CONFIG,
};

function loadPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      assetFilter:
        parsed.assetFilter === 'BTC' ||
        parsed.assetFilter === 'ETH' ||
        parsed.assetFilter === 'XAUT'
          ? parsed.assetFilter
          : 'ALL',
      typeFilter:
        parsed.typeFilter === 'Call' || parsed.typeFilter === 'Put'
          ? parsed.typeFilter
          : 'ALL',
      sortOption: parsed.sortOption ?? 'diff_usd_desc',
      minDiffUsd:
        typeof parsed.minDiffUsd === 'string' ? parsed.minDiffUsd : '0',
      minDiffPct:
        typeof parsed.minDiffPct === 'string' ? parsed.minDiffPct : '0',
      minPriceUsd:
        typeof parsed.minPriceUsd === 'string' ? parsed.minPriceUsd : '0',
      direction:
        parsed.direction === 'bybit_to_delta' || parsed.direction === 'both'
          ? parsed.direction
          : 'delta_to_bybit',
      refreshIntervalSec:
        typeof parsed.refreshIntervalSec === 'number' &&
        parsed.refreshIntervalSec >= 3 &&
        parsed.refreshIntervalSec <= 60
          ? parsed.refreshIntervalSec
          : 5,
      fees: {
        deltaTakerPct:
          typeof parsed.fees?.deltaTakerPct === 'number'
            ? parsed.fees.deltaTakerPct
            : DEFAULT_FEE_CONFIG.deltaTakerPct,
        deltaCapPct:
          typeof parsed.fees?.deltaCapPct === 'number'
            ? parsed.fees.deltaCapPct
            : DEFAULT_FEE_CONFIG.deltaCapPct,
        bybitTakerPct:
          typeof parsed.fees?.bybitTakerPct === 'number'
            ? parsed.fees.bybitTakerPct
            : DEFAULT_FEE_CONFIG.bybitTakerPct,
        bybitCapPct:
          typeof parsed.fees?.bybitCapPct === 'number'
            ? parsed.fees.bybitCapPct
            : DEFAULT_FEE_CONFIG.bybitCapPct,
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [scanData, setScanData] = useState<ScanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter & control state
  const [assetFilter, setAssetFilter] = useState<AssetFilter>(
    initialPrefs.assetFilter
  );
  const [expiryFilter, setExpiryFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(
    initialPrefs.typeFilter
  );
  const [sortOption, setSortOption] = useState<SortOption>(
    initialPrefs.sortOption
  );
  const initialSort = sortOptionToColumn(initialPrefs.sortOption);
  const [sortColumn, setSortColumn] = useState<SortColumn>(initialSort.column);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialSort.dir);
  const [minDiffUsd, setMinDiffUsd] = useState<string>(initialPrefs.minDiffUsd);
  const [minDiffPct, setMinDiffPct] = useState<string>(initialPrefs.minDiffPct);
  const [minPriceUsd, setMinPriceUsd] = useState<string>(
    initialPrefs.minPriceUsd
  );

  // Polling & settings state
  const [paused, setPaused] = useState(false);
  const [direction, setDirection] = useState<DirectionMode>(
    initialPrefs.direction
  );
  const [refreshIntervalSec, setRefreshIntervalSec] = useState<number>(
    initialPrefs.refreshIntervalSec
  );
  const [countdown, setCountdown] = useState<number>(
    initialPrefs.refreshIntervalSec
  );
  const [fees, setFees] = useState<FeeConfig>(initialPrefs.fees);

  // Drawers
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedOppId, setSelectedOppId] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const directModeRef = useRef(
    typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.github.io')
  );

  // Persist user preferences to localStorage
  useEffect(() => {
    try {
      const payload: StoredPrefs = {
        assetFilter,
        typeFilter,
        sortOption,
        minDiffUsd,
        minDiffPct,
        minPriceUsd,
        direction,
        refreshIntervalSec,
        fees,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    assetFilter,
    typeFilter,
    sortOption,
    minDiffUsd,
    minDiffPct,
    minPriceUsd,
    direction,
    refreshIntervalSec,
    fees,
  ]);

  const fetchScan = useCallback(
    async (isManual = false) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (isManual) setRefreshing(true);
      try {
        let data: ScanResponse;
        if (directModeRef.current) {
          data = await runLiveScan(['BTC', 'ETH', 'XAUT']);
        } else {
          try {
            const res = await fetch('/api/scan?assets=BTC,ETH,XAUT', {
              cache: 'no-store',
            });
            const contentType = res.headers.get('content-type') ?? '';
            if (!res.ok || !contentType.includes('application/json')) {
              directModeRef.current = true;
              data = await runLiveScan(['BTC', 'ETH', 'XAUT']);
            } else {
              data = (await res.json()) as ScanResponse;
            }
          } catch {
            // Static hosts (e.g., GitHub Pages) have no /api/scan proxy
            directModeRef.current = true;
            data = await runLiveScan(['BTC', 'ETH', 'XAUT']);
          }
        }
        setScanData(data);
        setError(null);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch public market data right now.'
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
        setCountdown(refreshIntervalSec);
      }
    },
    [refreshIntervalSec]
  );

  // Initial load
  useEffect(() => {
    void fetchScan(false);
  }, [fetchScan]);

  // Countdown + auto-refresh loop
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchScan(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused, fetchScan]);

  // Reset expiry if selected expiry disappears after data refresh
  useEffect(() => {
    if (
      expiryFilter !== 'ALL' &&
      scanData &&
      !scanData.expiries.includes(expiryFilter)
    ) {
      setExpiryFilter('ALL');
    }
  }, [scanData, expiryFilter]);

  const handleSortOptionChange = (next: SortOption) => {
    setSortOption(next);
    const mapped = sortOptionToColumn(next);
    setSortColumn(mapped.column);
    setSortDir(mapped.dir);
  };

  const handleSortColumnClick = (col: SortColumn) => {
    if (col === sortColumn) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortColumn(col);
      setSortDir(
        col === 'expiry' || col === 'strike' || col === 'asset' ? 'asc' : 'desc'
      );
    }
  };

  const handleResetFilters = () => {
    setAssetFilter('ALL');
    setExpiryFilter('ALL');
    setTypeFilter('ALL');
    setMinDiffUsd('0');
    setMinDiffPct('0');
    setMinPriceUsd('0');
    handleSortOptionChange('diff_usd_desc');
  };

  // All evaluated opportunities before user threshold/dropdown filters
  const allEvaluated = useMemo(() => {
    if (!scanData) return [];
    const list: EvaluatedOpportunity[] = [];
    for (const contract of scanData.contracts) {
      const opps = evaluateContract(contract, direction, fees);
      for (const opp of opps) list.push(opp);
    }
    return list;
  }, [scanData, direction, fees]);

  // Opportunities filtered by user controls
  const filteredRows = useMemo(() => {
    const minDiff = Math.max(0, Number(minDiffUsd) || 0);
    const minPct = Math.max(0, Number(minDiffPct) || 0);
    const minPrice = Math.max(0, Number(minPriceUsd) || 0);

    const matches = allEvaluated.filter((opp) => {
      if (assetFilter !== 'ALL' && opp.asset !== assetFilter) return false;
      if (expiryFilter !== 'ALL' && opp.expiry !== expiryFilter) return false;
      if (typeFilter !== 'ALL' && opp.optionType !== typeFilter) return false;
      if (opp.diffUsd < minDiff) return false;
      if (opp.diffPct < minPct) return false;
      if (opp.entryPrice < minPrice) return false;
      return true;
    });

    return sortOpportunities(matches, sortColumn, sortDir);
  }, [
    allEvaluated,
    assetFilter,
    expiryFilter,
    typeFilter,
    minDiffUsd,
    minDiffPct,
    minPriceUsd,
    sortColumn,
    sortDir,
  ]);

  const bestNetEdge = useMemo(() => {
    if (filteredRows.length === 0) return null;
    let best = -Infinity;
    for (const row of filteredRows) {
      if (row.netUsd > best) best = row.netUsd;
    }
    return Number.isFinite(best) ? best : null;
  }, [filteredRows]);

  // Keep selected drawer opportunity synced with live refreshes
  const selectedOpportunity = useMemo(() => {
    if (!selectedOppId) return null;
    return allEvaluated.find((o) => o.id === selectedOppId) ?? null;
  }, [selectedOppId, allEvaluated]);

  const subtitleText =
    direction === 'delta_to_bybit'
      ? 'Delta Exchange India vs Bybit · BTC, ETH & XAUT · only options cheaper on Delta and dearer on Bybit · public data, no API keys'
      : direction === 'bybit_to_delta'
        ? 'Delta Exchange India vs Bybit · BTC, ETH & XAUT · only options cheaper on Bybit and dearer on Delta · public data, no API keys'
        : 'Delta Exchange India vs Bybit · BTC, ETH & XAUT · both arbitrage directions · public data, no API keys';

  const spreadCardLabel =
    direction === 'delta_to_bybit'
      ? 'Bybit dearer than Delta'
      : direction === 'bybit_to_delta'
        ? 'Delta dearer than Bybit'
        : 'Cross-exchange spreads';

  const hasSourceErrors = scanData?.sources.some((s) => !s.ok) ?? false;

  return (
    <div className="min-h-screen bg-[#0b1018] text-[#f1f5f9]">
      <main className="mx-auto w-full max-w-[1220px] px-4 py-8 sm:px-6 sm:py-10">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-white">
              Options Cross Scanner
            </h1>
            <p className="mt-1 text-[13px] leading-relaxed text-[#8b9bb4]">
              {subtitleText}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md border border-[#1f2a3c] bg-[#111824] px-3 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#2f3f59] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#8b9bb4]" />
              Fees &amp; Rules
            </button>
            <button
              type="button"
              onClick={() => exportOpportunitiesCsv(filteredRows)}
              disabled={filteredRows.length === 0}
              className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md border border-[#1f2a3c] bg-[#111824] px-3 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#2f3f59] hover:text-white disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff]"
            >
              <Download className="h-3.5 w-3.5 text-[#8b9bb4]" />
              Export CSV
            </button>
          </div>
        </header>

        {/* Controls Bar */}
        <section
          aria-label="Scanner filters"
          className="mt-6 flex flex-wrap items-end gap-2.5"
        >
          {/* Asset */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Asset</span>
            <div className="relative">
              <select
                value={assetFilter}
                onChange={(e) => setAssetFilter(e.target.value as AssetFilter)}
                className="h-10 min-w-[162px] appearance-none rounded-md border border-[#1f2a3c] bg-[#111824] pl-3 pr-8 text-[13px] font-medium text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
              >
                <option value="ALL">BTC + ETH + XAUT</option>
                <option value="BTC">BTC</option>
                <option value="ETH">ETH</option>
                <option value="XAUT">XAUT</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b9bb4]" />
            </div>
          </label>

          {/* Expiry */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Expiry</span>
            <div className="relative">
              <select
                value={expiryFilter}
                onChange={(e) => setExpiryFilter(e.target.value)}
                className="h-10 min-w-[130px] appearance-none rounded-md border border-[#1f2a3c] bg-[#111824] pl-3 pr-8 text-[13px] font-medium text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
              >
                <option value="ALL">All expiries</option>
                {(scanData?.expiries ?? []).map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b9bb4]" />
            </div>
          </label>

          {/* Type */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Type</span>
            <div className="relative">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                className="h-10 min-w-[128px] appearance-none rounded-md border border-[#1f2a3c] bg-[#111824] pl-3 pr-8 text-[13px] font-medium text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
              >
                <option value="ALL">Calls + Puts</option>
                <option value="Call">Calls</option>
                <option value="Put">Puts</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b9bb4]" />
            </div>
          </label>

          {/* Sort */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Sort</span>
            <div className="relative">
              <select
                value={sortOption}
                onChange={(e) =>
                  handleSortOptionChange(e.target.value as SortOption)
                }
                className="h-10 min-w-[144px] appearance-none rounded-md border border-[#1f2a3c] bg-[#111824] pl-3 pr-8 text-[13px] font-medium text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
              >
                <option value="diff_usd_desc">Biggest diff $</option>
                <option value="diff_pct_desc">Biggest diff %</option>
                <option value="net_desc">Best net edge</option>
                <option value="expiry_asc">Soonest expiry</option>
                <option value="strike_asc">Strike (low → high)</option>
                <option value="strike_desc">Strike (high → low)</option>
                <option value="diff_usd_asc">Smallest diff $</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b9bb4]" />
            </div>
          </label>

          {/* Min diff ($) */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Min diff ($)</span>
            <input
              type="number"
              min={0}
              step="1"
              value={minDiffUsd}
              onChange={(e) => setMinDiffUsd(e.target.value)}
              className="h-10 w-[108px] rounded-md border border-[#1f2a3c] bg-[#111824] px-3 font-mono text-[13px] tabular-nums text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
            />
          </label>

          {/* Min diff (%) */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Min diff (%)</span>
            <input
              type="number"
              min={0}
              step="0.5"
              value={minDiffPct}
              onChange={(e) => setMinDiffPct(e.target.value)}
              className="h-10 w-[108px] rounded-md border border-[#1f2a3c] bg-[#111824] px-3 font-mono text-[13px] tabular-nums text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
            />
          </label>

          {/* Min price ($) */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[#8b9bb4]">Min price ($)</span>
            <input
              type="number"
              min={0}
              step="1"
              value={minPriceUsd}
              onChange={(e) => setMinPriceUsd(e.target.value)}
              className="h-10 w-[108px] rounded-md border border-[#1f2a3c] bg-[#111824] px-3 font-mono text-[13px] tabular-nums text-[#f1f5f9] transition-colors hover:border-[#2f3f59] focus:border-[#6d8dff] focus:outline-none"
            />
          </label>

          {/* Pause / Resume + Manual Refresh */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPaused((p) => {
                  const next = !p;
                  if (!next) setCountdown(refreshIntervalSec);
                  return next;
                });
              }}
              className={`h-10 min-w-[78px] whitespace-nowrap rounded-md px-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff] ${
                paused
                  ? 'bg-[#22c55e] text-[#052e16] hover:bg-[#4ade80]'
                  : 'bg-[#7393ff] text-[#0a0f18] hover:bg-[#89a5ff]'
              }`}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={() => void fetchScan(true)}
              disabled={refreshing}
              title="Refresh quotes now"
              aria-label="Refresh quotes now"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#1f2a3c] bg-[#111824] text-[#cbd5e1] transition-colors hover:border-[#2f3f59] hover:text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff]"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </section>

        {/* Error banner (non-blocking if cached data exists) */}
        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-4 rounded-md border border-[#7f1d1d] bg-[#2a1215] px-4 py-2.5 text-xs text-[#fecaca]"
          >
            <span>Could not refresh live quotes: {error}</span>
            <button
              type="button"
              onClick={() => void fetchScan(true)}
              className="shrink-0 font-medium text-white underline underline-offset-2 hover:text-[#fecaca]"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* 5 KPI Summary Cards */}
        <section
          aria-label="Scan summary"
          className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          <div className="rounded-lg border border-[#1f2a3c] bg-[#101722] px-4 py-3.5">
            <div className="text-[12px] text-[#8b9bb4]">Matched contracts</div>
            <div className="mt-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-white">
              {loading && !scanData ? '—' : scanData?.matchedCount ?? 0}
            </div>
          </div>

          <div className="rounded-lg border border-[#1f2a3c] bg-[#101722] px-4 py-3.5">
            <div className="truncate text-[12px] text-[#8b9bb4]">
              {spreadCardLabel}
            </div>
            <div className="mt-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-white">
              {loading && !scanData ? '—' : allEvaluated.length}
            </div>
          </div>

          <div className="rounded-lg border border-[#1f2a3c] bg-[#101722] px-4 py-3.5">
            <div className="text-[12px] text-[#8b9bb4]">
              Rows shown (filtered)
            </div>
            <div className="mt-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-white">
              {loading && !scanData ? '—' : filteredRows.length}
            </div>
          </div>

          <div className="rounded-lg border border-[#1f2a3c] bg-[#101722] px-4 py-3.5">
            <div className="text-[12px] text-[#8b9bb4]">Best net edge (USD)</div>
            <div
              className={`mt-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums ${
                bestNetEdge !== null && bestNetEdge > 0
                  ? 'text-[#4ade80]'
                  : 'text-white'
              }`}
            >
              {bestNetEdge === null ? '—' : formatMoney(bestNetEdge)}
            </div>
          </div>

          <div className="col-span-2 rounded-lg border border-[#1f2a3c] bg-[#101722] px-4 py-3.5 sm:col-span-1">
            <div className="text-[12px] text-[#8b9bb4]">Next refresh</div>
            <div className="mt-1.5 font-mono text-[22px] font-semibold leading-none tabular-nums text-white">
              {paused ? 'Paused' : `${countdown}s`}
            </div>
          </div>
        </section>

        {/* Live Exchange Contract Counts Strip */}
        <section
          aria-label="Exchange feed status"
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#9fb0c9]"
        >
          {scanData
            ? scanData.sources.map((src) => (
                <span
                  key={`${src.exchange}-${src.asset}`}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  title={
                    src.ok
                      ? src.spotPrice
                        ? `${src.exchange} ${src.asset} index: $${formatMoney(src.spotPrice)}`
                        : `${src.exchange} ${src.asset} feed active`
                      : `Error: ${src.error ?? 'Unavailable'}`
                  }
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      src.ok ? 'bg-[#22c55e]' : 'bg-[#ef4444]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {src.exchange} {src.asset}:{' '}
                    <span className="font-mono tabular-nums text-[#cbd5e1]">
                      {src.ok ? src.contracts : 'err'}
                    </span>{' '}
                    {src.ok ? 'contracts' : ''}
                  </span>
                </span>
              ))
            : ['Delta BTC', 'Bybit BTC', 'Delta XAUT', 'Bybit XAUT', 'Delta ETH', 'Bybit ETH'].map(
                (label) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#6e7e98]"
                  >
                    <span
                      className="h-2 w-2 rounded-full bg-[#334155]"
                      aria-hidden="true"
                    />
                    <span>{label}: —</span>
                  </span>
                )
              )}

          {scanData ? (
            <span className="whitespace-nowrap font-mono tabular-nums text-[#8b9bb4]">
              Updated {formatUpdatedTime(scanData.updatedAt)}
            </span>
          ) : null}

          {hasSourceErrors ? (
            <span className="text-[#fca5a5]">
              One or more exchange feeds reported an error
            </span>
          ) : null}
        </section>

        {/* Data Table */}
        <section className="mt-4">
          <ScannerTable
            rows={filteredRows}
            loading={loading}
            sortColumn={sortColumn}
            sortDir={sortDir}
            onSortColumn={handleSortColumnClick}
            onSelectRow={(opp) => setSelectedOppId(opp.id)}
            onResetFilters={handleResetFilters}
          />
        </section>
      </main>

      {/* Slide-over drawers */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        direction={direction}
        onDirectionChange={setDirection}
        refreshIntervalSec={refreshIntervalSec}
        onRefreshIntervalChange={(sec) => {
          setRefreshIntervalSec(sec);
          setCountdown(sec);
        }}
        fees={fees}
        onFeesChange={setFees}
      />

      <ContractDrawer
        opportunity={selectedOpportunity}
        onClose={() => setSelectedOppId(null)}
      />
    </div>
  );
}
