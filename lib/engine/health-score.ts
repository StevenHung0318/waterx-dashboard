import type { DailyInput, DaySnapshot, NetOIZone, TotalOIZone, ReserveZone, Quadrant } from '../types';
import { CONFIG, MARKET_SYMBOLS } from '../config';
import { average } from './elasticity';

interface HealthInput {
  net_oi_ratio:   number;
  total_oi_ratio: number;
  reserve_util:   number;
  net_oi_zone:    NetOIZone;
  total_oi_zone:  TotalOIZone;
  reserve_zone:   ReserveZone;
  quadrant:       Quadrant;
  history:        DaySnapshot[];
  input:          DailyInput;
}

interface HealthResult {
  score:      number;   // 0-100 composite
  components: {
    wlp_depth:            number;
    oi_balance:           number;
    incentive_efficiency: number;
    user_growth:          number;
    volume_quality:       number;
  };
}

// ─── Sub-score calculators (all return 0-100) ─────────────────────────────────

function wlpDepthScore(reserve_util: number, reserve_zone: ReserveZone): number {
  // High score when reserve_util is low (pool has depth)
  if (reserve_zone === 'critical') return 10;
  if (reserve_zone === 'warning')  return 45;
  // Safe zone: linearly map 0 → 100, 0.70 → 70
  return Math.max(0, Math.round(100 - reserve_util * 100));
}

function oiBalanceScore(net_oi_zone: NetOIZone, total_oi_zone: TotalOIZone, quadrant: Quadrant): number {
  const netScore: Record<NetOIZone, number> = {
    under_utilized: 60,
    healthy:        100,
    elevated:        70,
    high_risk:       30,
    critical:         5,
  };
  const actScore: Record<TotalOIZone, number> = {
    dormant:       40,
    low_activity:  65,
    active:       100,
    saturated:     60,
    over_utilized: 20,
  };
  // Bonus/penalty for quadrant
  const quadrantBonus: Record<Quadrant, number> = {
    ideal:               10,
    dormant:            -10,
    unilateral_pressure: -5,
    danger:             -20,
  };
  return Math.max(0, Math.min(100,
    netScore[net_oi_zone] * 0.5 + actScore[total_oi_zone] * 0.5 + quadrantBonus[quadrant]
  ));
}

function incentiveEfficiencyScore(history: DaySnapshot[]): number {
  // Simple proxy: if TVL has been growing over last 7 days, score is high
  const window = history.slice(-7);
  if (window.length < 2) return 60;
  const first = window[0].input.wlp_tvl;
  const last  = window[window.length - 1].input.wlp_tvl;
  const growth = (last - first) / first;
  // +20% weekly growth → 100, -5% growth → 20
  return Math.max(10, Math.min(100, Math.round(60 + growth * 200)));
}

function userGrowthScore(input: DailyInput, history: DaySnapshot[]): number {
  const window = history.slice(-7);
  if (window.length < 2) return 60;

  // D7 retention (38% → ~70 score; 20% → 30; 55% → 100)
  const retention = input.d7_retention_rate ?? 0.35;
  const retScore  = Math.round(clamp(retention * 200, 10, 100));

  // New user growth WoW
  const recentAvgNew = average(window.slice(-3).map(s => s.input.new_users_24h));
  const olderAvgNew  = average(window.slice(0, 3).map(s => s.input.new_users_24h));
  const growthRate   = olderAvgNew > 0 ? (recentAvgNew - olderAvgNew) / olderAvgNew : 0;
  const growthScore  = Math.round(clamp(50 + growthRate * 200, 10, 100));

  return Math.round(retScore * 0.6 + growthScore * 0.4);
}

function volumeQualityScore(input: DailyInput, total_oi_ratio: number): number {
  // Check if any market has suspicious volume/OI ratio (>5× = potential wash trading)
  let washFlag = 0;
  for (const sym of MARKET_SYMBOLS) {
    const mkt = input.markets[sym];
    if (!mkt) continue;
    const totalOi = mkt.oi_long + mkt.oi_short;
    if (totalOi > 0 && mkt.volume_24h / totalOi > 5) washFlag++;
  }
  // Penalize for suspected wash trades
  const washPenalty = Math.min(30, washFlag * 8);

  // Higher total_oi_ratio (more activity) → better volume quality base score
  const actScore = Math.round(clamp(total_oi_ratio * 80, 20, 90));

  return Math.max(0, actScore - washPenalty);
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

// ─── Composite health score ───────────────────────────────────────────────────

export function computeHealthScore(params: HealthInput): HealthResult {
  const w = CONFIG.HEALTH_SCORE_WEIGHTS;

  const components = {
    wlp_depth:            wlpDepthScore(params.reserve_util, params.reserve_zone),
    oi_balance:           oiBalanceScore(params.net_oi_zone, params.total_oi_zone, params.quadrant),
    incentive_efficiency: incentiveEfficiencyScore(params.history),
    user_growth:          userGrowthScore(params.input, params.history),
    volume_quality:       volumeQualityScore(params.input, params.total_oi_ratio),
  };

  const score = Math.round(
    components.wlp_depth            * w.wlp_depth
    + components.oi_balance           * w.oi_balance
    + components.incentive_efficiency * w.incentive_efficiency
    + components.user_growth          * w.user_growth
    + components.volume_quality       * w.volume_quality
  );

  return { score: clamp(score, 0, 100), components };
}
