'use client';
import { useStore } from '@/lib/store';
import { DataPanel } from '@/components/shared/DataPanel';
import { ZoneBadge } from '@/components/shared/ZoneBadge';
import { MetricLabel } from '@/components/shared/MetricLabel';
import { DecisionMatrix } from '@/components/charts/DecisionMatrix';
import { MARKET_SYMBOLS } from '@/lib/config';
import type { MatrixMarketPoint } from '@/components/charts/DecisionMatrix';
import type { SimulatorInputs, PointsWeights } from '@/lib/types';
import { getNetOIZoneColor, getTotalOIZoneColor, getReserveZoneColor, getQuadrantColorHex } from '@/lib/utils/colors';
import { formatUsdCompact, formatPct } from '@/lib/utils/format';

// ─── Weight auto-rebalance ────────────────────────────────────────────────────

function rebalanceWeights(weights: PointsWeights, changedKey: keyof PointsWeights, newValue: number): PointsWeights {
  const oldValue   = weights[changedKey];
  const remaining  = Math.max(0, 1 - newValue);
  const oldRemain  = Math.max(0.001, 1 - oldValue);
  const scale      = remaining / oldRemain;
  const result     = { ...weights, [changedKey]: newValue };
  for (const key of Object.keys(weights) as (keyof PointsWeights)[]) {
    if (key !== changedKey) result[key] = weights[key] * scale;
  }
  return result;
}

function rebalanceAlloc(alloc: { lp_apr_boost: number; trading_rebate: number; referral_bonus: number }, changedKey: keyof typeof alloc, newRatio: number, total: number) {
  const newValue  = newRatio * total;
  const keys      = Object.keys(alloc) as (keyof typeof alloc)[];
  const oldRemain = total - alloc[changedKey];
  const newRemain = total - newValue;
  const result    = { ...alloc, [changedKey]: newValue };
  for (const key of keys) {
    if (key !== changedKey) {
      result[key] = oldRemain > 0.01 ? alloc[key] * (newRemain / oldRemain) : newRemain / (keys.length - 1);
    }
  }
  return result;
}

// ─── Input controls ───────────────────────────────────────────────────────────

function SliderInput({ label, value, min, max, step = 1, onChange, fmt }: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; fmt?: (v: number) => string;
}) {
  const display = fmt ? fmt(value) : value.toLocaleString();
  return (
    <div className="flex flex-col gap-1 mb-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500">{label}</span>
        <span className="text-xs font-mono tabular-nums text-gray-300">{display}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-1 accent-cyan-400"
      />
    </div>
  );
}

function WeightSlider({ label, weightKey, weights, onChange }: {
  label: string; weightKey: keyof PointsWeights;
  weights: PointsWeights; onChange: (key: keyof PointsWeights, v: number) => void;
}) {
  return (
    <div className="flex items-center gap-2 mb-1.5">
      <span className="text-xs text-gray-500 w-24 shrink-0">{label}</span>
      <input
        type="range" min={0} max={100} step={1}
        value={Math.round(weights[weightKey] * 100)}
        onChange={e => onChange(weightKey, Number(e.target.value) / 100)}
        className="flex-1 h-1 accent-purple-400"
      />
      <span className="text-xs font-mono tabular-nums text-purple-300 w-8 text-right">
        {(weights[weightKey] * 100).toFixed(0)}%
      </span>
    </div>
  );
}

// ─── Scenario buttons ─────────────────────────────────────────────────────────

function ScenarioButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-1.5 text-xs font-mono border border-[#374151] rounded-sm text-gray-400 hover:text-gray-200 hover:border-gray-500 transition-colors"
    >
      {label}
    </button>
  );
}

// ─── Comparison metric card ───────────────────────────────────────────────────

