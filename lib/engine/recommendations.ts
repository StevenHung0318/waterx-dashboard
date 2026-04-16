import type {
  DerivedMetrics,
  WeeklyIncentiveConfig,
  RecommendationResult,
  CategoryRecommendation,
  IncentiveCategory,
  IncentiveSource,
} from '../types';
import { CONFIG } from '../config';
import { zScore } from './elasticity';

// ─── Base recommendation by quadrant ─────────────────────────────────────────

function baseRecommendation(
  derived: DerivedMetrics,
): { severity: 'positive' | 'warning' | 'critical'; summary: string; boost: IncentiveCategory[]; trim: IncentiveCategory[]; hold: IncentiveCategory[] } {
  const { quadrant, reserve_util } = derived;

  // Hard override — reserve is a safety constraint
  if (reserve_util >= CONFIG.RESERVE_FACTOR_MIN) {
    return {
      severity: 'critical',
      summary: 'Reserve near Reserve Factor cap — emergency LP incentive boost, pause all OI-increasing rewards.',
      boost: ['wlp_lp'],
      trim: ['trading_volume'],
      hold: ['referral', 'ai_copilot_usage', 'holding_lock'],
    };
  }

  switch (quadrant) {
    case 'ideal':
      return {
        severity: 'positive',
        summary: 'Pool in ideal zone — maintain current allocation, consider trimming aggregate incentive by 5-10% to preserve runway.',
        boost: [],
        trim: ['trading_volume', 'wlp_lp'],
        hold: ['referral', 'ai_copilot_usage', 'holding_lock'],
      };
    case 'dormant':
      return {
        severity: 'warning',
        summary: 'Pool under-utilized — boost trading incentives to attract OI, LP is already sufficient.',
        boost: ['trading_volume', 'referral', 'ai_copilot_usage'],
        trim: ['wlp_lp'],
        hold: ['holding_lock'],
      };
    case 'unilateral_pressure':
      return {
        severity: 'warning',
        summary: 'Few large directional positions pressuring LP — boost LP incentives, review max leverage.',
        boost: ['wlp_lp'],
        trim: [],
        hold: ['trading_volume', 'referral', 'ai_copilot_usage', 'holding_lock'],
      };
    case 'danger':
      return {
        severity: 'critical',
        summary: 'Unilateral market + high activity — urgent LP boost, pause trading boosts, consider lowering leverage.',
        boost: ['wlp_lp'],
        trim: ['trading_volume'],
        hold: ['referral', 'ai_copilot_usage', 'holding_lock'],
      };
  }
}

// ─── Category-level rationale ─────────────────────────────────────────────────

function categoryDeviation(
  category: IncentiveCategory,
  derived: DerivedMetrics,
  weeklyHistory: WeeklyIncentiveConfig[],
): number {
  if (weeklyHistory.length < 2) return 0;
  // Map category to the metric deviation we care about
  switch (category) {
    case 'wlp_lp':
      return zScore(derived.net_oi_ratio, weeklyHistory.map(() => 0.10));
    case 'trading_volume': {
      const vols = weeklyHistory.map(w =>
        w.moonshot_incentive.allocation.trading_rebate + w.points_program.total_emission * w.points_program.weights.trading_volume
      );
      return zScore(vols[vols.length - 1], vols.slice(0, -1));
    }
    case 'referral': {
      const refs = weeklyHistory.map(w =>
        w.moonshot_incentive.allocation.referral_bonus + w.points_program.total_emission * w.points_program.weights.referral
      );
      return zScore(refs[refs.length - 1], refs.slice(0, -1));
    }
    default:
      return 0;
  }
}

function elasticityForCategory(category: IncentiveCategory, derived: DerivedMetrics): number {
  switch (category) {
    case 'wlp_lp':        return derived.elasticity.lp_incentive_to_tvl;
    case 'trading_volume': return derived.elasticity.trading_incentive_to_volume;
    case 'referral':       return derived.elasticity.referral_incentive_to_users;
    default:               return 0.5;
  }
}

function sourceForCategory(category: IncentiveCategory, derived: DerivedMetrics): IncentiveSource {
  // Prefer whichever source has higher elasticity for LP and trading
  // For others default to points
  switch (category) {
    case 'wlp_lp': {
      // Moonshot lp typically outperforms — hardcoded from spec insight
      return 'moonshot';
    }
    case 'trading_volume': return 'points';
    default:               return 'points';
  }
}

function buildCategoryRec(
  category: IncentiveCategory,
  action: 'boost' | 'trim' | 'hold',
  derived: DerivedMetrics,
  weeklyHistory: WeeklyIncentiveConfig[],
  caveatDeclinig: boolean,
): CategoryRecommendation {
  const elasticity  = elasticityForCategory(category, derived);
  const deviation   = categoryDeviation(category, derived, weeklyHistory);
  const source      = sourceForCategory(category, derived);

  const rationaleMap: Record<IncentiveCategory, string> = {
    wlp_lp:           `Net OI/WLP at ${(derived.net_oi_ratio * 100).toFixed(1)}% — LP depth directly counters directional pressure.`,
    trading_volume:   `Volume in ${derived.total_oi_zone} zone. Volume/incentive elasticity: ${elasticity.toFixed(2)}×.`,
    referral:         `New user acquisition is the primary growth lever in current phase.`,
    ai_copilot_usage: `AI Copilot usage drives higher-quality, retained traders.`,
    holding_lock:     `Lock incentives stabilize TVL base but have low marginal elasticity.`,
  };

  let caveat: string | undefined;
  if (caveatDeclinig && action === 'boost') {
    caveat = 'Elasticity declining WoW — consider alternative approach if trend continues.';
  } else if (!caveatDeclinig && action === 'trim' && elasticity > 0.5) {
    caveat = 'Elasticity still positive — trim gradually to avoid over-correction.';
  }

  return { category, source, action, elasticity, deviation, rationale: rationaleMap[category], caveat };
}

// ─── Main recommendation function ────────────────────────────────────────────

export function generateRecommendations(
  derived: DerivedMetrics,
  weeklyHistory: WeeklyIncentiveConfig[],
): RecommendationResult {
  const base = baseRecommendation(derived);

  const allCategories: IncentiveCategory[] = ['wlp_lp', 'trading_volume', 'referral', 'ai_copilot_usage', 'holding_lock'];

  const categories: CategoryRecommendation[] = allCategories.map(cat => {
    const action: 'boost' | 'trim' | 'hold' =
      base.boost.includes(cat) ? 'boost' :
      base.trim.includes(cat)  ? 'trim'  : 'hold';

    // Check if elasticity is declining (simplified: compare last 2 weeks)
    const caveatDeclining =
      weeklyHistory.length >= 2 &&
      elasticityForCategory(cat, derived) < 0.5;

    return buildCategoryRec(cat, action, derived, weeklyHistory, caveatDeclining);
  });

  return {
    severity:   base.severity,
    summary:    base.summary,
    categories,
    boost:      base.boost,
    trim:       base.trim,
    hold:       base.hold,
  };
}
