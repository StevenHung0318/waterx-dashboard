/**
 * Mock data generator — 30 days of history converging to the Week 4 mature scenario.
 * All randomness is seeded so output is deterministic across page refreshes.
 */

import { addDays, format, subDays } from 'date-fns';
import type { DailyInput, MarketDayData, WeeklyIncentiveConfig } from '../types';
import { MARKET_SYMBOLS, type MarketSymbol } from '../config';

// ─── Seeded PRNG (Mulberry32) ─────────────────────────────────────────────────
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20240417);

/** Uniform random in [min, max] */
function rand(min: number, max: number) {
  return min + rng() * (max - min);
}

/** Gaussian via Box-Muller */
function randn(mean: number, std: number) {
  const u = 1 - rng();
  const v = rng();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return mean + z * std;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

// ─── Target end-state (Day 30 / "today") ─────────────────────────────────────

const TARGET = {
  wlp_tvl: 12_000_000,
  active_traders: 1850,
  new_users: 240,
  d7_retention: 0.38,

  // Per-market end state — reserve_used adjusted so total ≈ 58% of $12M = $6.96M
  markets: {
    BTC:   { oi_long: 2_800_000, oi_short: 2_200_000, volume_24h: 15_000_000, funding_rate: 0.00012, reserve_used: 3_010_000 },
    ETH:   { oi_long: 1_500_000, oi_short: 1_300_000, volume_24h:  9_000_000, funding_rate: 0.00008, reserve_used: 1_430_000 },
    SOL:   { oi_long:   900_000, oi_short:   700_000, volume_24h:  5_500_000, funding_rate: 0.00015, reserve_used:   790_000 },
    SUI:   { oi_long:   600_000, oi_short:   450_000, volume_24h:  3_800_000, funding_rate: 0.00020, reserve_used:   600_000 },
    DEEP:  { oi_long:   150_000, oi_short:   120_000, volume_24h:    900_000, funding_rate: 0.00030, reserve_used:   160_000 },
    WAL:   { oi_long:   120_000, oi_short:    90_000, volume_24h:    650_000, funding_rate: 0.00028, reserve_used:   130_000 },
    NVDAX: { oi_long:   180_000, oi_short:   100_000, volume_24h:  1_200_000, funding_rate: 0.00010, reserve_used:   530_000 },
    TSLAX: { oi_long:   100_000, oi_short:    80_000, volume_24h:    700_000, funding_rate: 0.00015, reserve_used:   310_000 },
  } as Record<MarketSymbol, { oi_long: number; oi_short: number; volume_24h: number; funding_rate: number; reserve_used: number }>,
};

// ─── Weekly incentive history (4 weeks) ──────────────────────────────────────

export const WEEKLY_INCENTIVE_HISTORY: WeeklyIncentiveConfig[] = [
  {
    week_number: 1,
    points_program: {
      total_emission: 150_000,
      weights: { trading_volume: 0.45, wlp_lp: 0.25, referral: 0.15, ai_copilot_usage: 0.10, holding_lock: 0.05 },
      pnl_loss_compensation_rate: 0.10,
    },
    moonshot_incentive: {
      weekly_budget_usd: 50_000,
      allocation: { lp_apr_boost: 25_000, trading_rebate: 17_500, referral_bonus: 7_500 },
    },
  },
  {
    week_number: 2,
    points_program: {
      total_emission: 150_000,
      weights: { trading_volume: 0.40, wlp_lp: 0.30, referral: 0.15, ai_copilot_usage: 0.10, holding_lock: 0.05 },
      pnl_loss_compensation_rate: 0.10,
    },
    moonshot_incentive: {
      weekly_budget_usd: 55_000,
      allocation: { lp_apr_boost: 30_250, trading_rebate: 16_500, referral_bonus: 8_250 },
    },
  },
  {
    week_number: 3,
    points_program: {
      total_emission: 250_000,
      weights: { trading_volume: 0.40, wlp_lp: 0.30, referral: 0.15, ai_copilot_usage: 0.10, holding_lock: 0.05 },
      pnl_loss_compensation_rate: 0.10,
    },
    moonshot_incentive: {
      weekly_budget_usd: 60_000,
      allocation: { lp_apr_boost: 33_000, trading_rebate: 18_000, referral_bonus: 9_000 },
    },
  },
  {
    week_number: 4,
    points_program: {
      total_emission: 250_000,
      weights: { trading_volume: 0.40, wlp_lp: 0.30, referral: 0.15, ai_copilot_usage: 0.10, holding_lock: 0.05 },
      pnl_loss_compensation_rate: 0.10,
    },
    moonshot_incentive: {
      weekly_budget_usd: 62_700,
      allocation: { lp_apr_boost: 34_485, trading_rebate: 18_810, referral_bonus: 9_405 },
    },
  },
];

// ─── Day 1 starting values (≈ 50% of targets) ────────────────────────────────

const START_TVL = 6_000_000;

// ─── Generate 30-day history ──────────────────────────────────────────────────

export function generateHistory(today: Date): DailyInput[] {
  const days: DailyInput[] = [];

  // Stress event: day index 20 (10 days ago), net_oi_ratio spikes to ~0.28
  const STRESS_DAY = 19;   // 0-indexed (day 20)
  const STRESS_RECOVERY_DAY = 21;

  for (let i = 0; i < 30; i++) {
    const date = subDays(today, 29 - i);
    const dateStr = format(date, 'yyyy-MM-dd');

    // Progress 0 → 1 across 30 days
    const t = i / 29;

    // TVL: grows from START_TVL to TARGET with daily 2% base + noise
    // We interpolate base value and add noise on top
    const baseTvl = START_TVL + (TARGET.wlp_tvl - START_TVL) * smoothStep(t);
    const tvlNoise = randn(0, baseTvl * 0.005);
    const wlp_tvl = Math.round(clamp(baseTvl + tvlNoise, START_TVL * 0.9, TARGET.wlp_tvl * 1.05));

    // Active traders: 400 → 1850
    const baseTraders = 400 + (TARGET.active_traders - 400) * smoothStep(t);
    const active_traders_24h = Math.round(clamp(randn(baseTraders, baseTraders * 0.08), 100, 3000));

    // New users: 40 → 240
    const baseNewUsers = 40 + (TARGET.new_users - 40) * smoothStep(t);
    const new_users_24h = Math.round(clamp(randn(baseNewUsers, baseNewUsers * 0.12), 5, 600));

    // D7 retention: starts 0.42, drifts to 0.38 (slight decay as market matures)
    const d7_retention_rate = clamp(randn(0.42 - 0.04 * t, 0.02), 0.15, 0.60);

    // Per-market data
    const markets = {} as Record<MarketSymbol, MarketDayData>;

    for (const symbol of MARKET_SYMBOLS) {
      const tgt = TARGET.markets[symbol];

      // Base scale: 50% → 100% of target
      const scale = 0.50 + 0.50 * smoothStep(t);

      // Stress event — day STRESS_DAY: inflate net OI (skew long) by pushing up oi_long
      let stressLongMult = 1.0;
      let stressShortMult = 1.0;
      if (i === STRESS_DAY) {
        stressLongMult = 1.85;   // net_oi_ratio → ~0.28 on that day
        stressShortMult = 0.95;
      } else if (i === STRESS_DAY + 1) {
        stressLongMult = 1.40;   // partial recovery
      } else if (i === STRESS_RECOVERY_DAY) {
        stressLongMult = 1.10;   // back to near normal
      }

      const baseOiLong  = tgt.oi_long  * scale * stressLongMult;
      const baseOiShort = tgt.oi_short * scale * stressShortMult;
      const oi_long  = Math.round(clamp(randn(baseOiLong,  baseOiLong  * 0.06), 1000, tgt.oi_long  * 2.5));
      const oi_short = Math.round(clamp(randn(baseOiShort, baseOiShort * 0.06), 1000, tgt.oi_short * 2.5));

      // Volume: more volatile than OI (±15% noise)
      const baseVolume = tgt.volume_24h * scale;
      const volume_24h = Math.round(clamp(randn(baseVolume, baseVolume * 0.15), 1000, tgt.volume_24h * 2.5));

      // Funding rate: correlated with skew, small noise
      const rawSkew = (oi_long - oi_short) / Math.max(oi_long + oi_short, 1);
      const baseFunding = tgt.funding_rate * (0.6 + 0.8 * Math.abs(rawSkew) / 0.15);
      const funding_rate = clamp(randn(baseFunding, baseFunding * 0.20), -0.0005, 0.0008);

      // Reserve used: scales with OI
      const baseReserve = tgt.reserve_used * scale;
      const reserve_used = Math.round(clamp(randn(baseReserve, baseReserve * 0.05), 500, tgt.reserve_used * 1.5));

      markets[symbol] = { volume_24h, oi_long, oi_short, funding_rate, reserve_used };
    }

    days.push({
      date: dateStr,
      wlp_tvl,
      active_traders_24h,
      new_users_24h,
      d7_retention_rate,
      markets,
    });
  }

  // Force last day to exactly match target values for clean display
  const lastDay = days[29];
  lastDay.wlp_tvl = TARGET.wlp_tvl;
  lastDay.active_traders_24h = TARGET.active_traders;
  lastDay.new_users_24h = TARGET.new_users;
  lastDay.d7_retention_rate = TARGET.d7_retention;
  for (const symbol of MARKET_SYMBOLS) {
    const tgt = TARGET.markets[symbol];
    lastDay.markets[symbol] = {
      volume_24h:   tgt.volume_24h,
      oi_long:      tgt.oi_long,
      oi_short:     tgt.oi_short,
      funding_rate: tgt.funding_rate,
      reserve_used: tgt.reserve_used,
    };
  }

  return days;
}

/** Smooth interpolation (ease in-out cubic) */
function smoothStep(t: number): number {
  return t * t * (3 - 2 * t);
}

// ─── Scenario presets ─────────────────────────────────────────────────────────

export function getDay1LaunchInput(today: Date): DailyInput {
  const markets = {} as Record<MarketSymbol, MarketDayData>;
  for (const symbol of MARKET_SYMBOLS) {
    const tgt = TARGET.markets[symbol];
    markets[symbol] = {
      volume_24h:   Math.round(tgt.volume_24h   * 0.15),
      oi_long:      Math.round(tgt.oi_long      * 0.12),
      oi_short:     Math.round(tgt.oi_short     * 0.10),
      funding_rate: tgt.funding_rate * 0.5,
      reserve_used: Math.round(tgt.reserve_used * 0.12),
    };
  }
  return {
    date: format(today, 'yyyy-MM-dd'),
    wlp_tvl: 2_000_000,
    active_traders_24h: 180,
    new_users_24h: 55,
    d7_retention_rate: 0.45,
    markets,
  };
}

export function getWeek4MatureInput(today: Date): DailyInput {
  const markets = {} as Record<MarketSymbol, MarketDayData>;
  for (const symbol of MARKET_SYMBOLS) {
    const tgt = TARGET.markets[symbol];
    markets[symbol] = {
      volume_24h:   tgt.volume_24h,
      oi_long:      tgt.oi_long,
      oi_short:     tgt.oi_short,
      funding_rate: tgt.funding_rate,
      reserve_used: tgt.reserve_used,
    };
  }
  return {
    date: format(today, 'yyyy-MM-dd'),
    wlp_tvl: TARGET.wlp_tvl,
    active_traders_24h: TARGET.active_traders,
    new_users_24h: TARGET.new_users,
    d7_retention_rate: TARGET.d7_retention,
    markets,
  };
}

export function getStressTestInput(today: Date): DailyInput {
  const markets = {} as Record<MarketSymbol, MarketDayData>;
  for (const symbol of MARKET_SYMBOLS) {
    const tgt = TARGET.markets[symbol];
    markets[symbol] = {
      volume_24h:   Math.round(tgt.volume_24h   * 2.0),
      oi_long:      Math.round(tgt.oi_long      * 2.2),  // heavily skewed long
      oi_short:     Math.round(tgt.oi_short     * 0.9),
      funding_rate: tgt.funding_rate * 2.5,
      reserve_used: Math.round(tgt.reserve_used * 1.8),
    };
  }
  return {
    date: format(today, 'yyyy-MM-dd'),
    wlp_tvl: Math.round(TARGET.wlp_tvl * 0.50),  // TVL dropped 50%
    active_traders_24h: Math.round(TARGET.active_traders * 1.4),
    new_users_24h: Math.round(TARGET.new_users * 0.6),
    d7_retention_rate: 0.25,
    markets,
  };
}
