import { CONFIG } from '../config';
import type { NetOIZone, TotalOIZone, ReserveZone, Quadrant } from '../types';

export function classifyNetOIZone(ratio: number): NetOIZone {
  const z = CONFIG.NET_OI_RATIO_ZONES;
  if (ratio < z.under_utilized.max) return 'under_utilized';
  if (ratio < z.healthy.max!)       return 'healthy';
  if (ratio < z.elevated.max!)      return 'elevated';
  if (ratio < z.high_risk.max!)     return 'high_risk';
  return 'critical';
}

export function classifyTotalOIZone(ratio: number): TotalOIZone {
  const z = CONFIG.TOTAL_OI_RATIO_ZONES;
  if (ratio < z.dormant.max)        return 'dormant';
  if (ratio < z.low_activity.max!)  return 'low_activity';
  if (ratio < z.active.max!)        return 'active';
  if (ratio < z.saturated.max!)     return 'saturated';
  return 'over_utilized';
}

export function classifyReserveZone(util: number): ReserveZone {
  const z = CONFIG.RESERVE_UTIL_ZONES;
  if (util < z.safe.max)    return 'safe';
  if (util < z.warning.max!) return 'warning';
  return 'critical';
}

export function classifyQuadrant(net_oi_ratio: number, total_oi_ratio: number): Quadrant {
  const riskHigh     = net_oi_ratio   > CONFIG.MATRIX_DIVIDERS.net_oi_ratio;
  const activityHigh = total_oi_ratio > CONFIG.MATRIX_DIVIDERS.total_oi_ratio;
  if (!riskHigh && activityHigh)  return 'ideal';
  if (!riskHigh && !activityHigh) return 'dormant';
  if (riskHigh  && !activityHigh) return 'unilateral_pressure';
  return 'danger';
}
