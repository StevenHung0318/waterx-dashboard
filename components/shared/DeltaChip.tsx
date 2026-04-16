'use client';

interface DeltaChipProps {
  delta: number;      // ratio, e.g. 0.182 = +18.2%
  decimals?: number;
  className?: string;
}

export function DeltaChip({ delta, decimals = 1, className = '' }: DeltaChipProps) {
  const pos = delta >= 0;
  const color = pos ? 'text-green-400' : 'text-red-400';
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-mono tabular-nums font-medium ${color} ${className}`}>
      {pos ? '▲' : '▼'}
      {Math.abs(delta * 100).toFixed(decimals)}%
    </span>
  );
}
