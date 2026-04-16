'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { format } from 'date-fns';
import type {
  DailyInput,
  WeeklyIncentiveConfig,
  DerivedMetrics,
  DaySnapshot,
  Alert,
  ScenarioPreset,
  SimulatorInputs,
  RecommendationResult,
} from './types';
import {
  generateHistory,
  WEEKLY_INCENTIVE_HISTORY,
  getDay1LaunchInput,
  getWeek4MatureInput,
  getStressTestInput,
} from './mock/generator';
import { deriveMetrics } from './engine/metrics';
import { generateAlerts, getMockAlerts } from './engine/alerts';
import { generateRecommendations } from './engine/recommendations';

// ─── Helper ───────────────────────────────────────────────────────────────────

function today(): Date {
  return new Date();
}

function buildStore() {
  const todayDate  = today();
  const history    = generateHistory(todayDate);
  const weeklyHist = [...WEEKLY_INCENTIVE_HISTORY];

  // Build full snapshot history
  const snapshots: DaySnapshot[] = [];
  for (let i = 0; i < history.length; i++) {
    const input   = history[i];
    const prevSnaps = snapshots.slice(0, i);
    const derived = deriveMetrics(input, prevSnaps, weeklyHist);
    snapshots.push({ input, derived });
  }

  const todayInput   = history[history.length - 1];
  const todayDerived = snapshots[snapshots.length - 1].derived;
  const alerts       = getMockAlerts();  // seed with spec mock alerts
  const recs         = generateRecommendations(todayDerived, weeklyHist);

  return { snapshots, todayInput, todayDerived, alerts, recs, weeklyHist };
}

// ─── Store shape ──────────────────────────────────────────────────────────────

export type ActiveTab = 'overview' | 'wlp-health' | 'incentive-roi' | 'per-market' | 'simulator';

interface WaterXStore {
  // ── Data ──
  /** Full 30-day history with derived metrics */
  history: DaySnapshot[];

  /** Current "today" input (editable) */
  todayInput: DailyInput;

  /** Derived metrics for today's input */
  todayDerived: DerivedMetrics;

  /** Alerts for today */
  alerts: Alert[];

  /** Recommendations for today */
  recommendations: RecommendationResult;

  /** Weekly incentive history */
  weeklyHistory: WeeklyIncentiveConfig[];

  // ── UI ──
  activeTab: ActiveTab;
  inputDrawerOpen: boolean;

  /** Selected market in Per-Market view */
  selectedMarket: string;

  // ── Simulator ──
  simulatorInputs: SimulatorInputs;
  simulatorDerived: DerivedMetrics | null;
  simulatorRecs: RecommendationResult | null;

  // ── Actions ──
  setActiveTab: (tab: ActiveTab) => void;
  setInputDrawerOpen: (open: boolean) => void;
  setSelectedMarket: (symbol: string) => void;

  /** Update today's daily input and recompute derived metrics + alerts */
  updateTodayInput: (patch: Partial<DailyInput>) => void;

  /** Update market data for today */
  updateMarketInput: (symbol: string, patch: Partial<import('./types').MarketDayData>) => void;

  /** Load a scenario preset */
  loadScenario: (preset: ScenarioPreset) => void;

  /** Update simulator inputs and recompute */
  updateSimulatorInputs: (patch: Partial<SimulatorInputs>) => void;

  /** Reset simulator to current state */
  resetSimulator: () => void;
}

// ─── Create store ─────────────────────────────────────────────────────────────

