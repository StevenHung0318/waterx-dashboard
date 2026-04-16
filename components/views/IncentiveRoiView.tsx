'use client';
import { useStore } from '@/lib/store';
import { DataPanel } from '@/components/shared/DataPanel';
import { MetricLabel } from '@/components/shared/MetricLabel';
import { DeltaChip } from '@/components/shared/DeltaChip';
import { ElasticityMatrix } from '@/components/charts/ElasticityMatrix';
import type { ElasticityPoint } from '@/components/charts/ElasticityMatrix';
import { formatNumber } from '@/lib/utils/format';
import { zScore } from '@/lib/engine/elasticity';
import { MARKET_SYMBOLS } from '@/lib/config';

// ─── Budget Bar ───────────────────────────────────────────────────────────────

function BudgetBar({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="text-xs text-gray-400 w-32 shrink-0 truncate">{label}</span>
      <div className="flex-1 h-1.5 bg-[#1f2937] rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct.toFixed(1)}%`, backgroundColor: color }} />
      </div>
      <span className="text-xs font-mono tabular-nums text-gray-300 w-12 text-right">
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}

// ─── Efficiency Row ───────────────────────────────────────────────────────────

function EfficiencyRow({ label, value, unit, prevValue }: {
  label: string; value: number; unit: string; prevValue?: number;
}) {
  const delta = prevValue && prevValue !== 0 ? (value - prevValue) / prevValue : undefined;
  // Negative delta = cost went down = more efficient = green
  const effDelta = delta !== undefined ? -delta : undefined;
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-[#1f2937] last:border-0">
      <span className="text-xs text-gray-500">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono tabular-nums text-gray-200">
          {formatNumber(value, 0)} {unit}
        </span>
        {effDelta !== undefined && <DeltaChip delta={effDelta} />}
      </div>
    </div>
  );
}

// ─── Recommendation Block ─────────────────────────────────────────────────────

function RecommendationBlock({ recommendations }: { recommendations: any }) {
  const boost = recommendations.categories.filter((c: any) => c.action === 'boost');
  const trim  = recommendations.categories.filter((c: any) => c.action === 'trim');
  const hold  = recommendations.categories.filter((c: any) => c.action === 'hold');

  return (
    <div className="border border-[#374151] rounded-sm p-3 font-mono text-xs bg-[#0d1218]">
      <p className="text-gray-500 mb-2 uppercase tracking-wider">── This Week&apos;s Recommendations ──</p>

      {boost.map((r: any) => (
        <div key={r.category + r.source} className="mb-2">
          <p className="text-green-400">▲ BOOST: {r.category.replace(/_/g, ' ')} ({r.source})</p>
          <p className="text-gray-500 pl-4">Elasticity {r.elasticity.toFixed(2)}×, deviation {r.deviation.toFixed(1)}σ</p>
          <p className="text-gray-500 pl-4">{r.rationale}</p>
          {r.caveat && <p className="text-yellow-500 pl-4">⚠ {r.caveat}</p>}
        </div>
      ))}

      {trim.map((r: any) => (
        <div key={r.category + r.source} className="mb-2">
          <p className="text-red-400">▼ TRIM: {r.category.replace(/_/g, ' ')} ({r.source})</p>
          <p className="text-gray-500 pl-4">Elasticity {r.elasticity.toFixed(2)}×, deviation {r.deviation.toFixed(1)}σ</p>
          <p className="text-gray-500 pl-4">{r.rationale}</p>
          {r.caveat && <p className="text-yellow-500 pl-4">⚠ {r.caveat}</p>}
        </div>
      ))}

      {hold.length > 0 && (
        <p className="text-gray-500">
          ● HOLD: {hold.map((r: any) => r.category.replace(/_/g, ' ')).join(', ')}
        </p>
      )}
    </div>
  );
}

// ─── Main View ────────────────────────────────────────────────────────────────

export function IncentiveRoiView() {
  const { todayDerived, weeklyHistory, history, recommendations } = useStore();

  const latestWeek = weeklyHistory[weeklyHistory.length - 1];
  const prevWeek   = weeklyHistory[weeklyHistory.length - 2];

  if (!latestWeek) return <div className="p-4 text-gray-500 text-sm">No incentive data available.</div>;

  const pw = latestWeek.points_program;
  const mw = latestWeek.moonshot_incentive;
  const ppw = prevWeek?.points_program;
  const pmw = prevWeek?.moonshot_incentive;

  // Build elasticity matrix points
  const catMap: { key: string; label: string; elasticityFn: (d: typeof todayDerived) => number }[] = [
    { key: 'wlp_lp',           label: 'WLP LP',         elasticityFn: d => d.elasticity.lp_incentive_to_tvl          },
    { key: 'trading_volume',   label: 'Trading Vol',    elasticityFn: d => d.elasticity.trading_incentive_to_volume   },
    { key: 'referral',         label: 'Referral',       elasticityFn: d => d.elasticity.referral_incentive_to_users   },
    { key: 'ai_copilot_usage', label: 'AI Copilot',     elasticityFn: () => 0.7 },
    { key: 'holding_lock',     label: 'Holding Lock',   elasticityFn: () => 0.3 },
  ];

  // Compute deviation z-scores vs historical weights
  const weeklyWeights = weeklyHistory.map(w => w.points_program.weights);
  const elPoints: ElasticityPoint[] = catMap.flatMap(cat => {
    const elas = cat.elasticityFn(todayDerived);
    const rec  = recommendations.categories.find(c => c.category === cat.key);
    const dev  = rec?.deviation ?? 0;

    const pts: ElasticityPoint[] = [{
      label: cat.label, source: 'points',
      x: elas, y: dev, color: '#a78bfa',
    }];

    // Moonshot only for 3 categories
    if (['wlp_lp', 'trading_volume', 'referral'].includes(cat.key)) {
      pts.push({
        label: cat.label, source: 'moonshot',
        x: elas * 1.2, y: dev * 0.9, color: '#fb923c',
      });
    }
    return pts;
  });

  return (
    <div className="space-y-4 p-4">

      {/* Warning banner */}
      <div className="border border-[#374151] rounded-sm px-3 py-2 bg-[#11161d] text-xs text-gray-400 font-mono">
        ⚠ Points and USD shown in native units. Do not directly compare magnitudes across sources — compare WoW trends and per-category proportions.
      </div>

      {/* Top row: Budget & Emission (side by side) */}
      <div className="grid grid-cols-2 gap-3">

        {/* Points */}
        <DataPanel title="Points Program — Emission">
          <div className="flex items-baseline gap-2 mb-3">
            <span className="font-mono tabular-nums text-2xl text-purple-400">{formatNumber(pw.total_emission)}</span>
            <span className="text-xs text-gray-500">pts / week</span>
          </div>
          <div className="space-y-0.5">
            <BudgetBar label="Trading Volume" value={pw.weights.trading_volume * pw.total_emission} total={pw.total_emission} color="#a78bfa" />
            <BudgetBar label="WLP LP"         value={pw.weights.wlp_lp         * pw.total_emission} total={pw.total_emission} color="#a78bfa" />
            <BudgetBar label="Referral"       value={pw.weights.referral        * pw.total_emission} total={pw.total_emission} color="#a78bfa" />
            <BudgetBar label="AI Copilot"     value={pw.weights.ai_copilot_usage* pw.total_emission} total={pw.total_emission} color="#a78bfa" />
            <BudgetBar label="Holding Lock"   value={pw.weights.holding_lock    * pw.total_emission} total={pw.total_emission} color="#a78bfa" />
          </div>
        </DataPanel>

        {/* Moonshot */}
        <DataPanel title="Moonshot Incentive — Budget">
          <div className="flex items-baseline gap-2 mb-3">
            <span className="font-mono tabular-nums text-2xl text-orange-400">
              ${formatNumber(mw.weekly_budget_usd)}
            </span>
            <span className="text-xs text-gray-500">USD / week</span>
          </div>
          <div className="space-y-0.5">
            <BudgetBar label="LP APR Boost"    value={mw.allocation.lp_apr_boost}   total={mw.weekly_budget_usd} color="#fb923c" />
            <BudgetBar label="Trading Rebate"  value={mw.allocation.trading_rebate} total={mw.weekly_budget_usd} color="#fb923c" />
            <BudgetBar label="Referral Bonus"  value={mw.allocation.referral_bonus} total={mw.weekly_budget_usd} color="#fb923c" />
          </div>
        </DataPanel>
      </div>

      {/* Middle row: Efficiency metrics */}
      <div className="grid grid-cols-2 gap-3">
        <DataPanel title="Points Efficiency (raw points)">
          <EfficiencyRow label="Points per $1M Volume"    value={todayDerived.points_efficiency.points_per_volume_million}    unit="pts" />
          <EfficiencyRow label="Points per $1M TVL Growth" value={todayDerived.points_efficiency.points_per_tvl_growth_million} unit="pts" />
          <EfficiencyRow label="Points per Active User"   value={todayDerived.points_efficiency.points_per_active_user}       unit="pts" />
          <EfficiencyRow label="Points per D7 Retained"  value={todayDerived.points_efficiency.points_per_retained_d7_user}  unit="pts" />
        </DataPanel>

        <DataPanel title="Moonshot Efficiency (USD)">
          <EfficiencyRow label="$ per $1M Volume"         value={todayDerived.moonshot_efficiency.usd_per_volume_million}       unit="$" />
          <EfficiencyRow label="$ per $1M TVL Growth"     value={todayDerived.moonshot_efficiency.usd_per_tvl_growth_million}   unit="$" />
          <EfficiencyRow label="$ per Active User"        value={todayDerived.moonshot_efficiency.usd_per_active_user}          unit="$" />
          <EfficiencyRow label="$ per D7 Retained"        value={todayDerived.moonshot_efficiency.usd_per_retained_d7_user}     unit="$" />
        </DataPanel>
      </div>

      {/* Bottom: Elasticity × Deviation matrix */}
      <DataPanel title="Incentive Efficiency Matrix — Elasticity × Deviation" noPadding>
        <div className="pt-2">
          <ElasticityMatrix points={elPoints} height={320} />
        </div>
      </DataPanel>

      {/* Recommendation block */}
      <RecommendationBlock recommendations={recommendations} />
    </div>
  );
}