function CompareCard({ label, current, simulated, fmt = (v: number) => `${(v * 100).toFixed(1)}%` }: {
  label: string; current: number; simulated: number; fmt?: (v: number) => string;
}) {
  const delta  = simulated - current;
  const color  = delta >= 0 ? 'text-green-400' : 'text-red-400';
  const arrow  = delta >= 0 ? '▲' : '▼';
  return (
    <div className="border border-[#1f2937] bg-[#11161d] rounded-sm p-3">
      <MetricLabel>{label}</MetricLabel>
      <div className="mt-1 flex items-center gap-2">
        <span className="font-mono tabular-nums text-lg text-gray-200">{fmt(current)}</span>
        <span className="text-gray-600">→</span>
        <span className={`font-mono tabular-nums text-lg ${color}`}>{fmt(simulated)}</span>
        <span className={`text-xs font-mono ${color} ml-1`}>{arrow}{Math.abs(delta * 100).toFixed(1)}pp</span>
      </div>
    </div>
  );
}

// ─── Recommendation block (condensed) ─────────────────────────────────────────

function MiniRecommendation({ recs }: { recs: any }) {
  if (!recs) return null;
  return (
    <div className="border border-[#374151] rounded-sm p-3 font-mono text-xs bg-[#0d1218] mt-3">
      <p className="text-gray-500 mb-1">── Simulated Recommendations ──</p>
      <p className={`${recs.severity === 'critical' ? 'text-red-400' : recs.severity === 'warning' ? 'text-yellow-400' : 'text-green-400'} mb-2`}>
        {recs.summary}
      </p>
      {recs.boost.length > 0 && <p className="text-green-400">▲ Boost: {recs.boost.join(', ').replace(/_/g, ' ')}</p>}
      {recs.trim.length  > 0 && <p className="text-red-400">▼ Trim: {recs.trim.join(', ').replace(/_/g, ' ')}</p>}
    </div>
  );
}

// ─── Health Donut (mini) ──────────────────────────────────────────────────────

function MiniDonut({ current, simulated }: { current: number; simulated: number }) {
  const makeArc = (score: number, offset: number, color: string, opacity: number) => {
    const r = 40; const cx = 50; const cy = 50;
    const circ = 2 * Math.PI * r;
    const fill = circ * (score / 100);
    return (
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={7}
        strokeDasharray={`${fill} ${circ - fill}`}
        strokeLinecap="round" strokeOpacity={opacity}
        transform={`rotate(-90 ${cx} ${cy})`}
      />
    );
  };
  const color = (s: number) => s >= 70 ? '#10b981' : s >= 40 ? '#fbbf24' : '#ef4444';
  return (
    <svg viewBox="0 0 100 100" width={100} height={100}>
      <circle cx={50} cy={50} r={40} fill="none" stroke="#1f2937" strokeWidth={7} />
      {makeArc(current, 0, color(current), 0.35)}
      {makeArc(simulated, 0, color(simulated), 1)}
      <text x={50} y={47} textAnchor="middle" dominantBaseline="middle"
        fill="#e5e7eb" fontSize="18" fontFamily="var(--font-jetbrains-mono)">
        {simulated}
      </text>
      <text x={50} y={62} textAnchor="middle" dominantBaseline="middle"
        fill="#6b7280" fontSize="9" fontFamily="var(--font-jetbrains-mono)">
        was {current}
      </text>
    </svg>
  );
}

// ─── Main View ────────────────────────────────────────────────────────────────

