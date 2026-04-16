import type { MarketSymbol } from './config';

// ─── Input Types (manual entry) ──────────────────────────────────────────────

export interface MarketDayData {
  volume_24h:    number;   // USD, taker volume
  oi_long:       number;   // USD notional
  oi_short:      number;   // USD notional
  funding_rate:  number;   // 8h funding rate, decimal (0.0001 = 0.01%)
  reserve_used:  number;   // USD, WLP locked as reserve
}

export interface DailyInput {
  date:                  string;                          // ISO YYYY-MM-DD
  wlp_tvl:               number;                          // USD
  active_traders_24h:    number;
  new_users_24h:         number;
  d7_retention_rate?:    number;                          // 0-1, optional
  markets:               Record<MarketSymbol, MarketDayData>;
}

export interface PointsWeights {
  trading_volume:    number;   // 0-1
  wlp_lp:            number;
  referral:          number;
  ai_copilot_usage:  number;
  holding_lock:      number;
}

export interface MoonshotAllocation {
  lp_apr_boost:    number;   // USD
  trading_rebate:  number;
  referral_bonus:  number;
}

export interface WeeklyIncentiveConfig {
  week_number:      number;
  points_program: {
    total_emission:              number;   // raw points
    weights:                     PointsWeights;
    pnl_loss_compensation_rate:  number;  // 0-1
  };
  moonshot_incentive: {
    weekly_budget_usd:  number;
    allocation:         MoonshotAllocation;
  };
}

// ─── Derived Metrics ─────────────────────────────────────────────────────────

export type NetOIZone    = 'under_utilized' | 'healthy' | 'elevated' | 'high_risk' | 'critical';
export type TotalOIZone  = 'dormant' | 'low_activity' | 'active' | 'saturated' | 'over_utilized';
export type ReserveZone  = 'safe' | 'warning' | 'critical';
export type Quadrant     = 'ideal' | 'dormant' | 'unilateral_pressure' | 'danger';
export type ZoneColor    = 'blue' | 'green' | 'yellow' | 'orange' | 'red';

export interface MarketDerivedMetrics {
  net_oi:         number;
  total_oi:       number;
  net_oi_ratio:   number;
  total_oi_ratio: number;
  skew:           number;   // |long - short| / (long + short)
  volume_to_oi:   number;   // volume_24h / total_oi
  quadrant:       Quadrant;
  net_oi_zone:    NetOIZone;
  total_oi_zone:  TotalOIZone;
}

export interface PointsEfficiency {
  points_per_volume_million:    number;
  points_per_tvl_growth_million: number;
  points_per_active_user:       number;
  points_per_retained_d7_user:  number;
}

export interface MoonshotEfficiency {
  usd_per_volume_million:       number;
  usd_per_tvl_growth_million:   number;
  usd_per_active_user:          number;
  usd_per_retained_d7_user:     number;
}

export interface Elasticity {
  lp_incentive_to_tvl:          number;
  trading_incentive_to_volume:  number;
  referral_incentive_to_users:  number;
}

export interface DerivedMetrics {
  // Pool-level
  net_oi:          number;
  total_oi:        number;
  net_oi_ratio:    number;
  total_oi_ratio:  number;
  reserve_util:    number;

  net_oi_zone:    NetOIZone;
  total_oi_zone:  TotalOIZone;
  reserve_zone:   ReserveZone;
  quadrant:       Quadrant;

  // Per-market
  per_market: Record<MarketSymbol, MarketDerivedMetrics>;

  // Efficiency
  points_efficiency:   PointsEfficiency;
  moonshot_efficiency: MoonshotEfficiency;

  // Elasticity
  elasticity: Elasticity;

  // Health score
  overall_health_score: number;   // 0-100

  // Sub-scores used for radar chart (0-100 each)
  health_components: {
    wlp_depth:            number;
    oi_balance:           number;
    incentive_efficiency: number;
    user_growth:          number;
    volume_quality:       number;
  };
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

export type AlertSeverity = 'critical' | 'warning' | 'insight';
export type AlertCategory = 'wlp_health' | 'market' | 'incentive_roi' | 'user_behavior';

export interface Alert {
  id:                  string;
  severity:            AlertSeverity;
  category:            AlertCategory;
  title:               string;
  detail:              string;
  recommended_action?: string;
  timestamp:           string;
}

// ─── Recommendation Engine ────────────────────────────────────────────────────

export type IncentiveCategory = 'wlp_lp' | 'trading_volume' | 'referral' | 'ai_copilot_usage' | 'holding_lock';
export type IncentiveSource   = 'points' | 'moonshot';

export interface CategoryRecommendation {
  category:    IncentiveCategory;
  source:      IncentiveSource;
  action:      'boost' | 'trim' | 'hold';
  elasticity:  number;
  deviation:   number;   // z-score
  rationale:   string;
  caveat?:     string;
}

export interface RecommendationResult {
  severity:    'positive' | 'warning' | 'critical';
  summary:     string;
  categories:  CategoryRecommendation[];
  boost:       IncentiveCategory[];
  trim:        IncentiveCategory[];
  hold:        IncentiveCategory[];
}

// ─── Historical Snapshot (one per day) ───────────────────────────────────────

export interface DaySnapshot {
  input:   DailyInput;
  derived: DerivedMetrics;
}

// ─── Simulator State ──────────────────────────────────────────────────────────

export interface SimulatorInputs {
  wlp_tvl:             number;
  markets:             Record<MarketSymbol, { volume_24h: number; oi_long: number; oi_short: number; reserve_used: number }>;
  points_emission:     number;
  points_weights:      PointsWeights;
  moonshot_budget:     number;
  moonshot_allocation: { lp_apr_boost: number; trading_rebate: number; referral_bonus: number };
  pnl_compensation:    number;
}

// ─── App Scenario Presets ─────────────────────────────────────────────────────

export type ScenarioPreset = 'day1_launch' | 'week4_mature' | 'stress_test';
