'use client';
import { useStore } from '@/lib/store';
import { KpiCard } from '@/components/shared/KpiCard';
import { DataPanel } from '@/components/shared/DataPanel';
import { HealthRadar } from '@/components/charts/HealthRadar';
import { formatUsdCompact, calcWoWDelta } from '@/lib/utils/format';
import { getNetOIZoneColor, getTotalOIZoneColor } from '@/lib/utils/colors';
import { formatRelativeTime } from '@/lib/utils/format';
import { AlertTriangle, Lightbulb, AlertCircle } from 'lucide-react';
import { MARKET_SYMBOLS } from '@/lib/config';

// ─── Health Score Donut ───────────────────────────────────────────────────────

function HealthDonut({ score }: { score: number }) {
  const r = 64;
  const cx = 80; const cy = 80;
  const circ = 2 * Math.PI * r;
  const fill = circ * (score / 100);
  const color = score >= 70 ? '#10b981' : score >= 40 ? '#fbbf24' : '#ef4444';

  return (
    <svg viewBox="0 0 160 160" width={160} height={160}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1f2937" strokeWidth={10} />
      <circle
        cx={cx} cy={cy} r={r}
        fill="none" stroke={color} strokeWidth={10}
        strokeDasharray={`${fill} ${circ - fill}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cy})`}
        style={{ transition: 'stroke-dasharray 0.5s ease' }}
      />
      <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle"
        fill="#e5e7eb" fontSize="30" fontFamily="var(--font-jetbrains-mono)" fontWeight="600">
        {score}
      </text>
      <text x={cx} y={cy + 18} textAnchor="middle" dominantBaseline="middle"
        fill="#6b7280" fontSize="11" fontFamily="var(--font-jetbrains-mono)">
        / 100
      </text>
    </svg>
  );
}

// ─── Alert Feed ───────────────────────────────────────────────────────────────

