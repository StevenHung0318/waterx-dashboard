import type { Alert, DailyInput, DerivedMetrics, DaySnapshot, WeeklyIncentiveConfig } from '../types';
import { CONFIG, MARKET_SYMBOLS } from '../config';
import { average } from './elasticity';

let alertIdCounter = 0;
function makeId() { return `alert-${++alertIdCounter}-${Date.now()}`; }

// ─── Individual alert generators ─────────────────────────────────────────────

function checkReserveUtilCritical(derived: DerivedMetrics, ts: string): Alert | null {
  if (derived.reserve_util < CONFIG.RESERVE_FACTOR_MIN) return null;
  return {
    id: makeId(), severity: 'critical', category: 'wlp_health', timestamp: ts,
    title: `Reserve Utilization critical: ${(derived.reserve_util * 100).toFixed(1)}%`,
    detail: `Reserve is at ${(derived.reserve_util * 100).toFixed(1)}% against the ${(CONFIG.RESERVE_FACTOR_MIN * 100)}% floor. Pool capacity severely constrained.`,
    recommended_action: 'Emergency LP incentive boost. Pause all trading-volume-increasing rewards immediately.',
  };
}

function checkNetOICritical(derived: DerivedMetrics, ts: string): Alert | null {
  if (derived.net_oi_ratio < 0.40) return null;
  return {
    id: makeId(), severity: 'critical', category: 'wlp_health', timestamp: ts,
    title: `Net OI/WLP in CRITICAL zone: ${(derived.net_oi_ratio * 100).toFixed(1)}%`,
    detail: `Directional exposure exceeds 40% of WLP. LP counterparty risk is extreme.`,
    recommended_action: 'Immediately boost LP incentives. Consider emergency leverage cap reduction.',
  };
}

function checkNetOIElevated(derived: DerivedMetrics, history: DaySnapshot[], ts: string): Alert | null {
  if (derived.net_oi_zone !== 'elevated') return null;
  // Check if elevated for 3+ consecutive days
  const recentZones = history.slice(-3).map(s => s.derived.net_oi_zone);
  const persistent  = recentZones.every(z => z === 'elevated' || z === 'high_risk' || z === 'critical');
  if (!persistent) return null;
  return {
    id: makeId(), severity: 'warning', category: 'wlp_health', timestamp: ts,
    title: `Net OI/WLP elevated for 3+ consecutive days (${(derived.net_oi_ratio * 100).toFixed(1)}%)`,
    detail: `Directional pressure building. Net OI ratio has been in Elevated zone for multiple days.`,
    recommended_action: 'Increase LP incentive weight. Monitor for further escalation to High Risk zone.',
  };
}

function checkNetOITrending(derived: DerivedMetrics, history: DaySnapshot[], ts: string): Alert | null {
  const window = history.slice(-5);
  if (window.length < 5) return null;
  const first = window[0].derived.net_oi_ratio;
  const last  = window[window.length - 1].derived.net_oi_ratio;
  if (last - first < 0.03) return null;
  return {
    id: makeId(), severity: 'insight', category: 'wlp_health', timestamp: ts,
    title: `Net OI trending upward: ${(first * 100).toFixed(1)}% → ${(last * 100).toFixed(1)}% over past 5 days`,
    detail: `Steady increase in directional pressure. Watch for Elevated zone crossover at 15%.`,
    recommended_action: 'Pre-emptively increase LP incentive allocation.',
  };
}

function checkMarketFundingRate(input: DailyInput, history: DaySnapshot[], ts: string): Alert[] {
  const alerts: Alert[] = [];
  for (const sym of MARKET_SYMBOLS) {
    const mkt = input.markets[sym];
    if (!mkt) continue;
    if (mkt.funding_rate <= 0.00025) continue;
    // Check 3+ consecutive days
    const recentRates = history.slice(-3).map(s => s.input.markets[sym]?.funding_rate ?? 0);
    if (!recentRates.every(r => r > 0.00025)) continue;
    alerts.push({
      id: makeId(), severity: 'warning', category: 'market', timestamp: ts,
      title: `${sym} funding rate persistently >${(0.025).toFixed(3)}% (currently ${(mkt.funding_rate * 100).toFixed(3)}%)`,
      detail: `${sym} skew is building toward long side. Persistent funding pressure signals demand imbalance.`,
      recommended_action: `Monitor; consider lowering ${sym} max leverage if funding stays high 3 more days.`,
    });
  }
  return alerts;
}

