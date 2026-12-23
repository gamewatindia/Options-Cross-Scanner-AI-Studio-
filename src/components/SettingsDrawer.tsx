import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_FEE_CONFIG } from '../lib/scanner.ts';
import type { DirectionMode, FeeConfig } from '../types.ts';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  direction: DirectionMode;
  onDirectionChange: (dir: DirectionMode) => void;
  refreshIntervalSec: number;
  onRefreshIntervalChange: (sec: number) => void;
  fees: FeeConfig;
  onFeesChange: (fees: FeeConfig) => void;
}

const DIRECTION_OPTIONS: { value: DirectionMode; label: string; hint: string }[] = [
  {
    value: 'delta_to_bybit',
    label: 'Delta cheaper → Sell on Bybit',
    hint: 'Bybit bid > Delta ask (default)',
  },
  {
    value: 'bybit_to_delta',
    label: 'Bybit cheaper → Sell on Delta',
    hint: 'Delta bid > Bybit ask',
  },
  {
    value: 'both',
    label: 'Both directions',
    hint: 'Show spreads cheaper on either exchange',
  },
];

const INTERVAL_OPTIONS = [3, 5, 10, 15, 30];

export function SettingsDrawer({
  open,
  onClose,
  direction,
  onDirectionChange,
  refreshIntervalSec,
  onRefreshIntervalChange,
  fees,
  onFeesChange,
}: SettingsDrawerProps) {
  if (!open) return null;

  const updateFee = (key: keyof FeeConfig, raw: string) => {
    const parsed = Number(raw);
    onFeesChange({
      ...fees,
      [key]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Scanner fee and direction settings"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#1f2a3c] bg-[#0e1520] text-[#f1f5f9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1f2a3c] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#f1f5f9]">
              Fees & Scan Settings
            </h2>
            <p className="mt-0.5 text-xs text-[#8b9bb4]">
              Saved locally in your browser
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-[#8b9bb4] transition-colors hover:bg-[#192334] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff]"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Scan direction */}
          <section className="space-y-3">
            <h3 className="text-xs font-medium text-[#cbd5e1]">
              Arbitrage direction
            </h3>
            <div className="space-y-2">
              {DIRECTION_OPTIONS.map((opt) => {
                const active = direction === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onDirectionChange(opt.value)}
                    className={`w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff] ${
                      active
                        ? 'border-[#6d8dff]/70 bg-[#182438] text-white'
                        : 'border-[#1f2a3c] bg-[#111824] text-[#cbd5e1] hover:border-[#2e3e58]'
                    }`}
                  >
                    <div className="text-sm font-medium">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-[#8b9bb4]">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Refresh interval */}
          <section className="space-y-3 border-t border-[#1f2a3c] pt-5">
            <h3 className="text-xs font-medium text-[#cbd5e1]">
              Auto-refresh interval
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {INTERVAL_OPTIONS.map((sec) => {
                const active = refreshIntervalSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onRefreshIntervalChange(sec)}
                    className={`rounded-md border px-2 py-2 font-mono text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff] ${
                      active
                        ? 'border-[#6d8dff] bg-[#6d8dff] text-[#090e17]'
                        : 'border-[#1f2a3c] bg-[#111824] text-[#cbd5e1] hover:border-[#2e3e58]'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </section>

          {/* Fee assumptions */}
          <section className="space-y-4 border-t border-[#1f2a3c] pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-[#cbd5e1]">
                Taker fee model (per contract)
              </h3>
              <button
                type="button"
                onClick={() => onFeesChange(DEFAULT_FEE_CONFIG)}
                className="inline-flex items-center gap-1.5 text-xs text-[#8b9bb4] transition-colors hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset defaults
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#8b9bb4]">
              Net edge subtracts both exchange taker fees, each calculated as a
              percentage of the underlying spot/index price and capped at a
              percentage of the option premium.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="block text-xs text-[#9fb0c9]">
                  Delta taker (% spot)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.005}
                  value={fees.deltaTakerPct}
                  onChange={(e) => updateFee('deltaTakerPct', e.target.value)}
                  className="w-full rounded-md border border-[#1f2a3c] bg-[#111824] px-3 py-2 font-mono text-sm text-[#f1f5f9] tabular-nums focus:border-[#6d8dff] focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs text-[#9fb0c9]">
                  Delta cap (% price)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={fees.deltaCapPct}
                  onChange={(e) => updateFee('deltaCapPct', e.target.value)}
                  className="w-full rounded-md border border-[#1f2a3c] bg-[#111824] px-3 py-2 font-mono text-sm text-[#f1f5f9] tabular-nums focus:border-[#6d8dff] focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs text-[#9fb0c9]">
                  Bybit taker (% index)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.005}
                  value={fees.bybitTakerPct}
                  onChange={(e) => updateFee('bybitTakerPct', e.target.value)}
                  className="w-full rounded-md border border-[#1f2a3c] bg-[#111824] px-3 py-2 font-mono text-sm text-[#f1f5f9] tabular-nums focus:border-[#6d8dff] focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs text-[#9fb0c9]">
                  Bybit cap (% price)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={fees.bybitCapPct}
                  onChange={(e) => updateFee('bybitCapPct', e.target.value)}
                  className="w-full rounded-md border border-[#1f2a3c] bg-[#111824] px-3 py-2 font-mono text-sm text-[#f1f5f9] tabular-nums focus:border-[#6d8dff] focus:outline-none"
                />
              </label>
            </div>
          </section>
        </div>

        <div className="border-t border-[#1f2a3c] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-md bg-[#6d8dff] px-4 py-2.5 text-sm font-semibold text-[#090e17] transition-colors hover:bg-[#829eff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d8dff]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
