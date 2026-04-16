'use client';
import { format } from 'date-fns';
import { Settings2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { ReserveUtilPill } from '@/components/shared/ReserveUtilPill';
import { TabNav } from './TabNav';

export function TopBar() {
  const { todayDerived, inputDrawerOpen, setInputDrawerOpen } = useStore();
  const today = format(new Date(), 'yyyy-MM-dd');

  return (
    <header className="sticky top-0 z-40 flex items-center border-b border-[#1f2937] bg-[#0a0e14] px-4" style={{ minHeight: 48 }}>
      {/* Left — wordmark */}
      <div className="flex items-center gap-2 w-44 shrink-0">
        <span className="font-mono text-sm font-bold tracking-widest text-cyan-400 uppercase">
          WaterX
        </span>
        <span className="text-gray-600 text-xs tracking-wide">ICC</span>
      </div>

      {/* Center — tab nav */}
      <div className="flex-1 flex justify-center border-b border-transparent">
        <TabNav />
      </div>

      {/* Right — reserve pill + date + input trigger */}
      <div className="flex items-center gap-4 w-auto shrink-0">
        <ReserveUtilPill reserve_util={todayDerived.reserve_util} />
        <span className="text-xs font-mono text-gray-600">{today}</span>
        <button
          onClick={() => setInputDrawerOpen(!inputDrawerOpen)}
          className={`
            flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm border transition-colors
            ${inputDrawerOpen
              ? 'border-cyan-500 text-cyan-400 bg-cyan-950'
              : 'border-[#374151] text-gray-400 hover:text-gray-200 hover:border-gray-500'
            }
          `}
        >
          <Settings2 size={12} />
          Input
        </button>
      </div>
    </header>
  );
}
