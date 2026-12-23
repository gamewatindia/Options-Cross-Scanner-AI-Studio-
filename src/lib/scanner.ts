import type {
  DirectionMode,
  EvaluatedOpportunity,
  FeeConfig,
  MatchedContract,
  SortColumn,
  SortOption,
} from '../types.ts';

export const DEFAULT_FEE_CONFIG: FeeConfig = {
  deltaTakerPct: 0.03,
  deltaCapPct: 3.5,
  bybitTakerPct: 0.03,
  bybitCapPct: 7.0,
};

export function calculateOptionFee(
  spotOrUnderlying: number,
  optionPrice: number,
  takerPct: number,
  capPct: number
): number {
  if (optionPrice <= 0) return 0;
  const pctFee = Math.max(0, spotOrUnderlying) * (Math.max(0, takerPct) / 100);
  const capFee = Math.max(0, optionPrice) * (Math.max(0, capPct) / 100);
  return Math.min(pctFee, capFee);
}

export function evaluateContract(
  contract: MatchedContract,
  direction: DirectionMode,
  fees: FeeConfig
): EvaluatedOpportunity[] {
  const results: EvaluatedOpportunity[] = [];
  const deltaSpot =
    contract.delta.spotPrice ?? contract.bybit.underlyingPrice ?? 0;
  const bybitUnderlying =
    contract.bybit.underlyingPrice ?? contract.delta.spotPrice ?? 0;

  // Buy on Delta (at Delta ask), sell on Bybit (at Bybit bid)
  if (
    (direction === 'delta_to_bybit' || direction === 'both') &&
    contract.delta.ask > 0 &&
    contract.bybit.bid > 0
  ) {
    const diffUsd = contract.bybit.bid - contract.delta.ask;
    if (diffUsd > 0) {
      const diffPct = (diffUsd / contract.delta.ask) * 100;
      const deltaFeeUsd = calculateOptionFee(
        deltaSpot,
        contract.delta.ask,
        fees.deltaTakerPct,
        fees.deltaCapPct
      );
      const bybitFeeUsd = calculateOptionFee(
        bybitUnderlying,
        contract.bybit.bid,
        fees.bybitTakerPct,
        fees.bybitCapPct
      );
      const totalFeeUsd = deltaFeeUsd + bybitFeeUsd;
      const netUsd = diffUsd - totalFeeUsd;
      const netPct = (netUsd / contract.delta.ask) * 100;

      results.push({
        id: `${contract.id}:D2B`,
        contract,
        asset: contract.asset,
        expiry: contract.expiry,
        strike: contract.strike,
        optionType: contract.optionType,
        deltaBid: contract.delta.bid,
        deltaAsk: contract.delta.ask,
        bybitBid: contract.bybit.bid,
        bybitAsk: contract.bybit.ask,
        buyOn: 'Delta',
        sellOn: 'Bybit',
        entryPrice: contract.delta.ask,
        exitPrice: contract.bybit.bid,
        diffUsd,
        diffPct,
        deltaFeeUsd,
        bybitFeeUsd,
        totalFeeUsd,
        netUsd,
        netPct,
      });
    }
  }

  // Buy on Bybit (at Bybit ask), sell on Delta (at Delta bid)
  if (
    (direction === 'bybit_to_delta' || direction === 'both') &&
    contract.bybit.ask > 0 &&
    contract.delta.bid > 0
  ) {
    const diffUsd = contract.delta.bid - contract.bybit.ask;
    if (diffUsd > 0) {
      const diffPct = (diffUsd / contract.bybit.ask) * 100;
      const bybitFeeUsd = calculateOptionFee(
        bybitUnderlying,
        contract.bybit.ask,
        fees.bybitTakerPct,
        fees.bybitCapPct
      );
      const deltaFeeUsd = calculateOptionFee(
        deltaSpot,
        contract.delta.bid,
        fees.deltaTakerPct,
        fees.deltaCapPct
      );
      const totalFeeUsd = deltaFeeUsd + bybitFeeUsd;
      const netUsd = diffUsd - totalFeeUsd;
      const netPct = (netUsd / contract.bybit.ask) * 100;

      results.push({
        id: `${contract.id}:B2D`,
        contract,
        asset: contract.asset,
        expiry: contract.expiry,
        strike: contract.strike,
        optionType: contract.optionType,
        deltaBid: contract.delta.bid,
        deltaAsk: contract.delta.ask,
        bybitBid: contract.bybit.bid,
        bybitAsk: contract.bybit.ask,
        buyOn: 'Bybit',
        sellOn: 'Delta',
        entryPrice: contract.bybit.ask,
        exitPrice: contract.delta.bid,
        diffUsd,
        diffPct,
        deltaFeeUsd,
        bybitFeeUsd,
        totalFeeUsd,
        netUsd,
        netPct,
      });
    }
  }

  return results;
}

