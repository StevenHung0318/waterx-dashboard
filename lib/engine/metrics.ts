import type {
  DailyInput,
  DerivedMetrics,
  MarketDayData,
  MarketDerivedMetrics,
  PointsEfficiency,
  MoonshotEfficiency,
  DaySnapshot,
  WeeklyIncentiveConfig,
} from '../types';
import { MARKET_SYMBOLS } from '../config';
import { classifyNetOIZone, classifyTotalOIZone, classifyReserveZone, classifyQuadrant } from './zones';
import { computeElasticity, average } from './elasticity';
import { computeHealthScore } from './health-score';

// ─── Per-market derivation ────────────────────────────────────────────────────

function deriveMarketMetrics(
  symbol: string,
  mkt: MarketDayData,
  wlp_tvl: number,
): MarketDerivedMetrics {
  const net_oi   = mkt.oi_long - mkt.oi_short;
  const total_oi = mkt.oi_long + mkt.oi_short;

  const net_oi_ratio   = wlp_tvl > 0 ? Math.abs(net_oi) / wlp_tvl : 0;
  const total_oi_ratio = wlp_tvl > 0 ? total_oi / wlp_tvl : 0;
  const skew           = total_oi > 0 ? Math.abs(net_oi) / total_oi : 0;
  const volume_to_oi   = total_oi > 0 ? mkt.volume_24h / total_oi : 0;

  const net_oi_zone   = classifyNetOIZone(net_oi_ratio);
  const total_oi_zone = classifyTotalOIZone(total_oi_ratio);
  const quadrant      = classifyQuadrant(net_oi_ratio, total_oi_ratio);

  return { net_oi, total_oi, net_oi_ratio, total_oi_ratio, skew, volume_to_oi, quadrant, net_oi_zone, total_oi_zone };
}

// ─── Efficiency metrics ───────────────────────────────────────────────────────

function deriveEfficiency(
  input: DailyInput,
  history: DaySnapshot[],
  weeklyHistory: WeeklyIncentiveConfig[],
): { points: PointsEfficiency; moonshot: MoonshotEfficiency } {
  // Use last 7 days for weekly totals
  const window = history.slice(-7);
  const totalVolume   = window.reduce((sum, s) =>
    sum + MARKET_SYMBOLS.reduce((a, sym) => a + (s.input.markets[sym]?.volume_24h ?? 0), 0), 0);
  const tvlGrowth     = window.length >= 2
    ? Math.max(0, window[window.length - 1].input.wlp_tvl - window[0].input.wlp_tvl)
    : 0;
  const activeUsers   = average(window.map(s => s.input.active_traders_24h));
  const d7Retention   = input.d7_retention_rate ?? 0.35;
  const retainedUsers = Math.round(activeUsers * d7Retention);

  const latestWeek = weeklyHistory[weeklyHistory.length - 1];
  if (!latestWeek) {
    const zero = { points_per_volume_million: 0, points_per_tvl_growth_million: 0, points_per_active_user: 0, points_per_retained_d7_user: 0 };
    const zero2 = { usd_per_volume_million: 0, usd_per_tvl_growth_million: 0, usd_per_active_user: 0, usd_per_retained_d7_user: 0 };
    return { points: zero, moonshot: zero2 };
  }

  const pointsEmission = latestWeek.points_program.total_emission;
  const moonshotBudget = latestWeek.moonshot_incentive.weekly_budget_usd;

  const volM   = totalVolume / 1_000_000 || 1;
  const tvlM   = tvlGrowth   / 1_000_000 || 1;
  const users  = activeUsers  || 1;
  const ret    = retainedUsers || 1;

  return {
    points: {
      points_per_volume_million:     pointsEmission / volM,
      points_per_tvl_growth_million: pointsEmission / tvlM,
      points_per_active_user:        pointsEmission / users,
      points_per_retained_d7_user:   pointsEmission / ret,
    },
    moonshot: {
      usd_per_volume_million:        moonshotBudget / volM,
      usd_per_tvl_growth_million:    moonshotBudget / tvlM,
      usd_per_active_user:           moonshotBudget / users,
      usd_per_retained_d7_user:      moonshotBudget / ret,
    },
  };
}

// ─── Main derivation function ─────────────────────────────────────────────────

export function deriveMetrics(
  input: DailyInput,
  history: DaySnapshot[],
  weeklyHistory: WeeklyIncentiveConfig[],
): DerivedMetrics {
  const { wlp_tvl } = input;

  // Pool-level aggregates
  let totalOiLong = 0, totalOiShort = 0, totalReserve = 0;
  for (const sym of MARKET_SYMBOLS) {
    const mkt = input.markets[sym];
    if (!mkt) continue;
    totalOiLong  += mkt.oi_long;
    totalOiShort += mkt.oi_short;
    totalReserve += mkt.reserve_used;
  }

  const net_oi        = totalOiLong - totalOiShort;
  const total_oi      = totalOiLong + totalOiShort;
  const net_oi_ratio  = wlp_tvl > 0 ? Math.abs(net_oi) / wlp_tvl : 0;
  const total_oi_ratio = wlp_tvl > 0 ? total_oi / wlp_tvl : 0;
  const reserve_util  = wlp_tvl > 0 ? totalReserve / wlp_tvl : 0;

  const net_oi_zone   = classifyNetOIZone(net_oi_ratio);
  const total_oi_zone = classifyTotalOIZone(total_oi_ratio);
  const reserve_zone  = classifyReserveZone(reserve_util);
  const quadrant      = classifyQuadrant(net_oi_ratio, total_oi_ratio);

  // Per-market
  const per_market = {} as DerivedMetrics['per_market'];
  for (const sym of MARKET_SYMBOLS) {
    const mkt = input.markets[sym];
    if (mkt) {
      per_market[sym] = deriveMarketMetrics(sym, mkt, wlp_tvl);
    }
  }

  // Efficiency
  const eff = deriveEfficiency(input, history, weeklyHistory);

  // Elasticity
  const elasticity = computeElasticity(history, weeklyHistory);

  // Health score
  const { score, components } = computeHealthScore({
    net_oi_ratio, total_oi_ratio, reserve_util,
    net_oi_zone, total_oi_zone, reserve_zone, quadrant,
    history, input,
  });

  return {
    net_oi, total_oi, net_oi_ratio, total_oi_ratio, reserve_util,
    net_oi_zone, total_oi_zone, reserve_zone, quadrant,
    per_market,
    points_efficiency:   eff.points,
    moonshot_efficiency: eff.moonshot,
    elasticity,
    overall_health_score: score,
    health_components: components,
  };
}