const severityMeta = {
  critical: { icon: AlertCircle, color: 'text-red-400',    bg: 'bg-red-950/30',    label: 'CRITICAL' },
  warning:  { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-950/20', label: 'WARNING'  },
  insight:  { icon: Lightbulb,  color: 'text-blue-400',   bg: 'bg-blue-950/20',   label: 'INSIGHT'  },
};

function AlertRow({ alert }: { alert: any }) {
  const meta = severityMeta[alert.severity as keyof typeof severityMeta];
  const Icon = meta.icon;
  return (
    <div className={`flex gap-3 px-3 py-2.5 border-b border-[#1f2937] last:border-0 hover:bg-[#161c25] transition-colors`}>
      <Icon size={14} className={`${meta.color} mt-0.5 shrink-0`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <span className={`text-2xs font-mono uppercase tracking-wider ${meta.color} mr-2`}>
              {alert.category.replace('_', ' ')}
            </span>
            <span className="text-xs text-gray-200 font-medium">{alert.title}</span>
          </div>
          <span className="text-2xs font-mono text-gray-600 shrink-0">{formatRelativeTime(alert.timestamp)}</span>
        </div>
        <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{alert.detail}</p>
        {alert.recommended_action && (
          <p className="text-xs text-cyan-500 mt-0.5">→ {alert.recommended_action}</p>
        )}
      </div>
    </div>
  );
}

// ─── Main View ────────────────────────────────────────────────────────────────

export function OverviewView() {
  const { todayDerived, history, alerts, recommendations } = useStore();

  // WoW values (7 days ago)
  const w7 = history[history.length - 8];
  const tvlDelta    = w7 ? calcWoWDelta(history[history.length - 1].input.wlp_tvl, w7.input.wlp_tvl) : 0;
  const oiDelta     = w7 ? calcWoWDelta(todayDerived.total_oi, w7.derived.total_oi) : 0;

  const todayVol  = MARKET_SYMBOLS.reduce((s, sym) => s + (history[history.length - 1]?.input.markets[sym]?.volume_24h ?? 0), 0);
  const week7Vol  = w7 ? MARKET_SYMBOLS.reduce((s, sym) => s + (w7.input.markets[sym]?.volume_24h ?? 0), 0) : 0;
  const volDelta  = week7Vol ? calcWoWDelta(todayVol, week7Vol) : 0;
  const netOiDelta = w7 ? calcWoWDelta(todayDerived.net_oi_ratio, w7.derived.net_oi_ratio) : 0;

  // Sparkline data (last 7 days)
  const tvlSpark   = history.slice(-7).map(s => s.input.wlp_tvl);
  const volSpark   = history.slice(-7).map(s =>
    MARKET_SYMBOLS.reduce((a, sym) => a + (s.input.markets[sym]?.volume_24h ?? 0), 0));
  const oiSpark    = history.slice(-7).map(s => s.derived.total_oi);
  const netOiSpark = history.slice(-7).map(s => s.derived.net_oi_ratio);

  const netOiZoneColor = getNetOIZoneColor(todayDerived.net_oi_zone);

  return (
    <div className="space-y-4 p-4">

      {/* Top row: 4 KPI cards */}
      <div className="grid grid-cols-4 gap-3">
        <KpiCard
          label="WLP TVL"
          value={formatUsdCompact(history[history.length - 1]?.input.wlp_tvl ?? 0)}
          delta={tvlDelta}
          sparklineData={tvlSpark}
          sparklineColor="#22d3ee"
        />
        <KpiCard
          label="24h Volume"
          value={formatUsdCompact(todayVol)}
          delta={volDelta}
          sparklineData={volSpark}
          sparklineColor="#a78bfa"
        />
        <KpiCard
          label="Total OI"
          value={formatUsdCompact(todayDerived.total_oi)}
          delta={oiDelta}
          sparklineData={oiSpark}
          sparklineColor="#fb923c"
        />
        <KpiCard
          label="Net OI / WLP"
          value={`${(todayDerived.net_oi_ratio * 100).toFixed(1)}%`}
          delta={netOiDelta}
          sparklineData={netOiSpark}
          sparklineColor={netOiZoneColor === 'green' ? '#10b981' : netOiZoneColor === 'yellow' ? '#fbbf24' : '#ef4444'}
          zoneBadge={{ label: todayDerived.net_oi_zone.replace('_', ' '), color: netOiZoneColor }}
        />
      </div>

      {/* Middle row: Health donut + Radar */}
      <div className="grid grid-cols-2 gap-3">
        <DataPanel title="Overall Health Score">
          <div className="flex items-center gap-6 p-2">
            <HealthDonut score={todayDerived.overall_health_score} />
            <div className="flex-1">
              <p className="text-xs text-gray-400 leading-relaxed mb-3">
                {recommendations.summary}
              </p>
              <div className="space-y-1">
                {recommendations.boost.length > 0 && (
                  <p className="text-xs text-green-400">▲ Boost: {recommendations.boost.join(', ').replace(/_/g, ' ')}</p>
                )}
                {recommendations.trim.length > 0 && (
                  <p className="text-xs text-red-400">▼ Trim: {recommendations.trim.join(', ').replace(/_/g, ' ')}</p>
                )}
                {recommendations.hold.length > 0 && (
                  <p className="text-xs text-gray-500">● Hold: {recommendations.hold.join(', ').replace(/_/g, ' ')}</p>
                )}
              </div>
            </div>
          </div>
        </DataPanel>

        <DataPanel title="Health Radar">
          <HealthRadar components={todayDerived.health_components} height={240} />
        </DataPanel>
      </div>

      {/* Alerts feed */}
      <DataPanel title={`Alerts (${alerts.length})`}>
        <div className="max-h-72 overflow-y-auto">
          {alerts.length === 0 ? (
            <p className="text-xs text-gray-500 p-3">No active alerts.</p>
          ) : (
            alerts.map(a => <AlertRow key={a.id} alert={a} />)
          )}
        </div>
      </DataPanel>
    </div>
  );
}
