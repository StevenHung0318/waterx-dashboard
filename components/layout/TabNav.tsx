'use client';
import { useStore, type ActiveTab } from '@/lib/store';

const TABS: { id: ActiveTab; label: string }[] = [
  { id: 'overview',       label: 'Overview'       },
  { id: 'wlp-health',     label: 'WLP Health'     },
  { id: 'incentive-roi',  label: 'Incentive ROI'  },
  { id: 'per-market',     label: 'Per-Market'     },
  { id: 'simulator',      label: 'Simulator'      },
];

export function TabNav() {
  const { activeTab, setActiveTab } = useStore();

  return (
    <nav className="flex items-center gap-0.5">
      {TABS.map(tab => (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={`
            px-4 py-2 text-sm font-medium tracking-tight transition-colors
            border-b-2 -mb-px
            ${activeTab === tab.id
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-600'
            }
          `}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
