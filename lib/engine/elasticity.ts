/**
 * Linear regression utilities for incentive elasticity.
 * slope = Σ((x - x̄)(y - ȳ)) / Σ((x - x̄)²)
 */

import type { DaySnapshot, WeeklyIncentiveConfig } from '../types';
import { MARKET_SYMBOLS } from '../config';

// ─── OLS regression ───────────────────────────────────────────────────────────

export function olsSlope(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 2) return 0;
  const n   = xs.length;
  const xm  = xs.reduce((a, b) => a + b, 0) / n;
  const ym  = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xm) * (ys[i] - ym);
    den += (xs[i] - xm) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

// ─── Z-score ──────────────────────────────────────────────────────────────────

export function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = average(values);
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function zScore(currentValue: number, history: number[]): number {
  const mean   = average(history);
  const stddev = standardDeviation(history);
  return stddev === 0 ? 0 : (currentValue - mean) / stddev;
}

// ─── Weekly aggregation helpers ───────────────────────────────────────────────

/** Aggregate 7 daily snapshots into weekly totals/averages */
function aggregateWeek(snapshots: DaySnapshot[]) {
  const tvlAvg    = average(snapshots.map(s => s.input.wlp_tvl));
  const volumeSum = snapshots.reduce((a, s) => a + totalVolume(s), 0);
  const newUsers  = snapshots.reduce((a, s) => a + s.input.new_users_24h, 0);
  const tvlGrowth = snapshots.length >= 2
    ? snapshots[snapshots.length - 1].input.wlp_tvl - snapshots[0].input.wlp_tvl
    : 0;
  return { tvlAvg, volumeSum, newUsers, tvlGrowth };
}

function totalVolume(snapshot: DaySnapshot): number {
  return MARKET_SYMBOLS.reduce((sum, sym) => sum + (snapshot.input.markets[sym]?.volume_24h ?? 0), 0);
}

// ─── Compute elasticity from window ──────────────────────────────────────────

export function computeElasticity(
  dailyHistory: DaySnapshot[],
  weeklyHistory: WeeklyIncentiveConfig[],
): { lp_incentive_to_tvl: number; trading_incentive_to_volume: number; referral_incentive_to_users: number } {
  // Need at least 2 weeks of data
  const weeksAvailable = Math.min(weeklyHistory.length, Math.floor(dailyHistory.length / 7));
  if (weeksAvailable < 2) {
    return { lp_incentive_to_tvl: 1.0, trading_incentive_to_volume: 1.0, referral_incentive_to_users: 1.0 };
  }

  const weeks = Math.min(weeksAvailable, 4);

  // Build parallel arrays: [incentive_spend_for_category, metric_change]
  const lpSpend:      number[] = [];
  const lpTvlGrowth:  number[] = [];
  const tradSpend:    number[] = [];
  const tradVol:      number[] = [];
  const refSpend:     number[] = [];
  const refUsers:     number[] = [];

  for (let w = 0; w < weeks; w++) {
    const weekDays = dailyHistory.slice(-(weeks - w) * 7, -(weeks - w - 1) * 7 || undefined);
    if (weekDays.length === 0) continue;

    const cfg = weeklyHistory[weeklyHistory.length - weeks + w];
    if (!cfg) continue;

    const agg = aggregateWeek(weekDays);

    // LP incentive = Moonshot lp_apr_boost + Points wlp_lp share
    const lpIncentive = cfg.moonshot_incentive.allocation.lp_apr_boost
      + cfg.points_program.total_emission * cfg.points_program.weights.wlp_lp;

    // Trading incentive = Moonshot trading_rebate + Points trading_volume share
    const tradIncentive = cfg.moonshot_incentive.allocation.trading_rebate
      + cfg.points_program.total_emission * cfg.points_program.weights.trading_volume;

    // Referral incentive = Moonshot referral_bonus + Points referral share
    const refIncentive = cfg.moonshot_incentive.allocation.referral_bonus
      + cfg.points_program.total_emission * cfg.points_program.weights.referral;

    lpSpend.push(lpIncentive);
    lpTvlGrowth.push(agg.tvlGrowth / 1_000_000);  // normalize to millions

    tradSpend.push(tradIncentive);
    tradVol.push(agg.volumeSum / 1_000_000);

    refSpend.push(refIncentive);
    refUsers.push(agg.newUsers);
  }

  return {
    lp_incentive_to_tvl:         clampElasticity(olsSlope(lpSpend,   lpTvlGrowth)),
    trading_incentive_to_volume:  clampElasticity(olsSlope(tradSpend, tradVol)),
    referral_incentive_to_users:  clampElasticity(olsSlope(refSpend,  refUsers)),
  };
}

function clampElasticity(v: number): number {
  return Math.max(-5, Math.min(10, v));
}
