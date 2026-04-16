'use client';
import { MetricLabel } from './MetricLabel';
import { DeltaChip } from './DeltaChip';
import { ZoneBadge } from './ZoneBadge';
import { Sparkline } from './Sparkline';
import type { ZoneColor } from '@/lib/types';

interface KpiCardProps {
  label: string;
  value: string;
  delta?: number;
  sparklineData?: number[];
  sparklineColor?: string;
  zoneBadge?: { label: string; color: ZoneColor };
  className?: string;
}

export function KpiCard({
  label, value, delta, sparklineData, sparklineColor = '#22d3ee', zoneBadge, className = '',
}: KpiCardProps) {
  return (
    <div className={`border border-[#1f2937] bg-[#11161d] rounded-sm p-3 flex flex-col ${className}`}>
      <MetricLabel>{label}</MetricLabel>
      <div className="mt-2 font-mono tabular-nums text-2xl leading-none text-gray-100">
        {value}
      </div>
      <div className="mt-2 flex items-center gap-2 min-h-[18px]">
        {delta !== undefined && <DeltaChip delta={delta} />}
        {zoneBadge && <ZoneBadge label={zoneBadge.label} color={zoneBadge.color} />}
      </div>
      {sparklineData && sparklineData.length > 1 && (
        <div className="mt-2">
          <Sparkline data={sparklineData} color={sparklineColor} />
        </div>
      )}
    </div>
  );
}
