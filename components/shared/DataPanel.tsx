'use client';
import type { ReactNode } from 'react';

interface DataPanelProps {
  title?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
  noPadding?: boolean;
}

export function DataPanel({ title, children, className = '', action, noPadding }: DataPanelProps) {
  return (
    <div className={`border border-[#1f2937] bg-[#11161d] rounded-sm ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-[#1f2937] px-3 py-2">
          <p className="text-xs uppercase tracking-wider text-gray-500">{title}</p>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-3'}>{children}</div>
    </div>
  );
}