export function SimulatorView() {
  const {
    simulatorInputs, simulatorDerived, simulatorRecs,
    todayDerived, todayInput,
    updateSimulatorInputs, resetSimulator, loadScenario,
  } = useStore();

  const sim = simulatorInputs;

  const updateWeights = (key: keyof PointsWeights, v: number) => {
    const newWeights = rebalanceWeights(sim.points_weights, key, v);
    updateSimulatorInputs({ points_weights: newWeights });
  };

  const updateMoonshotAlloc = (key: keyof typeof sim.moonshot_allocation, ratio: number) => {
    const newAlloc = rebalanceAlloc(sim.moonshot_allocation, key, ratio, sim.moonshot_budget);
    updateSimulatorInputs({ moonshot_allocation: newAlloc });
  };

  const updateMarket = (sym: string, field: string, v: number) => {
    updateSimulatorInputs({
      markets: { ...sim.markets, [sym]: { ...sim.markets[sym as keyof typeof sim.markets], [field]: v } },
    });
  };

  // Build matrix data for preview
  const simMarkets: MatrixMarketPoint[] = simulatorDerived ? MARKET_SYMBOLS.map(sym => {
    const m = simulatorDerived.per_market[sym];
    return {
      symbol: sym, x: m.net_oi_ratio, y: m.total_oi_ratio,
      oiShare: simulatorDerived.total_oi > 0 ? m.total_oi / simulatorDerived.total_oi : 0,
      quadrant: m.quadrant, netOiUsd: m.net_oi, totalOiUsd: m.total_oi,
    };
  }) : [];

  return (
    <div className="flex gap-4 p-4 h-full">

      {/* ── Left: Input Panel (40%) ── */}
      <div className="w-[40%] shrink-0 overflow-y-auto space-y-3">

        {/* Scenario presets */}
        <DataPanel title="Scenario Presets">
          <div className="flex gap-2 flex-wrap">
            <ScenarioButton label="Day 1 Launch"   onClick={() => loadScenario('day1_launch')} />
            <ScenarioButton label="Week 4 Mature"  onClick={() => loadScenario('week4_mature')} />
            <ScenarioButton label="Stress Test"    onClick={() => loadScenario('stress_test')} />
            <button onClick={resetSimulator} className="px-3 py-1.5 text-xs font-mono border border-cyan-900 rounded-sm text-cyan-500 hover:text-cyan-300 transition-colors ml-auto">
              ↺ Reset
            </button>
          </div>
        </DataPanel>

        {/* WLP TVL */}
        <DataPanel title="Pool">
          <SliderInput
            label="WLP TVL"
            value={sim.wlp_tvl} min={500_000} max={50_000_000} step={100_000}
            onChange={v => updateSimulatorInputs({ wlp_tvl: v })}
            fmt={formatUsdCompact}
          />
        </DataPanel>

        {/* Markets */}
        <DataPanel title="Per-Market OI" noPadding>
          <div className="p-3 max-h-52 overflow-y-auto space-y-3">
            {MARKET_SYMBOLS.map(sym => {
              const mkt = sim.markets[sym as keyof typeof sim.markets];
              return (
                <div key={sym}>
                  <p className="text-xs font-mono text-gray-400 mb-1">{sym}</p>
                  <SliderInput label="Volume" value={mkt.volume_24h} min={0} max={30_000_000} step={100_000}
                    onChange={v => updateMarket(sym, 'volume_24h', v)} fmt={formatUsdCompact} />
                  <SliderInput label="OI Long" value={mkt.oi_long} min={0} max={8_000_000} step={50_000}
                    onChange={v => updateMarket(sym, 'oi_long', v)} fmt={formatUsdCompact} />
                  <SliderInput label="OI Short" value={mkt.oi_short} min={0} max={8_000_000} step={50_000}
                    onChange={v => updateMarket(sym, 'oi_short', v)} fmt={formatUsdCompact} />
                </div>
              );
            })}
          </div>
        </DataPanel>

        {/* Points Program */}
        <DataPanel title="Points Program">
          <SliderInput
            label="Total Emission" value={sim.points_emission}
            min={50_000} max={1_000_000} step={10_000}
            onChange={v => updateSimulatorInputs({ points_emission: v })}
            fmt={v => `${(v / 1000).toFixed(0)}K pts`}
          />
          <p className="text-xs text-gray-600 mb-1 mt-1">Weights (auto-rebalance)</p>
          <WeightSlider label="Trading Vol"  weightKey="trading_volume"   weights={sim.points_weights} onChange={updateWeights} />
          <WeightSlider label="WLP LP"       weightKey="wlp_lp"           weights={sim.points_weights} onChange={updateWeights} />
          <WeightSlider label="Referral"     weightKey="referral"         weights={sim.points_weights} onChange={updateWeights} />
          <WeightSlider label="AI Copilot"   weightKey="ai_copilot_usage" weights={sim.points_weights} onChange={updateWeights} />
          <WeightSlider label="Holding Lock" weightKey="holding_lock"     weights={sim.points_weights} onChange={updateWeights} />
          <SliderInput
            label="PnL Compensation" value={Math.round(sim.pnl_compensation * 100)}
            min={0} max={50} step={1}
            onChange={v => updateSimulatorInputs({ pnl_compensation: v / 100 })}
            fmt={v => `${v}%`}
          />
        </DataPanel>

        {/* Moonshot */}
        <DataPanel title="Moonshot Incentive">
          <SliderInput
            label="Weekly Budget" value={sim.moonshot_budget}
            min={10_000} max={500_000} step={1_000}
            onChange={v => updateSimulatorInputs({ moonshot_budget: v })}
            fmt={formatUsdCompact}
          />
          <p className="text-xs text-gray-600 mb-1 mt-1">Allocation (auto-rebalance)</p>
          {(['lp_apr_boost', 'trading_rebate', 'referral_bonus'] as const).map(key => {
            const ratio = sim.moonshot_budget > 0 ? sim.moonshot_allocation[key] / sim.moonshot_budget : 0;
            const label = key === 'lp_apr_boost' ? 'LP APR Boost' : key === 'trading_rebate' ? 'Trading Rebate' : 'Referral Bonus';
            return (
              <div key={key} className="flex items-center gap-2 mb-1.5">
                <span className="text-xs text-gray-500 w-28 shrink-0">{label}</span>
                <input type="range" min={0} max={100} step={1}
                  value={Math.round(ratio * 100)}
                  onChange={e => updateMoonshotAlloc(key, Number(e.target.value) / 100)}
                  className="flex-1 h-1 accent-orange-400"
                />
                <span className="text-xs font-mono tabular-nums text-orange-300 w-8 text-right">
                  {(ratio * 100).toFixed(0)}%
                </span>
              </div>
            );
          })}
        </DataPanel>
      </div>

      {/* ── Right: Preview (60%) ── */}
      <div className="flex-1 overflow-y-auto space-y-3">
        {simulatorDerived && (
          <>
            {/* Metric cards */}
            <div className="grid grid-cols-3 gap-3">
              <CompareCard label="Net OI / WLP"   current={todayDerived.net_oi_ratio}  simulated={simulatorDerived.net_oi_ratio} />
              <CompareCard label="Total OI / WLP" current={todayDerived.total_oi_ratio} simulated={simulatorDerived.total_oi_ratio} />
              <CompareCard label="Reserve Util"   current={todayDerived.reserve_util}   simulated={simulatorDerived.reserve_util} />
            </div>

            {/* Decision matrix */}
            <DataPanel title="Simulated Position (purple = sim, cyan = current)" noPadding>
              <div className="p-2">
                <DecisionMatrix
                  poolX={todayDerived.net_oi_ratio}
                  poolY={todayDerived.total_oi_ratio}
                  markets={simMarkets}
                  simPoolX={simulatorDerived.net_oi_ratio}
                  simPoolY={simulatorDerived.total_oi_ratio}
                  height={320}
                />
              </div>
            </DataPanel>

            {/* Health donut comparison */}
            <DataPanel title="Health Score">
              <div className="flex items-center gap-4">
                <MiniDonut
                  current={todayDerived.overall_health_score}
                  simulated={simulatorDerived.overall_health_score}
                />
                <div className="text-xs font-mono space-y-1">
                  <p className="text-gray-500">Current:   <span className="text-gray-200">{todayDerived.overall_health_score} / 100</span></p>
                  <p className="text-gray-500">Simulated: <span className={simulatorDerived.overall_health_score >= todayDerived.overall_health_score ? 'text-green-400' : 'text-red-400'}>
                    {simulatorDerived.overall_health_score} / 100
                  </span></p>
                </div>
              </div>
            </DataPanel>

            {/* Recommendations */}
            <MiniRecommendation recs={simulatorRecs} />
          </>
        )}
      </div>
    </div>
  );
}
