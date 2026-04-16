'use client';
import type { ZoneColor } from '@/lib/types';

const colorClass: Record<ZoneColor, string> = {
  blue:   'text-blue-400',
  green:  'text-green-400',
  yellow: 'text-yellow-400',
  orange: 'text-orange-400',
  red:    'text-red-400',
};

interface ZoneBadgeProps {
  label: string;
  color: ZoneColor;
  className?: string;
}

export function ZoneBadge({ label, color, className = '' }: ZoneBadgeProps) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${colorClass[color]} ${className}`}>
      ●&nbsp;{label}
    </span>
  );
}