function makeInitialSimulatorInputs(input: DailyInput, weeklyHistory: WeeklyIncentiveConfig[]): SimulatorInputs {
  const latestWeek = weeklyHistory[weeklyHistory.length - 1];
  const markets = {} as SimulatorInputs['markets'];
  for (const [sym, mkt] of Object.entries(input.markets)) {
    markets[sym as keyof typeof markets] = {
      volume_24h:   mkt.volume_24h,
      oi_long:      mkt.oi_long,
      oi_short:     mkt.oi_short,
      reserve_used: mkt.reserve_used,
    };
  }
  return {
    wlp_tvl:         input.wlp_tvl,
    markets,
    points_emission: latestWeek?.points_program.total_emission ?? 250_000,
    points_weights:  { ...latestWeek?.points_program.weights ?? { trading_volume: 0.40, wlp_lp: 0.30, referral: 0.15, ai_copilot_usage: 0.10, holding_lock: 0.05 } },
    moonshot_budget: latestWeek?.moonshot_incentive.weekly_budget_usd ?? 62_700,
    moonshot_allocation: { ...latestWeek?.moonshot_incentive.allocation ?? { lp_apr_boost: 34_485, trading_rebate: 18_810, referral_bonus: 9_405 } },
    pnl_compensation: latestWeek?.points_program.pnl_loss_compensation_rate ?? 0.10,
  };
}

function deriveFromSimulator(
  sim: SimulatorInputs,
  history: DaySnapshot[],
  weeklyHistory: WeeklyIncentiveConfig[],
): { derived: DerivedMetrics; recs: RecommendationResult } {
  // Build a synthetic DailyInput from simulator state
  const syntheticInput: DailyInput = {
    date: format(today(), 'yyyy-MM-dd'),
    wlp_tvl: sim.wlp_tvl,
    active_traders_24h: history[history.length - 1]?.input.active_traders_24h ?? 1850,
    new_users_24h:      history[history.length - 1]?.input.new_users_24h ?? 240,
    d7_retention_rate:  history[history.length - 1]?.input.d7_retention_rate ?? 0.38,
    markets: Object.fromEntries(
      Object.entries(sim.markets).map(([sym, m]) => [sym, {
        volume_24h:   m.volume_24h,
        oi_long:      m.oi_long,
        oi_short:     m.oi_short,
        funding_rate: history[history.length - 1]?.input.markets[sym as keyof typeof sim.markets]?.funding_rate ?? 0.0001,
        reserve_used: m.reserve_used,
      }])
    ) as DailyInput['markets'],
  };

  // Build synthetic weekly config using simulator settings
  const syntheticWeekly: WeeklyIncentiveConfig = {
    week_number: (weeklyHistory[weeklyHistory.length - 1]?.week_number ?? 4) + 1,
    points_program: {
      total_emission: sim.points_emission,
      weights: { ...sim.points_weights },
      pnl_loss_compensation_rate: sim.pnl_compensation,
    },
    moonshot_incentive: {
      weekly_budget_usd: sim.moonshot_budget,
      allocation: { ...sim.moonshot_allocation },
    },
  };

  const synthHistory = [...weeklyHistory, syntheticWeekly];
  const derived = deriveMetrics(syntheticInput, history, synthHistory);
  const recs    = generateRecommendations(derived, synthHistory);
  return { derived, recs };
}

function recompute(
  input: DailyInput,
  history: DaySnapshot[],
  weeklyHistory: WeeklyIncentiveConfig[],
): { derived: DerivedMetrics; alerts: Alert[]; recs: RecommendationResult } {
  const derived = deriveMetrics(input, history, weeklyHistory);
  const alerts  = generateAlerts(input, derived, history, weeklyHistory);
  const recs    = generateRecommendations(derived, weeklyHistory);
  // Always include mock alerts + computed alerts merged
  const mockAlerts = getMockAlerts();
  const allAlerts = [...alerts, ...mockAlerts.filter(m => !alerts.find(a => a.title === m.title))];
  const order = { critical: 0, warning: 1, insight: 2 } as const;
  allAlerts.sort((a, b) => order[a.severity] - order[b.severity]);
  return { derived, alerts: allAlerts, recs };
}

