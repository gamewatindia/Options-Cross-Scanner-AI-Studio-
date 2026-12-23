import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatMoney, formatStrike } from '../lib/scanner.ts';
import type { EvaluatedOpportunity, SortColumn } from '../types.ts';

interface ScannerTableProps {
  rows: EvaluatedOpportunity[];
  loading: boolean;
  sortColumn: SortColumn;
  sortDir: 'asc' | 'desc';
  onSortColumn: (col: SortColumn) => void;
  onSelectRow: (opp: EvaluatedOpportunity) => void;
  onResetFilters: () => void;
}

interface ColumnDef {
  key: SortColumn;
  label: string;
  align: 'left' | 'right';
}

const COLUMNS: ColumnDef[] = [
  { key: 'asset', label: 'Asset', align: 'left' },
  { key: 'expiry', label: 'Expiry', align: 'left' },
  { key: 'strike', label: 'Strike', align: 'right' },
  { key: 'optionType', label: 'C/P', align: 'left' },
  { key: 'deltaBid', label: 'Delta bid', align: 'right' },
  { key: 'deltaAsk', label: 'Delta ask', align: 'right' },
  { key: 'bybitBid', label: 'Bybit bid', align: 'right' },
  { key: 'bybitAsk', label: 'Bybit ask', align: 'right' },
  { key: 'buyOn', label: 'Buy on', align: 'left' },
  { key: 'diffUsd', label: 'Diff $', align: 'right' },
  { key: 'diffPct', label: 'Diff %', align: 'right' },
  { key: 'netUsd', label: 'Net', align: 'right' },
];

export function ScannerTable({
  rows,
  loading,
  sortColumn,
  sortDir,
  onSortColumn,
  onSelectRow,
  onResetFilters,
}: ScannerTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#1d2738]">
            {COLUMNS.map((col) => {
              const isActive = sortColumn === col.key;
              return (
                <th
                  key={col.key}
                  scope="col"
                  className={`whitespace-nowrap px-2.5 py-2.5 text-[12px] font-medium tracking-[0.01em] text-[#8b9bb4] first:pl-1 last:pr-1 ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSortColumn(col.key)}
                    className={`inline-flex items-center gap-1 transition-colors hover:text-[#e2e8f0] focus-visible:outline-none focus-visible:text-white ${
                      isActive ? 'text-[#e2e8f0]' : ''
                    } ${col.align === 'right' ? 'flex-row-reverse' : ''}`}
                  >
                    <span>{col.label}</span>
                    {isActive ? (
                      sortDir === 'desc' ? (
                        <ArrowDown className="h-3 w-3 text-[#6d8dff]" />
                      ) : (
                        <ArrowUp className="h-3 w-3 text-[#6d8dff]" />
                      )
                    ) : null}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-[#141c2a]">
          {loading && rows.length === 0 ? (
            Array.from({ length: 12 }).map((_, idx) => (
              <tr key={`skeleton-${idx}`} className="h-[42px]">
                {COLUMNS.map((col) => (
                  <td
                    key={col.key}
                    className={`px-2.5 py-2.5 first:pl-1 last:pr-1 ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <div
                      className={`h-3.5 animate-pulse rounded bg-[#162030] ${
                        col.align === 'right' ? 'ml-auto w-14' : 'w-12'
                      }`}
                    />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={COLUMNS.length} className="px-4 py-14 text-center">
                <p className="text-sm font-medium text-[#cbd5e1]">
                  No option contracts match your current filters.
                </p>
                <p className="mt-1 text-xs text-[#8b9bb4]">
                  Try lowering minimum diff/price thresholds or switching expiry
                  to All expiries.
                </p>
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="mt-4 rounded-md border border-[#2a384e] bg-[#141d2c] px-4 py-2 text-xs font-medium text-[#f1f5f9] transition-colors hover:border-[#3f5373] hover:bg-[#1a2538]"
                >
                  Reset filters
                </button>
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const isCall = row.optionType === 'Call';
              const isNetPositive = row.netUsd > 0;
              return (
                <tr
                  key={row.id}
                  onClick={() => onSelectRow(row)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRow(row);
                    }
                  }}
                  className="h-[42px] cursor-pointer transition-colors duration-150 hover:bg-[#121b2a] focus-visible:bg-[#162133] focus-visible:outline-none"
                >
                  <td className="whitespace-nowrap px-2.5 py-2 pl-1 text-left font-medium text-[#e2e8f0]">
                    {row.asset}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-left font-mono text-[13px] tabular-nums text-[#cbd5e1]">
                    {row.expiry}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] tabular-nums text-[#e2e8f0]">
                    {formatStrike(row.strike)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-2.5 py-2 text-left text-[13px] font-medium ${
                      isCall ? 'text-[#34d399]' : 'text-[#f87171]'
                    }`}
                  >
                    {row.optionType}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] tabular-nums text-[#e2e8f0]">
                    {formatMoney(row.deltaBid)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] tabular-nums text-[#e2e8f0]">
                    {formatMoney(row.deltaAsk)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] tabular-nums text-[#e2e8f0]">
                    {formatMoney(row.bybitBid)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] tabular-nums text-[#e2e8f0]">
                    {formatMoney(row.bybitAsk)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-left text-[13px] text-[#e2e8f0]">
                    {row.buyOn}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] font-medium tabular-nums text-[#4ade80]">
                    {formatMoney(row.diffUsd)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[13px] font-medium tabular-nums text-[#4ade80]">
                    {row.diffPct.toFixed(2)}%
                  </td>
                  <td
                    className={`whitespace-nowrap px-2.5 py-2 pr-1 text-right font-mono text-[13px] tabular-nums ${
                      isNetPositive
                        ? 'font-semibold text-[#4ade80]'
                        : 'text-[#7c8ea8]'
                    }`}
                  >
                    {formatMoney(row.netUsd)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