export function sortOpportunities(
  rows: EvaluatedOpportunity[],
  column: SortColumn,
  dir: 'asc' | 'desc'
): EvaluatedOpportunity[] {
  const factor = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    switch (column) {
      case 'asset':
        return a.asset.localeCompare(b.asset) * factor || (b.diffUsd - a.diffUsd);
      case 'expiry':
        return a.expiry.localeCompare(b.expiry) * factor || (b.diffUsd - a.diffUsd);
      case 'optionType':
        return a.optionType.localeCompare(b.optionType) * factor || (b.diffUsd - a.diffUsd);
      case 'buyOn':
        return a.buyOn.localeCompare(b.buyOn) * factor || (b.diffUsd - a.diffUsd);
      case 'strike':
        return (a.strike - b.strike) * factor;
      case 'deltaBid':
        return (a.deltaBid - b.deltaBid) * factor;
      case 'deltaAsk':
        return (a.deltaAsk - b.deltaAsk) * factor;
      case 'bybitBid':
        return (a.bybitBid - b.bybitBid) * factor;
      case 'bybitAsk':
        return (a.bybitAsk - b.bybitAsk) * factor;
      case 'diffUsd':
        return (a.diffUsd - b.diffUsd) * factor;
      case 'diffPct':
        return (a.diffPct - b.diffPct) * factor;
      case 'netUsd':
        return (a.netUsd - b.netUsd) * factor;
      default:
        return (b.diffUsd - a.diffUsd);
    }
  });
}

export function sortOptionToColumn(option: SortOption): {
  column: SortColumn;
  dir: 'asc' | 'desc';
} {
  switch (option) {
    case 'diff_usd_desc':
      return { column: 'diffUsd', dir: 'desc' };
    case 'diff_usd_asc':
      return { column: 'diffUsd', dir: 'asc' };
    case 'diff_pct_desc':
      return { column: 'diffPct', dir: 'desc' };
    case 'net_desc':
      return { column: 'netUsd', dir: 'desc' };
    case 'expiry_asc':
      return { column: 'expiry', dir: 'asc' };
    case 'strike_asc':
      return { column: 'strike', dir: 'asc' };
    case 'strike_desc':
      return { column: 'strike', dir: 'desc' };
  }
}

export function formatMoney(value: number, decimals = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatStrike(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US');
  }
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatUpdatedTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return '--:--:--';
  }
}

export function formatExpiryDisplay(isoDate: string): string {
  return isoDate;
}

export function formatIvPercent(iv: number | null): string {
  if (iv === null || !Number.isFinite(iv) || iv <= 0) return '—';
  // Exchanges report IV either as decimal (0.62) or percentage (62)
  const pct = iv <= 10 ? iv * 100 : iv;
  return `${pct.toFixed(1)}%`;
}

export function formatSize(size: number | null): string {
  if (size === null || !Number.isFinite(size)) return '—';
  if (size >= 1000) return size.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (size >= 10) return size.toLocaleString('en-US', { maximumFractionDigits: 1 });
  return size.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

export function buildDeltaOptionUrl(contract: MatchedContract): string {
  return `https://www.delta.exchange/app/options_chain/trade/${encodeURIComponent(
    contract.asset
  )}/${encodeURIComponent(contract.delta.symbol)}`;
}

export function buildBybitOptionUrl(contract: MatchedContract): string {
  return `https://www.bybit.com/trade/option/usdc/${encodeURIComponent(contract.asset)}`;
}

export function exportOpportunitiesCsv(rows: EvaluatedOpportunity[]): void {
  const headers = [
    'Asset',
    'Expiry',
    'Strike',
    'C/P',
    'Delta Symbol',
    'Bybit Symbol',
    'Delta Bid',
    'Delta Ask',
    'Bybit Bid',
    'Bybit Ask',
    'Buy On',
    'Diff ($)',
    'Diff (%)',
    'Delta Fee ($)',
    'Bybit Fee ($)',
    'Total Fee ($)',
    'Net Edge ($)',
  ];

  const escapeCsv = (val: string | number): string => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.asset,
        r.expiry,
        r.strike,
        r.optionType,
        r.contract.delta.symbol,
        r.contract.bybit.symbol,
        r.deltaBid.toFixed(2),
        r.deltaAsk.toFixed(2),
        r.bybitBid.toFixed(2),
        r.bybitAsk.toFixed(2),
        r.buyOn,
        r.diffUsd.toFixed(2),
        r.diffPct.toFixed(2),
        r.deltaFeeUsd.toFixed(2),
        r.bybitFeeUsd.toFixed(2),
        r.totalFeeUsd.toFixed(2),
        r.netUsd.toFixed(2),
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `options-cross-scanner-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