function checkMarketReserveConcentration(input: DailyInput, ts: string): Alert[] {
  const alerts: Alert[] = [];
  for (const sym of MARKET_SYMBOLS) {
    const mkt = input.markets[sym];
    if (!mkt) continue;
    const totalOi = mkt.oi_long + mkt.oi_short;
    if (totalOi <= 0) continue;
    if (mkt.reserve_used / totalOi > 0.50) {
      alerts.push({
        id: makeId(), severity: 'critical', category: 'market', timestamp: ts,
        title: `${sym} reserve concentration high (${(mkt.reserve_used / totalOi * 100).toFixed(0)}% of OI)`,
        detail: `${sym}'s reserve_used exceeds 50% of its own OI. Market is near its individual Reserve Factor.`,
        recommended_action: `Review ${sym} position limits or add targeted LP incentives for ${sym} pairs.`,
      });
    }
  }
  return alerts;
}

function checkWashTrading(input: DailyInput, ts: string): Alert[] {
  const alerts: Alert[] = [];
  for (const sym of MARKET_SYMBOLS) {
    const mkt = input.markets[sym];
    if (!mkt) continue;
    const totalOi = mkt.oi_long + mkt.oi_short;
    if (totalOi <= 0) continue;
    const ratio = mkt.volume_24h / totalOi;
    if (ratio > 5) {
      alerts.push({
        id: makeId(), severity: 'insight', category: 'market', timestamp: ts,
        title: `${sym} volume/OI ratio at ${ratio.toFixed(1)}× — unusually high turnover`,
        detail: `${sym} volume is ${ratio.toFixed(1)}× its open interest. Validate it's not wash trading.`,
        recommended_action: `Audit ${sym} trader addresses for circular volume patterns.`,
      });
    }
  }
  return alerts;
}

function checkTvlDrop(input: DailyInput, history: DaySnapshot[], ts: string): Alert | null {
  const weekAgo = history[history.length - 7]?.input.wlp_tvl;
  if (!weekAgo || weekAgo === 0) return null;
  const change = (input.wlp_tvl - weekAgo) / weekAgo;
  if (change > -0.15) return null;
  return {
    id: makeId(), severity: 'warning', category: 'wlp_health', timestamp: ts,
    title: `WLP TVL dropped ${(Math.abs(change) * 100).toFixed(1)}% WoW`,
    detail: `TVL fell from ${(weekAgo / 1e6).toFixed(2)}M → ${(input.wlp_tvl / 1e6).toFixed(2)}M. LP confidence declining.`,
    recommended_action: 'Increase LP APR boost via Moonshot. Investigate withdrawal triggers.',
  };
}

function checkVolumeDropWoW(derived: DerivedMetrics, history: DaySnapshot[], ts: string): Alert | null {
  if (history.length < 7) return null;
  const thisWeek = history.slice(-7).reduce((s, h) => {
    for (const sym of MARKET_SYMBOLS) s += (h.input.markets[sym]?.volume_24h ?? 0);
    return s;
  }, 0);
  const lastWeek = history.slice(-14, -7).reduce((s, h) => {
    for (const sym of MARKET_SYMBOLS) s += (h.input.markets[sym]?.volume_24h ?? 0);
    return s;
  }, 0);
  if (lastWeek === 0) return null;
  const change = (thisWeek - lastWeek) / lastWeek;
  if (change > -0.30) return null;
  return {
    id: makeId(), severity: 'warning', category: 'incentive_roi', timestamp: ts,
    title: `Weekly volume dropped ${(Math.abs(change) * 100).toFixed(1)}% WoW`,
    detail: `Volume fell significantly week-over-week. Trading incentives may need rebalancing.`,
    recommended_action: 'Boost trading_volume weight in Points program. Consider a limited-time Moonshot trading rebate.',
  };
}

function checkD7RetentionDrop(input: DailyInput, history: DaySnapshot[], ts: string): Alert | null {
  const prev = history[history.length - 7]?.input.d7_retention_rate;
  const curr = input.d7_retention_rate ?? 0.35;
  if (!prev || prev === 0) return null;
  const change = (curr - prev) / prev;
  if (change > -0.20) return null;
  return {
    id: makeId(), severity: 'warning', category: 'user_behavior', timestamp: ts,
    title: `D7 retention dropped ${(Math.abs(change) * 100).toFixed(0)}% WoW: ${(prev * 100).toFixed(0)}% → ${(curr * 100).toFixed(0)}%`,
    detail: 'Week-over-week cohort decay detected. Acquired users are churning faster.',
    recommended_action: 'Review holding_lock incentive. Introduce retention-targeted campaigns.',
  };
}