export const useStore = create<WaterXStore>()(
  persist(
    (set, get) => {
      const init = buildStore();
      const simInputs = makeInitialSimulatorInputs(init.todayInput, init.weeklyHist);
      const simResult = deriveFromSimulator(simInputs, init.snapshots, init.weeklyHist);

      return {
        history:         init.snapshots,
        todayInput:      init.todayInput,
        todayDerived:    init.todayDerived,
        alerts:          init.alerts,
        recommendations: init.recs,
        weeklyHistory:   init.weeklyHist,

        activeTab:       'overview',
        inputDrawerOpen: false,
        selectedMarket:  'BTC',

        simulatorInputs:  simInputs,
        simulatorDerived: simResult.derived,
        simulatorRecs:    simResult.recs,

        setActiveTab: (tab) => set({ activeTab: tab }),
        setInputDrawerOpen: (open) => set({ inputDrawerOpen: open }),
        setSelectedMarket: (symbol) => set({ selectedMarket: symbol }),

        updateTodayInput: (patch) => {
          const { todayInput, history, weeklyHistory } = get();
          const newInput = { ...todayInput, ...patch };
          const { derived, alerts, recs } = recompute(newInput, history, weeklyHistory);
          set({ todayInput: newInput, todayDerived: derived, alerts, recommendations: recs });
        },

        updateMarketInput: (symbol, patch) => {
          const { todayInput, history, weeklyHistory } = get();
          const newInput: DailyInput = {
            ...todayInput,
            markets: {
              ...todayInput.markets,
              [symbol]: { ...todayInput.markets[symbol as keyof typeof todayInput.markets], ...patch },
            },
          };
          const { derived, alerts, recs } = recompute(newInput, history, weeklyHistory);
          set({ todayInput: newInput, todayDerived: derived, alerts, recommendations: recs });
        },

        loadScenario: (preset) => {
          const { history, weeklyHistory } = get();
          const todayDate = today();
          let newInput: DailyInput;
          switch (preset) {
            case 'day1_launch':   newInput = getDay1LaunchInput(todayDate);   break;
            case 'stress_test':   newInput = getStressTestInput(todayDate);   break;
            case 'week4_mature':
            default:              newInput = getWeek4MatureInput(todayDate);  break;
          }
          const { derived, alerts, recs } = recompute(newInput, history, weeklyHistory);
          const simInputs = makeInitialSimulatorInputs(newInput, weeklyHistory);
          const simResult = deriveFromSimulator(simInputs, history, weeklyHistory);
          set({
            todayInput: newInput, todayDerived: derived, alerts, recommendations: recs,
            simulatorInputs: simInputs, simulatorDerived: simResult.derived, simulatorRecs: simResult.recs,
          });
        },

        updateSimulatorInputs: (patch) => {
          const { simulatorInputs, history, weeklyHistory } = get();
          const newSim = { ...simulatorInputs, ...patch };
          const { derived, recs } = deriveFromSimulator(newSim, history, weeklyHistory);
          set({ simulatorInputs: newSim, simulatorDerived: derived, simulatorRecs: recs });
        },

        resetSimulator: () => {
          const { todayInput, history, weeklyHistory } = get();
          const simInputs = makeInitialSimulatorInputs(todayInput, weeklyHistory);
          const simResult = deriveFromSimulator(simInputs, history, weeklyHistory);
          set({ simulatorInputs: simInputs, simulatorDerived: simResult.derived, simulatorRecs: simResult.recs });
        },
      };
    },
    {
      name: 'waterx-store-v1',
      storage: createJSONStorage(() => (typeof window !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {}, removeItem: () => {} })),
      // Only persist user-editable state, not the full computed history
      partialize: (state) => ({
        todayInput:      state.todayInput,
        weeklyHistory:   state.weeklyHistory,
        activeTab:       state.activeTab,
        selectedMarket:  state.selectedMarket,
        simulatorInputs: state.simulatorInputs,
      }),
      onRehydrateStorage: () => (state) => {
        // After rehydration, recompute derived metrics from persisted inputs
        if (!state) return;
        const { todayInput, weeklyHistory, history, simulatorInputs } = state;
        if (todayInput && weeklyHistory && history) {
          const { derived, alerts, recs } = recompute(todayInput, history, weeklyHistory);
          state.todayDerived    = derived;
          state.alerts          = alerts;
          state.recommendations = recs;
        }
        if (simulatorInputs && history && weeklyHistory) {
          const { derived, recs } = deriveFromSimulator(simulatorInputs, history, weeklyHistory);
          state.simulatorDerived = derived;
          state.simulatorRecs    = recs;
        }
      },
    }
  )
);
