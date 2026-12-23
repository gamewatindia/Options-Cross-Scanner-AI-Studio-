export type AssetSymbol = 'BTC' | 'ETH' | 'XAUT';
export type OptionType = 'Call' | 'Put';
export type DirectionMode = 'delta_to_bybit' | 'bybit_to_delta' | 'both';
export type AssetFilter = 'ALL' | AssetSymbol;
export type TypeFilter = 'ALL' | OptionType;
export type SortOption =
  | 'diff_usd_desc'
  | 'diff_usd_asc'
  | 'diff_pct_desc'
  | 'net_desc'
  | 'expiry_asc'
  | 'strike_asc'
  | 'strike_desc';

export type SortColumn =
  | 'asset'
  | 'expiry'
  | 'strike'
  | 'optionType'
  | 'deltaBid'
  | 'deltaAsk'
  | 'bybitBid'
  | 'bybitAsk'
  | 'buyOn'
  | 'diffUsd'
  | 'diffPct'
  | 'netUsd';

export interface SourceStatus {
  exchange: 'Delta' | 'Bybit';
  asset: AssetSymbol;
  contracts: number;
  spotPrice: number | null;
  ok: boolean;
  error?: string;
}

export interface ExchangeLeg {
  symbol: string;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  markPrice: number | null;
  spotPrice: number | null;
  underlyingPrice: number | null;
  bidIv: number | null;
  askIv: number | null;
  markIv: number | null;
  deltaGreek: number | null;
  volume: number | null;
  openInterest: number | null;
}

export interface MatchedContract {
  id: string;
  asset: AssetSymbol;
  expiry: string; // YYYY-MM-DD
  strike: number;
  optionType: OptionType;
  delta: ExchangeLeg;
  bybit: ExchangeLeg;
}

export interface ScanResponse {
  updatedAt: string;
  sources: SourceStatus[];
  matchedCount: number;
  expiries: string[];
  contracts: MatchedContract[];
}

export interface FeeConfig {
  deltaTakerPct: number; // % of underlying spot per contract
  deltaCapPct: number; // % of option premium cap
  bybitTakerPct: number; // % of underlying price per contract
  bybitCapPct: number; // % of option premium cap
}

export interface EvaluatedOpportunity {
  id: string;
  contract: MatchedContract;
  asset: AssetSymbol;
  expiry: string;
  strike: number;
  optionType: OptionType;
  deltaBid: number;
  deltaAsk: number;
  bybitBid: number;
  bybitAsk: number;
  buyOn: 'Delta' | 'Bybit';
  sellOn: 'Bybit' | 'Delta';
  entryPrice: number; // ask of cheaper exchange
  exitPrice: number; // bid of dearer exchange
  diffUsd: number;
  diffPct: number;
  deltaFeeUsd: number;
  bybitFeeUsd: number;
  totalFeeUsd: number;
  netUsd: number;
  netPct: number;
}