function checkElasticityDecline(
  derived: DerivedMetrics,
  weeklyHistory: WeeklyIncentiveConfig[],
  ts: string,
): Alert[] {
  if (weeklyHistory.length < 2) return [];
  const alerts: Alert[] = [];

  const elas = derived.elasticity;
  if (elas.trading_incentive_to_volume < 0.5) {
    alerts.push({
      id: makeId(), severity: 'insight', category: 'incentive_roi', timestamp: ts,
      title: 'Points → Volume elasticity low — diminishing returns starting',
      detail: `Volume elasticity at ${elas.trading_incentive_to_volume.toFixed(2)}×. Each additional point unit produces less volume.`,
      recommended_action: 'Reallocate some trading_volume weight to wlp_lp or referral.',
    });
  }

  if (elas.lp_incentive_to_tvl > 1.5) {
    alerts.push({
      id: makeId(), severity: 'insight', category: 'incentive_roi', timestamp: ts,
      title: `Moonshot LP APR boost outperforming Points LP weight on $/TVL basis`,
      detail: `LP elasticity at ${elas.lp_incentive_to_tvl.toFixed(2)}×. Moonshot lp_apr_boost has higher TVL elasticity than Points wlp_lp weight.`,
      recommended_action: 'Shift LP incentive budget toward Moonshot lp_apr_boost.',
    });
  }

  return alerts;
}

// ─── Main alert generator ─────────────────────────────────────────────────────

export function generateAlerts(
  input: DailyInput,
  derived: DerivedMetrics,
  history: DaySnapshot[],
  weeklyHistory: WeeklyIncentiveConfig[],
): Alert[] {
  const ts = new Date().toISOString();
  const alerts: Alert[] = [];

  const push = (a: Alert | null) => { if (a) alerts.push(a); };
  const pushAll = (as: Alert[]) => alerts.push(...as);

  push(checkReserveUtilCritical(derived, ts));
  push(checkNetOICritical(derived, ts));
  push(checkNetOIElevated(derived, history, ts));
  push(checkNetOITrending(derived, history, ts));
  pushAll(checkMarketFundingRate(input, history, ts));
  pushAll(checkMarketReserveConcentration(input, ts));
  pushAll(checkWashTrading(input, ts));
  push(checkTvlDrop(input, history, ts));
  push(checkVolumeDropWoW(derived, history, ts));
  push(checkD7RetentionDrop(input, history, ts));
  pushAll(checkElasticityDecline(derived, weeklyHistory, ts));

  // Sort: critical first, then warning, then insight; then by timestamp desc
  const order = { critical: 0, warning: 1, insight: 2 };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]);
}

// ─── Seed mock alerts matching spec ──────────────────────────────────────────

export function getMockAlerts(): Alert[] {
  const now = new Date();
  const ts  = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  return [
    {
      id: 'mock-1', severity: 'warning', category: 'market', timestamp: ts(1),
      title: 'DEEP funding rate persistently >0.03% — skew building toward long side',
      detail: 'DEEP 8h funding rate has exceeded 0.030% for 3 consecutive days. Long skew is accelerating.',
      recommended_action: 'Monitor; consider lowering DEEP max leverage if funding stays high 3 more days.',
    },
    {
      id: 'mock-2', severity: 'insight', category: 'incentive_roi', timestamp: ts(3),
      title: 'Points → Volume elasticity declined 15% WoW — diminishing returns starting',
      detail: 'Trading volume elasticity coefficient dropped from 0.53× to 0.45× week-over-week.',
    },
    {
      id: 'mock-3', severity: 'insight', category: 'incentive_roi', timestamp: ts(4),
      title: 'Moonshot LP APR boost outperforming Points LP weight on $/TVL growth basis by 3.2×',
      detail: 'Moonshot lp_apr_boost shows 1.82× TVL elasticity vs 0.57× for Points wlp_lp weight.',
      recommended_action: 'Shift LP incentive budget toward Moonshot lp_apr_boost this week.',
    },
    {
      id: 'mock-4', severity: 'warning', category: 'user_behavior', timestamp: ts(6),
      title: 'D7 retention dropped from 0.42 → 0.38 — week-over-week cohort decay',
      detail: 'Retention rate declined 9.5% WoW. Acquired users are churning faster than expected.',
      recommended_action: 'Review holding_lock incentive. Introduce retention-targeted campaigns.',
    },
    {
      id: 'mock-5', severity: 'insight', category: 'market', timestamp: ts(8),
      title: 'NVDAX volume/OI ratio at 6.7× — unusually high turnover, validate it\'s not wash trading',
      detail: 'NVDAX 24h volume is 6.7× its open interest. This exceeds the 5× threshold.',
      recommended_action: 'Audit NVDAX trader addresses for circular volume patterns.',
    },
    {
      id: 'mock-6', severity: 'insight', category: 'wlp_health', timestamp: ts(10),
      title: 'Net OI trending upward: 8.2% → 11.7% over past 5 days — watch for elevated zone crossover',
      detail: 'Net OI/WLP has increased 3.5pp over 5 days. Elevated zone threshold is 15%.',
      recommended_action: 'Pre-emptively increase LP incentive allocation.',
    },
  ];
}
