'use client';
import { useEffect, useState } from 'react';
import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, Cell,
} from 'recharts';
import type { Quadrant } from '@/lib/types';
import { getQuadrantColorHex } from '@/lib/utils/colors';
import { formatPct, formatUsdCompact } from '@/lib/utils/format';

export interface MatrixMarketPoint {
  symbol: string;
  x: number;         // net_oi_ratio
  y: number;         // total_oi_ratio
  oiShare: number;   // 0-1 fraction of pool OI
  quadrant: Quadrant;
  netOiUsd: number;
  totalOiUsd: number;
}

interface DecisionMatrixProps {
  poolX: number;
  poolY: number;
  markets: MatrixMarketPoint[];
  simPoolX?: number;
  simPoolY?: number;
  height?: number;
}

const QUADRANT_LABELS = [
  { x: 0.01, y: 1.80, label: 'IDEAL',               color: '#10b981' },
  { x: 0.16, y: 1.80, label: 'DANGER',               color: '#ef4444' },
  { x: 0.01, y: 0.05, label: 'DORMANT',              color: '#60a5fa' },
  { x: 0.16, y: 0.05, label: 'UNILATERAL PRESSURE',  color: '#fb923c' },
];

function CustomTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="bg-[#11161d] border border-[#374151] rounded-sm px-3 py-2 text-xs font-mono">
      {d.symbol ? (
        <>
          <p className="text-gray-300 font-medium mb-1">{d.symbol}</p>
          <p className="text-gray-400">Net OI:   <span className="text-gray-100">{formatUsdCompact(d.netOiUsd)}</span></p>
          <p className="text-gray-400">Total OI: <span className="text-gray-100">{formatUsdCompact(d.totalOiUsd)}</span></p>
          <p className="text-gray-400">Net OI/WLP:   <span className="text-gray-100">{formatPct(d.x)}</span></p>
          <p className="text-gray-400">Total OI/WLP: <span className="text-gray-100">{formatPct(d.y)}</span></p>
        </>
      ) : (
        <>
          <p className="text-cyan-400 font-medium mb-1">Pool Aggregate</p>
          <p className="text-gray-400">Net OI/WLP:   <span className="text-gray-100">{formatPct(d.x)}</span></p>
          <p className="text-gray-400">Total OI/WLP: <span className="text-gray-100">{formatPct(d.y)}</span></p>
        </>
      )}
    </div>
  );
}

const MarketDot = (props: any) => {
  const { cx, cy, payload } = props;
  if (cx == null || cy == null) return null;
  const r = Math.max(4, Math.min(12, payload.oiShare * 100));
  const color = getQuadrantColorHex(payload.quadrant);
  return <circle cx={cx} cy={cy} r={r} fill={color} fillOpacity={0.85} stroke={color} strokeWidth={0.5} />;
};

const PoolDot = (props: any) => {
  const { cx, cy } = props;
  if (cx == null || cy == null) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={14} fill="none" stroke="#22d3ee" strokeWidth={1.5} strokeOpacity={0.4} />
      <circle cx={cx} cy={cy} r={8}  fill="#22d3ee" fillOpacity={0.9} />
    </g>
  );
};

const SimDot = (props: any) => {
  const { cx, cy } = props;
  if (cx == null || cy == null) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={14} fill="none" stroke="#a78bfa" strokeWidth={1.5} strokeDasharray="3 2" />
      <circle cx={cx} cy={cy} r={8}  fill="#a78bfa" fillOpacity={0.7} />
    </g>
  );
};

export function DecisionMatrix({
  poolX, poolY, markets,
  simPoolX, simPoolY,
  height = 420,
}: DecisionMatrixProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) return <div style={{ height }} className="bg-[#11161d] animate-pulse rounded-sm" />;

  const poolData    = [{ x: poolX, y: poolY }];
  const simData     = (simPoolX != null && simPoolY != null) ? [{ x: simPoolX, y: simPoolY }] : [];
  const xDivider    = 0.15;
  const yDivider    = 0.70;
  const axisStyle   = { fill: '#6b7280', fontSize: 11, fontFamily: 'var(--font-jetbrains-mono)' };

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 0 }}>
        <CartesianGrid stroke="#1f2937" strokeWidth={0.5} />

        {/* Quadrant backgrounds */}
        <ReferenceArea x1={0}          x2={xDivider} y1={yDivider} y2={2.0} fill="#10b981" fillOpacity={0.06} />
        <ReferenceArea x1={xDivider}   x2={0.50}     y1={yDivider} y2={2.0} fill="#ef4444" fillOpacity={0.06} />
        <ReferenceArea x1={0}          x2={xDivider} y1={0}        y2={yDivider} fill="#60a5fa" fillOpacity={0.06} />
        <ReferenceArea x1={xDivider}   x2={0.50}     y1={0}        y2={yDivider} fill="#fb923c" fillOpacity={0.06} />

        {/* Divider lines */}
        <ReferenceLine x={xDivider} stroke="rgba(255,255,255,0.2)" strokeDasharray="5 4" />
        <ReferenceLine y={yDivider} stroke="rgba(255,255,255,0.2)" strokeDasharray="5 4" />

        <XAxis
          dataKey="x" type="number" domain={[0, 0.50]} name="Net OI/WLP"
          tickFormatter={v => `${(v * 100).toFixed(0)}%`}
          tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
          label={{ value: 'Net OI / WLP', position: 'insideBottom', offset: -8, fill: '#6b7280', fontSize: 11 }}
        />
        <YAxis
          dataKey="y" type="number" domain={[0, 2.0]} name="Total OI/WLP"
          tickFormatter={v => `${(v * 100).toFixed(0)}%`}
          tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
          width={44}
          label={{ value: 'Total OI / WLP', angle: -90, position: 'insideLeft', offset: 12, fill: '#6b7280', fontSize: 11 }}
        />

        <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#374151' }} />

        {/* Simulated pool position (if exists) */}
        {simData.length > 0 && (
          <Scatter data={simData} shape={<SimDot />} />
        )}

        {/* Per-market dots */}
        <Scatter data={markets} shape={<MarketDot />} />

        {/* Pool aggregate */}
        <Scatter data={poolData} shape={<PoolDot />} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
