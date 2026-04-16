'use client';
import { useEffect, useState } from 'react';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Radar, ResponsiveContainer, Tooltip,
} from 'recharts';

interface HealthRadarProps {
  components: {
    wlp_depth:            number;
    oi_balance:           number;
    incentive_efficiency: number;
    user_growth:          number;
    volume_quality:       number;
  };
  height?: number;
}

const AXES = [
  { key: 'wlp_depth',            label: 'WLP Depth'    },
  { key: 'oi_balance',           label: 'OI Balance'   },
  { key: 'volume_quality',       label: 'Vol Quality'  },
  { key: 'user_growth',          label: 'User Growth'  },
  { key: 'incentive_efficiency', label: 'Incentive Eff'},
];

function CustomTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#11161d] border border-[#374151] rounded-sm px-3 py-2 text-xs font-mono">
      {payload.map((p: any) => (
        <p key={p.name} className="text-gray-300">
          {p.name}: <span className="text-cyan-400">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

export function HealthRadar({ components, height = 280 }: HealthRadarProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  if (!mounted) return <div style={{ height }} className="bg-[#11161d] animate-pulse rounded-sm" />;

  const data = AXES.map(a => ({
    subject: a.label,
    value: components[a.key as keyof typeof components],
    fullMark: 100,
  }));

  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <RadarChart data={data} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
          <PolarGrid stroke="#1f2937" />
          <PolarAngleAxis
            dataKey="subject"
            tick={{ fill: '#6b7280', fontSize: 11, fontFamily: 'var(--font-jetbrains-mono)' }}
          />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name="Score"
            dataKey="value"
            stroke="#22d3ee"
            fill="#22d3ee"
            fillOpacity={0.12}
            strokeWidth={1.5}
          />
          <Tooltip content={<CustomTooltip />} />
        </RadarChart>
      </ResponsiveContainer>

      {/* Legend */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 px-4 pb-2">
        {AXES.map(a => (
          <div key={a.key} className="flex items-center justify-between">
            <span className="text-xs text-gray-500">{a.label}</span>
            <span className="text-xs font-mono tabular-nums text-cyan-400">
              {components[a.key as keyof typeof components]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
