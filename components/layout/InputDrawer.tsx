'use client';
import { X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { MARKET_SYMBOLS } from '@/lib/config';
import { formatUsdCompact } from '@/lib/utils/format';

function SliderRow({
  label, value, min, max, step = 1,
  onChange, fmt,
}: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; fmt?: (v: number) => string;
}) {
  const display = fmt ? fmt(value) : value.toLocaleString();
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="text-xs text-gray-500 w-28 shrink-0 truncate">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="flex-1 h-1 accent-cyan-400"
      />
      <span className="text-xs font-mono tabular-nums text-gray-300 w-16 text-right shrink-0">{display}</span>
    </div>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-4 mb-1 pb-1 border-b border-[#1f2937]">
      <p className="text-xs uppercase tracking-wider text-gray-500">{children}</p>
    </div>
  );
}

export function InputDrawer() {
  const {
    inputDrawerOpen, setInputDrawerOpen,
    todayInput, updateTodayInput, updateMarketInput,
  } = useStore();

  if (!inputDrawerOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40"
        onClick={() => setInputDrawerOpen(false)}
      />

      {/* Drawer */}
      <aside className="fixed right-0 top-0 z-50 h-full w-80 bg-[#11161d] border-l border-[#1f2937] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1f2937]">
          <p className="text-sm font-medium text-gray-200">Manual Input</p>
          <button onClick={() => setInputDrawerOpen(false)} className="text-gray-500 hover:text-gray-200">
            <X size={16} />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto px-4 pb-6">

          {/* Pool */}
          <SectionHeader>Pool Metrics</SectionHeader>
          <SliderRow
            label="WLP TVL"
            value={todayInput.wlp_tvl}
            min={1_000_000} max={50_000_000} step={100_000}
            onChange={v => updateTodayInput({ wlp_tvl: v })}
            fmt={formatUsdCompact}
          />
          <SliderRow
            label="Active Traders"
            value={todayInput.active_traders_24h}
            min={0} max={10_000} step={10}
            onChange={v => updateTodayInput({ active_traders_24h: v })}
          />
          <SliderRow
            label="New Users 24h"
            value={todayInput.new_users_24h}
            min={0} max={2_000} step={5}
            onChange={v => updateTodayInput({ new_users_24h: v })}
          />
          <SliderRow
            label="D7 Retention"
            value={Math.round((todayInput.d7_retention_rate ?? 0.38) * 100)}
            min={0} max={100} step={1}
            onChange={v => updateTodayInput({ d7_retention_rate: v / 100 })}
            fmt={v => `${v}%`}
          />

          {/* Per-market */}
          <SectionHeader>Per-Market OI &amp; Volume</SectionHeader>
          {MARKET_SYMBOLS.map(sym => {
            const mkt = todayInput.markets[sym];
            return (
              <div key={sym} className="mb-3">
                <p className="text-xs font-mono text-gray-400 mb-1">{sym}</p>
                <SliderRow
                  label="Volume 24h"
                  value={mkt.volume_24h}
                  min={0} max={50_000_000} step={100_000}
                  onChange={v => updateMarketInput(sym, { volume_24h: v })}
                  fmt={formatUsdCompact}
                />
                <SliderRow
                  label="OI Long"
                  value={mkt.oi_long}
                  min={0} max={10_000_000} step={50_000}
                  onChange={v => updateMarketInput(sym, { oi_long: v })}
                  fmt={formatUsdCompact}
                />
                <SliderRow
                  label="OI Short"
                  value={mkt.oi_short}
                  min={0} max={10_000_000} step={50_000}
                  onChange={v => updateMarketInput(sym, { oi_short: v })}
                  fmt={formatUsdCompact}
                />
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}
