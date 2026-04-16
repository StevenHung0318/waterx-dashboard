'use client';
import { CONFIG } from '@/lib/config';

interface ReserveUtilPillProps {
  reserve_util: number;   // 0-1
}

export function ReserveUtilPill({ reserve_util }: ReserveUtilPillProps) {
  const cap = CONFIG.RESERVE_FACTOR_MAX;         // 0.85
  const pctOfCap = Math.min(reserve_util / cap, 1);

  let dotClass: string, barColor: string;
  if (pctOfCap >= 0.94) {
    dotClass = 'text-red-400';    barColor = 'bg-red-400';
  } else if (pctOfCap >= 0.70) {
    dotClass = 'text-yellow-400'; barColor = 'bg-yellow-400';
  } else {
    dotClass = 'text-green-400';  barColor = 'bg-green-400';
  }

  return (
    <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
      <span className={dotClass}>●</span>
      <span className="text-gray-500">Reserve</span>
      <span className="text-gray-200 font-medium">
        {(reserve_util * 100).toFixed(0)}%
      </span>
      <span className="text-gray-600">/</span>
      <span className="text-gray-500">{(cap * 100).toFixed(0)}%</span>
      <div className="w-20 h-1.5 bg-[#1f2937] rounded-full overflow-hidden mx-0.5">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${(pctOfCap * 100).toFixed(1)}%` }}
        />
      </div>
      <span className="text-gray-500">{(pctOfCap * 100).toFixed(0)}% of cap</span>
    </div>
  );
}
