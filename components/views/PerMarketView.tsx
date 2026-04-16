'use client';
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { DataPanel } from '@/components/shared/DataPanel';
import { ZoneBadge } from '@/components/shared/ZoneBadge';
import { MARKET_SYMBOLS, type MarketSymbol } from '@/lib/config';
import { getQuadrantColor, getQuadrantColorHex } from '@/lib/utils/colors';
import { formatUsdCompact, formatFundingRate, formatPct } from '@/lib/utils/format';
import {
  ComposedChart, Area, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, BarChart,
} from 'recharts';

const chartAxisStyle = { fill: '#6b7280', fontSize: 10, fontFamily: 'var(--font-jetbrains-mono)' };
const CHART_MARGIN = { top: 8, right: 8, bottom: 4, left: 0 };

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#11161d] border border-[#374151] rounded-sm px-2 py-1.5 text-xs font-mono">
      <p className="text-gray-500 mb-0.5">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color || p.fill }}>
          {p.name}: <span className="text-gray-100">{typeof p.value === 'number' ? formatUsdCompact(p.value) : p.value}</span>
        </p>
      ))}
    </div>
  );
}

function FundingTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#11161d] border border-[#374151] rounded-sm px-2 py-1.5 text-xs font-mono">
      <p className="text-gray-500 mb-0.5">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.stroke }}>
          {p.name}: <span className="text-gray-100">{formatFundingRate(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function PerMarketView() {
  const { todayDerived, history, selectedMarket, setSelectedMarket, weeklyHistory } = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const sym      = selectedMarket as MarketSymbol;
  const mDerived = todayDerived.per_market[sym];
  const mColor   = getQuadrantColorHex(mDerived.quadrant);

  // Build 30-day series for selected market
  const series = history.map(s => ({
    date:         s.input.date.slice(5),
    oi_long:      s.input.markets[sym]?.oi_long ?? 0,
    oi_short:     s.input.markets[sym]?.oi_short ?? 0,
    total_oi:     (s.input.markets[sym]?.oi_long ?? 0) + (s.input.markets[sym]?.oi_short ?? 0),
    volume:       s.input.markets[sym]?.volume_24h ?? 0,
    funding_rate: s.input.markets[sym]?.funding_rate ?? 0,
  }));

  // Incentive attractiveness across all markets
  const latestWeek = weeklyHistory[weeklyHistory.length - 1];
  const totalTrading = latestWeek
    ? latestWeek.moonshot_incentive.allocation.trading_rebate
      + latestWeek.points_program.total_emission * latestWeek.points_program.weights.trading_volume
    : 1;

  const attractiveness = MARKET_SYMBOLS.map(sym => {
    const m    = todayDerived.per_market[sym];
    const share = todayDerived.total_oi > 0 ? m.total_oi / todayDerived.total_oi : 0;
    const alloc = totalTrading * share || 1;
    const today = history[history.length - 1]?.input.markets[sym];
    const eff   = today ? today.volume_24h / alloc : 0;
    return { symbol: sym, efficiency: eff, isSelected: sym === selectedMarket };
  }).sort((a, b) => b.efficiency - a.efficiency);

  const skew = mDerived
    ? ((mDerived.net_oi / (mDerived.total_oi || 1)) * 100).toFixed(1)
    : '0.0';

  return (
    <div className="space-y-4 p-4">

      {/* Market selector tabs */}
      <div className="flex items-center gap-0.5 border-b border-[#1f2937] overflow-x-auto">
        {MARKET_SYMBOLS.map(sym => {
          const m = todayDerived.per_market[sym];
          const qColor = getQuadrantColorHex(m.quadrant);
          return (
            <button
              key={sym}
              onClick={() => setSelectedMarket(sym)}
              className={`
                flex flex-col items-center px-4 py-2 text-xs font-mono border-b-2 -mb-px shrink-0 transition-colors
                ${selectedMarket === sym
                  ? 'border-cyan-400 text-gray-200'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
                }
              `}
            >
              <span className="font-medium">{sym}</span>
              <div className="flex items-center gap-1 mt-0.5">
                <span style={{ color: qColor }} className="text-2xs">●</span>
                <span className="text-gray-600 text-2xs">{formatUsdCompact(m.total_oi)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Market header */}
      <div className="flex items-center gap-3">
        <span className="font-mono text-xl text-gray-100 font-medium">{selectedMarket}</span>
        <ZoneBadge label={mDerived.quadrant.replace(/_/g, ' ').toUpperCase()} color={getQuadrantColor(mDerived.quadrant)} />
        <span className="text-xs text-gray-500 ml-auto">
          Net OI: <span className="font-mono text-gray-300">{formatUsdCompact(mDerived.net_oi)}</span>
          &nbsp;·&nbsp;
          Total OI: <span className="font-mono text-gray-300">{formatUsdCompact(mDerived.total_oi)}</span>
        </span>
      </div>

      {/* 2×2 chart grid */}
      {mounted && (
        <div className="grid grid-cols-2 gap-3">

          {/* Top-left: OI + Volume */}
          <DataPanel title={`${selectedMarket} — OI & Volume (30d)`} noPadding>
            <div className="p-2">
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={series} margin={CHART_MARGIN}>
                  <CartesianGrid stroke="#1f2937" strokeWidth={0.5} />
                  <XAxis dataKey="date" tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} interval={6} />
                  <YAxis yAxisId="oi"  tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} tickFormatter={v => formatUsdCompact(v)} width={46} />
                  <YAxis yAxisId="vol" orientation="right" tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} tickFormatter={v => formatUsdCompact(v)} width={46} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area yAxisId="oi" dataKey="total_oi" name="Total OI" fill="#22d3ee" stroke="#22d3ee" fillOpacity={0.1} strokeWidth={1.5} />
                  <Bar  yAxisId="vol" dataKey="volume" name="Volume" fill="#fbbf24" fillOpacity={0.7} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </DataPanel>

          {/* Top-right: Long/Short breakdown */}
          <DataPanel title={`${selectedMarket} — Long / Short (30d)`} noPadding>
            <div className="p-2">
              <div className="flex items-center gap-2 px-2 mb-1">
                <span className="text-xs text-gray-500">Skew:</span>
                <span className="font-mono text-sm" style={{ color: mColor }}>{skew}%</span>
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <ComposedChart data={series} margin={CHART_MARGIN}>
                  <CartesianGrid stroke="#1f2937" strokeWidth={0.5} />
                  <XAxis dataKey="date" tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} interval={6} />
                  <YAxis tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} tickFormatter={v => formatUsdCompact(v)} width={46} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area dataKey="oi_long"  name="Long"  fill="#10b981" stroke="#10b981" fillOpacity={0.3} strokeWidth={1.5} stackId="a" />
                  <Area dataKey="oi_short" name="Short" fill="#ef4444" stroke="#ef4444" fillOpacity={0.3} strokeWidth={1.5} stackId="a" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </DataPanel>

          {/* Bottom-left: Funding Rate */}
          <DataPanel title={`${selectedMarket} — Funding Rate 8h (30d)`} noPadding>
            <div className="p-2">
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={series} margin={CHART_MARGIN}>
                  <CartesianGrid stroke="#1f2937" strokeWidth={0.5} />
                  <XAxis dataKey="date" tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} interval={6} />
                  <YAxis
                    tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
                    tickFormatter={v => `${(v * 100).toFixed(3)}%`} width={54}
                  />
                  <ReferenceLine y={0} stroke="#374151" />
                  <ReferenceLine y={0.00025} stroke="#fbbf24" strokeDasharray="3 3" strokeOpacity={0.5} />
                  <Tooltip content={<FundingTooltip />} />
                  <Line dataKey="funding_rate" name="8h Funding" stroke="#a78bfa" strokeWidth={1.5} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </DataPanel>

          {/* Bottom-right: Incentive attractiveness */}
          <DataPanel title="Incentive Attractiveness — Volume per Unit Trading Incentive" noPadding>
            <div className="p-2">
              <p className="text-xs text-gray-500 px-1 mb-1">Relative efficiency of Points+Moonshot incentive spend across markets this week</p>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={attractiveness} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 40 }}>
                  <CartesianGrid stroke="#1f2937" strokeWidth={0.5} horizontal={false} />
                  <XAxis type="number" tick={chartAxisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} tickFormatter={v => `${v.toFixed(0)}×`} />
                  <YAxis type="category" dataKey="symbol" tick={chartAxisStyle} axisLine={false} tickLine={false} width={36} />
                  <Tooltip
                    content={({ active, payload }: any) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="bg-[#11161d] border border-[#374151] rounded-sm px-2 py-1 text-xs font-mono">
                          <p className="text-gray-300">{payload[0].payload.symbol}</p>
                          <p className="text-gray-400">Efficiency: <span className="text-gray-100">{payload[0].value.toFixed(2)}×</span></p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="efficiency" name="Efficiency">
                    {attractiveness.map((entry) => (
                      <rect key={entry.symbol} fill={entry.isSelected ? mColor : '#374151'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </DataPanel>
        </div>
      )}
    </div>
  );
}
