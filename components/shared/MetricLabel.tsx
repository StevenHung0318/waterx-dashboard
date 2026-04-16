'use client';
import type { ReactNode } from 'react';

export function MetricLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">
      {children}
    </p>
  );
}
