export const CONFIG = {
  // WaterX protocol parameters
  RESERVE_FACTOR_MAX: 0.85,
  RESERVE_FACTOR_MIN: 0.80,
  ADL_THRESHOLD: 0.30,
  WLP_PROTOCOL_FEE_SPLIT: { wlp: 0.70, protocol: 0.30 },

  // Phase 1 assets with their max leverage
  MARKETS: [
    { symbol: 'BTC',   maxLeverage: 50, category: 'crypto' as const },
    { symbol: 'ETH',   maxLeverage: 50, category: 'crypto' as const },
    { symbol: 'SOL',   maxLeverage: 30, category: 'crypto' as const },
    { symbol: 'SUI',   maxLeverage: 20, category: 'crypto' as const },
    { symbol: 'DEEP',  maxLeverage: 20, category: 'crypto' as const },
    { symbol: 'WAL',   maxLeverage: 20, category: 'crypto' as const },
    { symbol: 'NVDAX', maxLeverage: 10, category: 'xstock' as const },
    { symbol: 'TSLAX', maxLeverage: 10, category: 'xstock' as const },
  ],

  // Health thresholds – Net OI / WLP (LP directional risk)
  NET_OI_RATIO_ZONES: {
    under_utilized: { max: 0.05,  label: 'Under-utilized', color: 'blue'   },
    healthy:        { min: 0.05,  max: 0.15, label: 'Healthy',        color: 'green'  },
    elevated:       { min: 0.15,  max: 0.25, label: 'Elevated',       color: 'yellow' },
    high_risk:      { min: 0.25,  max: 0.40, label: 'High Risk',      color: 'orange' },
    critical:       { min: 0.40,  label: 'Critical',      color: 'red'    },
  },

  // Health thresholds – Total OI / WLP (pool activity)
  TOTAL_OI_RATIO_ZONES: {
    dormant:        { max: 0.40,  label: 'Dormant',        color: 'blue'   },
    low_activity:   { min: 0.40,  max: 0.70, label: 'Low Activity',   color: 'yellow' },
    active:         { min: 0.70,  max: 1.20, label: 'Active',         color: 'green'  },
    saturated:      { min: 1.20,  max: 1.80, label: 'Saturated',      color: 'orange' },
    over_utilized:  { min: 1.80,  label: 'Over-utilized',  color: 'red'    },
  },

  // 2x2 matrix quadrant dividers
  MATRIX_DIVIDERS: {
    net_oi_ratio:   0.15,   // X-axis split: healthy vs elevated+
    total_oi_ratio: 0.70,   // Y-axis split: low activity vs active+
  },

  // Reserve Utilization status bar
  RESERVE_UTIL_ZONES: {
    safe:     { max: 0.70,  color: 'green' },
    warning:  { min: 0.70,  max: 0.80, color: 'amber' },
    critical: { min: 0.80,  color: 'red'   },
  },

  // Elasticity regression window (weeks)
  ELASTICITY_WINDOW_WEEKS: 4,

  // Default weekly Points emission schedule
  DEFAULT_POINTS_EMISSION_SCHEDULE: [
    { week: 1, emission: 150000 },
    { week: 2, emission: 150000 },
    { week: 3, emission: 250000 },
    { week: 4, emission: 250000 },
    { week: 5, emission: 200000 },
    { week: 6, emission: 200000 },
  ],

  // Health score weights
  HEALTH_SCORE_WEIGHTS: {
    wlp_depth:           0.30,
    oi_balance:          0.25,
    incentive_efficiency: 0.20,
    user_growth:         0.15,
    volume_quality:      0.10,
  },
} as const;

export type MarketSymbol = typeof CONFIG.MARKETS[number]['symbol'];
export const MARKET_SYMBOLS = CONFIG.MARKETS.map(m => m.symbol) as MarketSymbol[];
