'use client';
import { useEffect, useState } from 'react';
import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea,
} from 'recharts';

export interface ElasticityPoint {
  label:      string;
  source:     'points' | 'moonshot';
  x:          number;   // elasticity coefficient
  y:          number;   // deviation (z-score)
  color:      string;
}

interface ElasticityMatrixProps {
  points: ElasticityPoint[];
  height?: number;
}

function PointsShape(props: any) {
  const { cx, cy, fill } = props;
  if (cx == null || cy == null) return null;
  return <circle cx={cx} cy={cy} r={7} fill={fill} fillOpacity={0.85} stroke={fill} strokeWidth={0.5} />;
}

function MoonshotShape(props: any) {
  const { cx, cy, fill } = props;
  if (cx == null || cy == null) return null;
  const s = 8;
  return (
    <polygon
      points={`${cx},${cy - s} ${cx - s},${cy + s * 0.6} ${cx + s},${cy + s * 0.6}`}
      fill={fill} fillOpacity={0.85} stroke={fill} strokeWidth={0.5}
    />
  );
}

function CustomTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload as ElasticityPoint;
  return (
    <div className="bg-[#11161d] border border-[#374151] rounded-sm px-3 py-2 text-xs font-mono">
      <p className="text-gray-200 font-medium">{d.label}</p>
      <p className="text-gray-500 capitalize">{d.source}</p>
      <p className="text-gray-400">Elasticity: <span className="text-gray-100">{d.x.toFixed(2)}×</span></p>
      <p className="text-gray-400">Deviation:  <span className="text-gray-100">{d.y.toFixed(2)}σ</span></p>
    </div>
  );
}

const QUADRANT_LABELS = [
  { x: 1.8,  y: 1.8,  label: 'BOOST',                color: '#10b981' },
  { x: -0.3, y: 1.8,  label: 'INVESTIGATE',           color: '#fbbf24' },
  { x: 1.8,  y: -1.8, label: 'TRIM IF BUDGET LOW',    color: '#6b7280' },
  { x: -0.3, y: -1.8, label: 'DEPRIORITIZE',          color: '#374151' },
];

export function ElasticityMatrix({ points, height = 360 }: ElasticityMatrixProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) return <div style={{ height }} className="bg-[#11161d] animate-pulse rounded-sm" />;

  const ptsData      = points.filter(p => p.source === 'points');
  const moonshotData = points.filter(p => p.source === 'moonshot');

  const axisStyle = { fill: '#6b7280', fontSize: 11, fontFamily: 'var(--font-jetbrains-mono)' };

  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 0 }}>
          <CartesianGrid stroke="#1f2937" strokeWidth={0.5} />

          {/* Quadrant highlight — BOOST (top right) */}
          <ReferenceArea x1={0} x2={4} y1={0} y2={3} fill="#10b981" fillOpacity={0.04} />

          <ReferenceLine x={0} stroke="rgba(255,255,255,0.15)" />
          <ReferenceLine y={0} stroke="rgba(255,255,255,0.15)" />

          <XAxis
            dataKey="x" type="number" domain={[-0.5, 4]} name="Elasticity"
            tickFormatter={v => `${v.toFixed(1)}×`}
            tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
            label={{ value: 'Elasticity', position: 'insideBottom', offset: -8, fill: '#6b7280', fontSize: 11 }}
          />
          <YAxis
            dataKey="y" type="number" domain={[-2.5, 2.5]} name="Deviation (σ)"
            tickFormatter={v => `${v.toFixed(1)}σ`}
            tick={axisStyle} axisLine={{ stroke: '#374151' }} tickLine={false}
            width={44}
            label={{ value: 'Deviation (σ)', angle: -90, position: 'insideLeft', offset: 12, fill: '#6b7280', fontSize: 11 }}
          />

          <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#374151' }} />

          <Scatter data={ptsData}      shape={<PointsShape />}   fill="#a78bfa" />
          <Scatter data={moonshotData} shape={<MoonshotShape />} fill="#fb923c" />
        </ScatterChart>
      </ResponsiveContainer>

      <div className="flex items-center gap-4 px-4 text-xs font-mono">
        <span className="flex items-center gap-1.5">
          <svg width={14} height={14}><circle cx={7} cy={7} r={5} fill="#a78bfa" /></svg>
          Points
        </span>
        <span className="flex items-center gap-1.5">
          <svg width={14} height={14}><polygon points="7,1 1,13 13,13" fill="#fb923c" /></svg>
          Moonshot
        </span>
        <span className="ml-auto text-gray-500">Top-right = BOOST THIS WEEK</span>
      </div>
    </div>
  );
}
