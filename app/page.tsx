'use client';
import { useStore } from '@/lib/store';
import { TopBar } from '@/components/layout/TopBar';
import { InputDrawer } from '@/components/layout/InputDrawer';
import { OverviewView } from '@/components/views/OverviewView';
import { WlpHealthView } from '@/components/views/WlpHealthView';
import { IncentiveRoiView } from '@/components/views/IncentiveRoiView';
import { PerMarketView } from '@/components/views/PerMarketView';
import { SimulatorView } from '@/components/views/SimulatorView';

export default function Home() {
  const { activeTab } = useStore();

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0e14] text-gray-200">
      <TopBar />
      <InputDrawer />

      <main className="flex-1 overflow-auto">
        {activeTab === 'overview'      && <OverviewView />}
        {activeTab === 'wlp-health'    && <WlpHealthView />}
        {activeTab === 'incentive-roi' && <IncentiveRoiView />}
        {activeTab === 'per-market'    && <PerMarketView />}
        {activeTab === 'simulator'     && <SimulatorView />}
      </main>
    </div>
  );
}
