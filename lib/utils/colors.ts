import type { NetOIZone, TotalOIZone, ReserveZone, Quadrant, ZoneColor } from '../types';

/** Tailwind text color class for zone color */
export function zoneColorClass(color: ZoneColor | string): string {
  switch (color) {
    case 'blue':   return 'text-blue-400';
    case 'green':  return 'text-green-400';
    case 'yellow': return 'text-yellow-400';
    case 'orange': return 'text-orange-400';
    case 'red':    return 'text-red-400';
    default:       return 'text-gray-400';
  }
}

/** Hex color for zone (used in charts/SVG) */
export function zoneColorHex(color: ZoneColor | string): string {
  switch (color) {
    case 'blue':   return '#60a5fa';
    case 'green':  return '#10b981';
    case 'yellow': return '#fbbf24';
    case 'orange': return '#fb923c';
    case 'red':    return '#ef4444';
    default:       return '#9ca3af';
  }
}

export function getNetOIZoneColor(zone: NetOIZone): ZoneColor {
  const map: Record<NetOIZone, ZoneColor> = {
    under_utilized: 'blue',
    healthy:        'green',
    elevated:       'yellow',
    high_risk:      'orange',
    critical:       'red',
  };
  return map[zone];
}

export function getTotalOIZoneColor(zone: TotalOIZone): ZoneColor {
  const map: Record<TotalOIZone, ZoneColor> = {
    dormant:       'blue',
    low_activity:  'yellow',
    active:        'green',
    saturated:     'orange',
    over_utilized: 'red',
  };
  return map[zone];
}

export function getReserveZoneColor(zone: ReserveZone): ZoneColor {
  const map: Record<ReserveZone, ZoneColor> = {
    safe:     'green',
    warning:  'yellow',
    critical: 'red',
  };
  return map[zone];
}

export function getQuadrantColor(quadrant: Quadrant): ZoneColor {
  const map: Record<Quadrant, ZoneColor> = {
    ideal:               'green',
    dormant:             'blue',
    unilateral_pressure: 'orange',
    danger:              'red',
  };
  return map[quadrant];
}

export function getQuadrantColorHex(quadrant: Quadrant): string {
  return zoneColorHex(getQuadrantColor(quadrant));
}
