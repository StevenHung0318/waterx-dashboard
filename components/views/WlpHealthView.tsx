'use client';
import { useStore } from '@/lib/store';
import { DataPanel } from '@/components/shared/DataPanel';
import { ZoneBadge } from '@/components/shared/ZoneBadge';
import { MetricLabel } from '@/components/shared/MetricLabel';
import { DecisionMatrix } from '@/components/charts/DecisionMatrix';
import { DualAxisTimeSeries } from '@/components/charts/DualAxisTimeSeries';
import { MARKET_SYMBOLS } from '@/lib/config';
import { getNetOIZoneColor, getTotalOIZoneColor, getReserveZoneColor, getQuadrantColorHex } from '@/lib/utils/colors';
import { formatPct, formatUsdCompact } from '@/lib/utils/format';
import type { MatrixMarketPoint } from '@/components/charts/DecisionMatrix';

function MetricCard({
  label, value, zone, zoneColor, description,
}: {
  label: string; value: string; zone: string; zoneColor: any; description: string;
}) {
  return (
    <div className="border border-[#1f2937] bg-[#11161d] rounded-sm p-3">
      <MetricLabel>{label}</MetricLabel>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-mono tabular-nums text-3xl text-gray-100">{value}</span>
        <ZoneBadge label={zone.replace('_', ' ')} color={zoneColor} />
      </div>
      <p className="mt-2 text-xs text-gray-500 leading-relaxed">{description}</p>
    </div>
  );
}

export function WlpHealthView() {
  const { todayDerived, history } = useStore();

  // Build matrix data for per-market dots
  const markets: MatrixMarketPoint[] = MARKET_SYMBOLS.map(sym => {
    const m = todayDerived.per_market[sym];
    return {
      symbol:     sym,
      x:          m.net_oi_ratio,
      y:          m.total_oi_ratio,
      oiShare:    todayDerived.total_oi > 0 ? m.total_oi / todayDerived.total_oi : 0,
      quadrant:   m.quadrant,
      netOiUsd:   m.net_oi,
      totalOiUsd: m.total_oi,
    };
  });

  return (
    <div className="space-y-4 p-4">

      {/* Top: 3 metric cards */}
      <div className="grid grid-cols-3 gap-3">
        <MetricCard
          label="Net OI / WLP"
          value={formatPct(todayDerived.net_oi_ratio)}
          zone={todayDerived.net_oi_zone}
          zoneColor={getNetOIZoneColor(todayDerived.net_oi_zone)}
          description="LP directional risk — drives whether to boost LP incentives"
        />
        <MetricCard
          label="Total OI / WLP"
          value={formatPct(todayDerived.total_oi_ratio)}
          zone={todayDerived.total_oi_zone}
          zoneColor={getTotalOIZoneColor(todayDerived.total_oi_zone)}
          description="Pool activity — drives whether to boost trading incentives"
        />
        <MetricCard
          label="Reserve Utilization"
          value={formatPct(todayDerived.reserve_util)}
          zone={todayDerived.reserve_zone}
          zoneColor={getReserveZoneColor(todayDerived.reserve_zone)}
          description="Hard constraint — distance to Reserve Factor cap (85%)"
        />
      </div>

      {/* Middle: 2×2 Decision Matrix */}
      <DataPanel title="2×2 WLP Decision Matrix" noPadding>
        <div className="p-3">
          <DecisionMatrix
            poolX={todayDerived.net_oi_ratio}
            poolY={todayDerived.total_oi_ratio}
            markets={markets}
            height={420}
          />
        </div>

        {/* Market legend */}
        <div className="flex flex-wrap gap-3 px-4 pb-3">
          {MARKET_SYMBOLS.map(sym => {
            const m = todayDerived.per_market[sym];
            return (
              <div key={sym} className="flex items-center gap-1.5 text-xs font-mono">
                <span style={{ color: getQuadrantColorHex(m.quadrant) }}>●</span>
                <span className="text-gray-400">{sym}</span>
                <span className="text-gray-600">{formatUsdCompact(m.total_oi)}</span>
              </div>
            );
          })}
          <div className="flex items-center gap-1.5 text-xs font-mono ml-auto">
            <span className="text-cyan-400">⊙</span>
            <span className="text-gray-400">Pool Aggregate</span>
          </div>
        </div>
      </DataPanel>

      {/* Bottom: Time series */}
      <DataPanel title="30-Day OI / WLP Trend" noPadding>
        <div className="pt-2">
          <DualAxisTimeSeries history={history} height={320} />
        </div>
      </DataPanel>
    </div>
  );
}
