'use client';
import { useEffect, useState } from 'react';
import {
  ComposedChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Legend,
} from 'recharts';
import type { DaySnapshot } from '@/lib/types';
import { CONFIG } from '@/lib/config';
import { formatPct } from '@/lib/utils/format';

interface DualAxisTimeSeriesProps {
  history: DaySnapshot[];
  height?: number;
}

type Range = '7d' | '30d' | 'all';

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: any[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#11161d] border border-[#374151] rounded-sm px-3 py-2 text-xs font-mono space-y-0.5">
      <p className="text-gray-500 mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: <span className="text-gray-100">{formatPct(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function DualAxisTimeSeries({ history, height = 320 }: DualAxisTimeSeriesProps) {
  const [mounted, setMounted]   = useState(false);
  const [range, setRange]       = useState<Range>('30d');
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) return <div style={{ height }} className="bg-[#11161d] animate-pulse rounded-sm" />;

  const filtered = range === '7d'
    ? history.slice(-7)
    : range === '30d'
    ? history.slice(-30)
    : history;

  const data = filtered.map(s => ({
    date:         s.input.date.slice(5),   // MM-DD
    netOiRatio:   s.derived.net_oi_ratio,
    totalOiRatio: s.derived.total_oi_ratio,
    reserveUtil:  s.derived.reserve_util,
  }));

  const axisStyle = { fill: '#6b7280', fontSize: 11, fontFamily: 'var(--font-jetbrains-mono)' };

  return (
    <div>
      {/* Range selector */}
      <div className="flex items-center gap-1 justify-end px-3 pb-2">
        {(['7d', '30d', 'all'] as Range[]).map(r => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={`px-2 py-0.5 text-xs font-mono rounded-sm border transition-colors ${
              range === r
                ? 'border-cyan-500 text-cyan-400 bg-cyan-950'
                : 'border-[#374151] text-gray-500 hover:text-gray-300'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: 4, right: 50, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="#1f2937" strokeWidth={0.5} />

          {/* Zone bands for Net OI / WLP */}
          {/* healthy zone */}
          <ReferenceLine yAxisId="left" y={0.05} stroke="#10b981" strokeOpacity={0.15} strokeDasharray="2 4" />
          <ReferenceLine yAxisId="left" y={0.15} stroke="#fbbf24" strokeOpacity={0.20} strokeDasharray="2 4" />
          <ReferenceLine yAxisId="left" y={0.25} stroke="#fb923c" strokeOpacity={0.20} strokeDasharray="2 4" />

          {/* Reserve Factor cap */}
          <ReferenceLine
            yAxisId="left" y={CONFIG.RESERVE_FACTOR_MAX}
            stroke="#ef4444" strokeOpacity={0.7} strokeWidth={1}
            strokeDasharray="3 3"
            label={{ value: 'RF cap', position: 'insideTopRight', fill: '#ef4444', fontSize: 10 }}
          />

          <XAxis dataKey="date" tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false} />

          <YAxis
            yAxisId="left"
            domain={[0, 1.05]}
            tickFormatter={v => `${(v * 100).toFixed(0)}%`}
            tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
            width={40}
          />
          <YAxis
            yAxisId="right" orientation="right"
            domain={[0, 2.1]}
            tickFormatter={v => `${(v * 100).toFixed(0)}%`}
            tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
            width={46}
          />

          <Tooltip content={<CustomTooltip />} />

          <Line yAxisId="left"  dataKey="netOiRatio"   name="Net OI/WLP"   stroke="#22d3ee" strokeWidth={1.5} dot={false} />
          <Line yAxisId="left"  dataKey="reserveUtil"  name="Reserve Util" stroke="#10b981" strokeWidth={1.5} dot={false} strokeDasharray="5 3" />
          <Line yAxisId="right" dataKey="totalOiRatio" name="Total OI/WLP" stroke="#fb923c" strokeWidth={1.5} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>

      <div className="flex items-center gap-4 px-4 py-1 text-xs font-mono">
        <span><span className="text-cyan-400">—</span> Net OI/WLP (left)</span>
        <span><span className="text-orange-400">—</span> Total OI/WLP (right)</span>
        <span><span className="text-green-400">- -</span> Reserve Util (left)</span>
        <span><span className="text-red-400">- -</span> RF cap 85%</span>
      </div>
    </div>
  );
}
