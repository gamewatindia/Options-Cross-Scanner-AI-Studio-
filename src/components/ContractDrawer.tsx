import { ArrowRight, ExternalLink, X } from 'lucide-react';
import {
  buildBybitOptionUrl,
  buildDeltaOptionUrl,
  formatIvPercent,
  formatMoney,
  formatSize,
  formatStrike,
} from '../lib/scanner.ts';
import type { EvaluatedOpportunity } from '../types.ts';

interface ContractDrawerProps {
  opportunity: EvaluatedOpportunity | null;
  onClose: () => void;
}

export function ContractDrawer({ opportunity, onClose }: ContractDrawerProps) {
  if (!opportunity) return null;

  const { contract } = opportunity;
  const isCall = opportunity.optionType === 'Call';
  const netPositive = opportunity.netUsd > 0;
  const buyLeg = opportunity.buyOn === 'Delta' ? contract.delta : contract.bybit;
  const sellLeg = opportunity.sellOn === 'Delta' ? contract.delta : contract.bybit;

  const deltaUrl = buildDeltaOptionUrl(contract);
  const bybitUrl = buildBybitOptionUrl(contract);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Contract spread details"
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-[#1f2a3c] bg-[#0e1520] text-[#f1f5f9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#1f2a3c] px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#8b9bb4]">
              <span>{opportunity.asset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{opportunity.expiry}</span>
              <span aria-hidden="true">·</span>
              <span className={isCall ? 'text-[#34d399]' : 'text-[#f87171]'}>
                {opportunity.optionType}
              </span>
            </div>
            <h2 className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
              Strike ${formatStrike(opportunity.strike)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-[#8b9bb4] transition-colors hover:bg-[#192334] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff]"
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Execution path summary */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg border border-[#1f2a3c] bg-[#111824] p-4">
            <div>
              <div className="text-xs text-[#8b9bb4]">
                Buy on {opportunity.buyOn}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
                ${formatMoney(opportunity.entryPrice)}
              </div>
              <div className="mt-0.5 text-xs text-[#7c8ea8]">
                Ask size: {formatSize(buyLeg.askSize)}
              </div>
            </div>

            <ArrowRight className="h-4 w-4 text-[#8b9bb4]" aria-hidden="true" />

            <div className="text-right">
              <div className="text-xs text-[#8b9bb4]">
                Sell on {opportunity.sellOn}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
                ${formatMoney(opportunity.exitPrice)}
              </div>
              <div className="mt-0.5 text-xs text-[#7c8ea8]">
                Bid size: {formatSize(sellLeg.bidSize)}
              </div>
            </div>
          </div>

          {/* Edge & Fee breakdown */}
          <section className="space-y-2.5 border-b border-[#1f2a3c] pb-5">
            <h3 className="text-xs font-medium text-[#cbd5e1]">
              Spread & estimated fee breakdown
            </h3>
            <div className="space-y-2 font-mono text-sm tabular-nums">
              <div className="flex items-center justify-between">
                <span className="font-sans text-xs text-[#8b9bb4]">
                  Gross spread ({opportunity.sellOn} bid − {opportunity.buyOn}{' '}
                  ask)
                </span>
                <span className="font-medium text-[#4ade80]">
                  +${formatMoney(opportunity.diffUsd)} (
                  {opportunity.diffPct.toFixed(2)}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-sans text-xs text-[#8b9bb4]">
                  Delta Exchange fee
                </span>
                <span className="text-[#9fb0c9]">
                  −${formatMoney(opportunity.deltaFeeUsd)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-sans text-xs text-[#8b9bb4]">
                  Bybit fee
                </span>
                <span className="text-[#9fb0c9]">
                  −${formatMoney(opportunity.bybitFeeUsd)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#1f2a3c] pt-2.5">
                <span className="font-sans text-xs font-medium text-[#f1f5f9]">
                  Net edge per 1.0 contract
                </span>
                <span
                  className={`font-semibold ${
                    netPositive ? 'text-[#4ade80]' : 'text-[#9fb0c9]'
                  }`}
                >
                  {netPositive ? '+' : ''}${formatMoney(opportunity.netUsd)}
                </span>
              </div>
            </div>
          </section>

          {/* Side-by-side book comparison */}
          <section className="space-y-3">
            <h3 className="text-xs font-medium text-[#cbd5e1]">
              Contract quotes & greeks
            </h3>
            <div className="overflow-hidden rounded-lg border border-[#1f2a3c]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#1f2a3c] bg-[#111824] text-[#8b9bb4]">
                    <th className="px-3.5 py-2.5 text-left font-medium">
                      Metric
                    </th>
                    <th className="px-3.5 py-2.5 text-right font-medium">
                      Delta India
                    </th>
                    <th className="px-3.5 py-2.5 text-right font-medium">
                      Bybit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#182231] font-mono tabular-nums">
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Symbol
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.delta.symbol}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.bybit.symbol}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Best bid / size
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#f1f5f9]">
                      {formatMoney(contract.delta.bid)} /{' '}
                      <span className="text-[#7c8ea8]">
                        {formatSize(contract.delta.bidSize)}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#f1f5f9]">
                      {formatMoney(contract.bybit.bid)} /{' '}
                      <span className="text-[#7c8ea8]">
                        {formatSize(contract.bybit.bidSize)}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Best ask / size
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#f1f5f9]">
                      {formatMoney(contract.delta.ask)} /{' '}
                      <span className="text-[#7c8ea8]">
                        {formatSize(contract.delta.askSize)}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#f1f5f9]">
                      {formatMoney(contract.bybit.ask)} /{' '}
                      <span className="text-[#7c8ea8]">
                        {formatSize(contract.bybit.askSize)}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Mark price
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.delta.markPrice !== null
                        ? formatMoney(contract.delta.markPrice)
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.bybit.markPrice !== null
                        ? formatMoney(contract.bybit.markPrice)
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Spot / Index
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.delta.spotPrice !== null
                        ? formatMoney(contract.delta.spotPrice)
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.bybit.spotPrice !== null
                        ? formatMoney(contract.bybit.spotPrice)
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Mark IV
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {formatIvPercent(contract.delta.markIv)}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {formatIvPercent(contract.bybit.markIv)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      Delta greek
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.delta.deltaGreek !== null
                        ? contract.delta.deltaGreek.toFixed(3)
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {contract.bybit.deltaGreek !== null
                        ? contract.bybit.deltaGreek.toFixed(3)
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 font-sans text-[#8b9bb4]">
                      24h Volume
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {formatSize(contract.delta.volume)}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[#cbd5e1]">
                      {formatSize(contract.bybit.volume)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed text-[#7c8ea8]">
              Verify live orderbook depth and contract multipliers on each
              exchange before executing. Delta Exchange sizes shown above are in
              exchange contract units; Bybit sizes are in underlying coin units.
            </p>
          </section>
        </div>

        {/* External links */}
        <div className="grid grid-cols-2 gap-3 border-t border-[#1f2a3c] px-6 py-4">
          <a
            href={deltaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2a384e] bg-[#141d2c] px-3 py-2.5 text-xs font-medium text-[#f1f5f9] transition-colors hover:border-[#3e5272] hover:bg-[#192538]"
          >
            Open on Delta
            <ExternalLink className="h-3.5 w-3.5 text-[#8b9bb4]" />
          </a>
          <a
            href={bybitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2a384e] bg-[#141d2c] px-3 py-2.5 text-xs font-medium text-[#f1f5f9] transition-colors hover:border-[#3e5272] hover:bg-[#192538]"
          >
            Open on Bybit
            <ExternalLink className="h-3.5 w-3.5 text-[#8b9bb4]" />
          </a>
        </div>
      </div>
    </div>
  );
}
