# WaterX Incentive Command Center — Build Prompt for Claude Code

## Project Context

Build an internal analytics dashboard for **WaterX**, a GMX-style peer-to-pool perpetual DEX on Sui Network. The dashboard answers one core question every day and week:

> **"Which user behaviors should we incentivize this week, and how hard?"**

It surfaces the relationships between WLP TVL, trading volume, open interest, and incentive spend across two parallel incentive sources (Points Program + Moonshot Real Yield), and recommends directional adjustments.

**Users**: 2 internal (PM/CEO + Quant analyst). Not public-facing. Prioritize information density and quant-terminal feel over polish.

**Data mode**: 100% mock data for now, but architected so the data source layer can be swapped for real API fetches later without touching component logic.

---

## Tech Stack (non-negotiable)

- **Next.js 14** (App Router) + **TypeScript** (strict mode)
- **Tailwind CSS** for styling
- **Recharts** for all charts
- **Zustand** for state management (single store, persist mock data to localStorage so refresh doesn't wipe work)
- **lucide-react** for icons
- **date-fns** for date math
- Single-page app with tab navigation — all views live in one layout, no server-side routing between views

---

## Visual Design — Bloomberg Terminal Style (CRITICAL)

This dashboard must feel like a professional quant terminal, not a SaaS product.

### Color Palette (dark theme only)

```css
/* Backgrounds */
--bg-base: #0a0e14;        /* page background, near-black */
--bg-panel: #11161d;       /* card/panel background */
--bg-panel-hover: #161c25;
--bg-input: #0d1218;

/* Borders */
--border-subtle: #1f2937;
--border-strong: #374151;

/* Text */
--text-primary: #e5e7eb;
--text-secondary: #9ca3af;
--text-tertiary: #6b7280;

/* Data / semantic colors */
--accent-cyan: #22d3ee;    /* primary data, neutral highlight */
--accent-green: #10b981;   /* healthy, positive */
--accent-amber: #fbbf24;   /* warning, elevated */
--accent-red: #ef4444;     /* critical, negative */
--accent-purple: #a78bfa;  /* Points Program data */
--accent-orange: #fb923c;  /* Moonshot Incentive data */
--accent-blue: #60a5fa;    /* secondary data */
```

### Typography

- **UI text**: Inter (from next/font/google)
- **ALL numerical data**: JetBrains Mono (monospace) — this is essential. Numbers must align vertically across rows. Use `font-mono tabular-nums` Tailwind classes.
- Headings use Inter with `font-medium` (not bold) and `tracking-tight`
- Data values should be `text-lg font-mono tabular-nums` minimum for readability

### Layout Principles

- **High information density**: small padding (`p-3` to `p-4`, not `p-6`+), tight leading
- Grid-based panels with thin 1px borders (`border border-[#1f2937]`)
- Panel headers: small uppercase labels in text-tertiary color (`text-xs uppercase tracking-wider text-gray-500`)
- Minimal animation — only subtle hover states and data transitions
- No rounded corners beyond `rounded-sm` or `rounded` — sharp, technical feel
- Status indicators use dot prefix (● ○) not icons where possible

### Status Color Convention (use consistently everywhere)

```
🔵 Under-utilized / Dormant → text-blue-400
🟢 Healthy / Active        → text-green-400
🟡 Elevated / Low Activity → text-yellow-400
🟠 High Risk / Saturated   → text-orange-400
🔴 Critical / Over-utilized → text-red-400
```

---

## Data Model (this is the spine — get this right)

### Core Config Constants (export from `lib/config.ts`)

```typescript
export const CONFIG = {
  // WaterX protocol parameters (from current product design)
  RESERVE_FACTOR_MAX: 0.85,
  RESERVE_FACTOR_MIN: 0.80,
  ADL_THRESHOLD: 0.30,
  WLP_PROTOCOL_FEE_SPLIT: { wlp: 0.70, protocol: 0.30 },
  
  // Phase 1 assets with their max leverage
  MARKETS: [
    { symbol: 'BTC',   maxLeverage: 50, category: 'crypto' },
    { symbol: 'ETH',   maxLeverage: 50, category: 'crypto' },
    { symbol: 'SOL',   maxLeverage: 30, category: 'crypto' },
    { symbol: 'SUI',   maxLeverage: 20, category: 'crypto' },
    { symbol: 'DEEP',  maxLeverage: 20, category: 'crypto' },
    { symbol: 'WAL',   maxLeverage: 20, category: 'crypto' },
    { symbol: 'NVDAX', maxLeverage: 10, category: 'xstock' },
    { symbol: 'TSLAX', maxLeverage: 10, category: 'xstock' },
  ],
  
  // Health thresholds — Net OI / WLP (LP directional risk)
  NET_OI_RATIO_ZONES: {
    under_utilized: { max: 0.05, label: 'Under-utilized', color: 'blue' },
    healthy:        { min: 0.05, max: 0.15, label: 'Healthy', color: 'green' },
    elevated:       { min: 0.15, max: 0.25, label: 'Elevated', color: 'yellow' },
    high_risk:      { min: 0.25, max: 0.40, label: 'High Risk', color: 'orange' },
    critical:       { min: 0.40, label: 'Critical', color: 'red' },
  },
  
  // Health thresholds — Total OI / WLP (pool activity)
  // Calibrated higher for WaterX launch expectations (AI Copilot + Signal trading push activity)
  TOTAL_OI_RATIO_ZONES: {
    dormant:        { max: 0.40, label: 'Dormant', color: 'blue' },
    low_activity:   { min: 0.40, max: 0.70, label: 'Low Activity', color: 'yellow' },
    active:         { min: 0.70, max: 1.20, label: 'Active', color: 'green' },
    saturated:      { min: 1.20, max: 1.80, label: 'Saturated', color: 'orange' },
    over_utilized:  { min: 1.80, label: 'Over-utilized', color: 'red' },
  },
  
  // 2x2 matrix quadrant dividers
  MATRIX_DIVIDERS: {
    net_oi_ratio: 0.15,    // X-axis split: healthy vs elevated+
    total_oi_ratio: 0.70,  // Y-axis split: low activity vs active+
  },
  
  // Reserve Utilization status bar
  RESERVE_UTIL_ZONES: {
    safe:     { max: 0.70, color: 'green' },
    warning:  { min: 0.70, max: 0.80, color: 'amber' },
    critical: { min: 0.80, color: 'red' },
  },
  
  // Elasticity regression window (weeks)
  ELASTICITY_WINDOW_WEEKS: 4,
  
  // Default weekly Points emission schedule (can be edited in app)
  DEFAULT_POINTS_EMISSION_SCHEDULE: [
    { week: 1, emission: 150000 },
    { week: 2, emission: 150000 },
    { week: 3, emission: 250000 },
    { week: 4, emission: 250000 },
    { week: 5, emission: 200000 },
    { week: 6, emission: 200000 },
  ],
} as const;
```

### Input Types (manual entry in the app)

```typescript
// Per-day input
interface DailyInput {
  date: string;            // ISO YYYY-MM-DD
  wlp_tvl: number;         // USD
  active_traders_24h: number;
  new_users_24h: number;
  d7_retention_rate?: number;  // 0-1, optional
  markets: {
    [symbol: string]: {
      volume_24h: number;    // USD, taker volume
      oi_long: number;       // USD notional
      oi_short: number;      // USD notional
      funding_rate: number;  // 8h funding rate, as decimal (e.g. 0.0001 = 0.01%)
      reserve_used: number;  // USD, WLP locked as reserve for this market
    }
  }
}

// Per-week incentive config
interface WeeklyIncentiveConfig {
  week_number: number;
  points_program: {
    total_emission: number;     // raw points, no USD conversion
    weights: {                  // must sum to 1.0
      trading_volume: number;
      wlp_lp: number;
      referral: number;
      ai_copilot_usage: number;
      holding_lock: number;
    };
    pnl_loss_compensation_rate: number;  // 0-1
  };
  moonshot_incentive: {
    weekly_budget_usd: number;
    allocation: {               // must sum to weekly_budget_usd
      lp_apr_boost: number;
      trading_rebate: number;
      referral_bonus: number;
    };
  };
}
```

### Derived Metrics (computed from inputs, never stored)

```typescript
interface DerivedMetrics {
  // Pool-level
  net_oi: number;                    // USD, signed (positive = net long)
  total_oi: number;                  // USD
  net_oi_ratio: number;              // |net_oi| / wlp_tvl
  total_oi_ratio: number;            // total_oi / wlp_tvl
  reserve_util: number;              // Σ reserve_used / wlp_tvl
  
  net_oi_zone: 'under_utilized' | 'healthy' | 'elevated' | 'high_risk' | 'critical';
  total_oi_zone: 'dormant' | 'low_activity' | 'active' | 'saturated' | 'over_utilized';
  reserve_zone: 'safe' | 'warning' | 'critical';
  
  // 2x2 matrix quadrant
  quadrant: 'ideal' | 'dormant' | 'unilateral_pressure' | 'danger';
  
  // Per-market breakdowns (same structure per market)
  per_market: {
    [symbol: string]: {
      net_oi: number;
      total_oi: number;
      net_oi_ratio: number;
      total_oi_ratio: number;
      skew: number;                  // |long - short| / (long + short)
      volume_to_oi: number;          // volume_24h / total_oi
      quadrant: string;
    }
  };
  
  // Incentive efficiency (computed over chosen window)
  points_efficiency: {
    points_per_volume_million: number;
    points_per_tvl_growth_million: number;
    points_per_active_user: number;
    points_per_retained_d7_user: number;
  };
  moonshot_efficiency: {
    usd_per_volume_million: number;
    usd_per_tvl_growth_million: number;
    usd_per_active_user: number;
    usd_per_retained_d7_user: number;
  };
  
  // Elasticity (linear regression slope over CONFIG.ELASTICITY_WINDOW_WEEKS)
  elasticity: {
    lp_incentive_to_tvl: number;
    trading_incentive_to_volume: number;
    referral_incentive_to_users: number;
  };
  
  overall_health_score: number;  // 0-100
}
```

### Alerts

```typescript
interface Alert {
  id: string;
  severity: 'critical' | 'warning' | 'insight';
  category: 'wlp_health' | 'market' | 'incentive_roi' | 'user_behavior';
  title: string;
  detail: string;
  recommended_action?: string;
  timestamp: string;
}
```

---

## Mock Data — Week 4 Mature Scenario

Seed the app with **30 days of historical daily data** ending at "today" (use current date) representing 4 weeks post-launch, mature traction. Generate realistic, correlated data (TVL growing gradually, volume correlated with OI with some noise, funding rates fluctuating with skew).

**Target end-of-scenario values (today):**

- WLP TVL: **$12,000,000**
- Total OI: **$9,500,000** (total_oi_ratio ≈ 79%, in Active zone)
- Net OI: **$1,400,000 net long** (net_oi_ratio ≈ 11.7%, in Healthy zone)
- Reserve Util: **58%** (safe zone)
- Active traders 24h: **1,850**
- New users 24h: **240**
- D7 retention: **0.38**

**Per-market OI distribution (today):**

| Symbol | OI Long | OI Short | Volume 24h | Funding 8h | Reserve Used |
|---|---|---|---|---|---|
| BTC   | $2,800k | $2,200k | $15,000k | +0.012% | $2,100k |
| ETH   | $1,500k | $1,300k | $9,000k  | +0.008% | $1,250k |
| SOL   | $900k   | $700k   | $5,500k  | +0.015% | $680k |
| SUI   | $600k   | $450k   | $3,800k  | +0.020% | $520k |
| DEEP  | $150k   | $120k   | $900k    | +0.030% | $140k |
| WAL   | $120k   | $90k    | $650k    | +0.028% | $110k |
| NVDAX | $180k   | $100k   | $1,200k  | +0.010% | $120k |
| TSLAX | $100k   | $80k    | $700k    | +0.015% | $70k |

Sanity check: sum of Reserve Used ≈ $4.99M, against WLP $12M → Reserve Util ≈ 41.6%. Adjust individual values so the total comes out to 58% of $12M = $6.96M. (Rebalance the numbers slightly upward in proportion.)

Backfill the prior 29 days with:
- TVL grows from $6M → $12M with daily growth rate ~2% + random ±0.5% noise
- Volume grows roughly in line with TVL but with more day-to-day noise (±15%)
- OI follows volume with lag, ratio stable within healthy-to-elevated range
- **One simulated "stress day" about 10 days ago** where net_oi_ratio spiked to 0.28 then recovered within 2 days — this gives the elasticity regression something to learn from
- All per-market values scale from roughly 50% of their current values on day 1 to current values on day 30, with noise

**Weekly incentive history (last 4 weeks):**

| Week | Points Emission | Moonshot Budget | Points weights (trad/lp/ref/ai/hold) | Moonshot alloc (lp/trad/ref) |
|---|---|---|---|---|
| W1 | 150,000 | $50,000 | 45/25/15/10/5 | 50/35/15 |
| W2 | 150,000 | $55,000 | 40/30/15/10/5 | 55/30/15 |
| W3 | 250,000 | $60,000 | 40/30/15/10/5 | 55/30/15 |
| W4 (current) | 250,000 | $62,700 | 40/30/15/10/5 | 55/30/15 |

---

## Application Structure

### Layout

- **Top bar**: WaterX wordmark (left), tab navigation (center), Reserve Util status pill + date display + "Input" drawer trigger (right)
- **Main content area**: active view
- **Right-side slide-over drawer**: "Manual Input" panel, togglable from top bar — for adjusting DailyInput and WeeklyIncentiveConfig at any time without leaving the view

### Tab Navigation

Five tabs, in this order:

1. **Overview** — daily operational view
2. **WLP Health** — utilization & pool depth deep dive
3. **Incentive ROI** — Points vs Moonshot side-by-side
4. **Per-Market** — drill into each market
5. **Simulator** — what-if modeling

---

## View 1: Overview

### Top row: 4 KPI cards (equal width)

Each card: small uppercase label, large mono value, WoW delta chip, 7-day sparkline.

- **WLP TVL** — `$12.00M` — `+18.2% WoW`
- **24h Volume** — `$36.75M` — `+22.1% WoW`
- **Total OI** — `$9.50M` — `+15.4% WoW`
- **Net OI / WLP** — `11.7%` — zone badge: `● Healthy`

### Top right corner (fixed in top bar, not a card): Reserve Util Status Pill

Small pill format. Displays:
```
● Reserve  58% / 85%  [▓▓▓▓▓▓▓▓░░░░░░] 68% of cap
```
Green when <70% of cap, amber 70-94%, red ≥94% (i.e. raw reserve ≥ 0.80).

### Middle row: Health Overview (2 columns, 50/50)

**Left column — Overall Health Score (large)**:
- Big radial/donut showing score 0-100
- Score is weighted composite: 30% WLP Depth + 25% OI Balance + 20% Incentive Efficiency + 15% User Growth + 10% Volume Quality
- Below the donut: one-sentence status summary generated by the recommendation engine, e.g. *"Pool in ideal zone — maintain current allocation, consider trimming aggregate incentive spend by 5-10% to preserve runway."*

**Right column — Health Radar Chart**:
- 5-axis radar: WLP Depth / OI Balance / Volume Quality / User Growth / Incentive Efficiency
- Each axis 0-100
- Small legend below with each axis's value

### Bottom row: Today's Alerts Feed

Scrollable list, sorted by severity then timestamp. Each alert row:
- Severity icon (🚨 / ⚠️ / 💡 in respective colors)
- Category tag (small uppercase)
- Title (bold)
- Detail line (tertiary color)
- Recommended action (accent cyan, if present)
- Timestamp (tertiary, right-aligned)

For mock data, include 5-7 alerts with variety:
- ⚠️ "DEEP funding rate persistently >0.03% — skew building toward long side" → "Monitor; consider lowering DEEP max leverage if funding stays high 3 more days"
- 💡 "Points → Volume elasticity declined 15% WoW — diminishing returns starting"
- 💡 "Moonshot LP APR boost outperforming Points LP weight on $/TVL growth basis by 3.2×"
- ⚠️ "D7 retention dropped from 0.42 → 0.38 — week-over-week cohort decay"
- 💡 "NVDAX volume/OI ratio at 6.7× — unusually high turnover, validate it's not wash trading"
- 💡 "Net OI trending upward: 8.2% → 11.7% over past 5 days — watch for elevated zone crossover"

---

## View 2: WLP Health

### Top: Three primary metric cards (equal width)

Large mono values with zone badges and brief explanation underneath each.

1. **Net OI / WLP**: `11.7%` / `● Healthy` / "LP directional risk — drives whether to boost LP incentives"
2. **Total OI / WLP**: `79.2%` / `● Active` / "Pool activity — drives whether to boost trading incentives"
3. **Reserve Util**: `58%` / `● Safe` / "Hard constraint — distance to Reserve Factor cap (85%)"

### Middle: 2×2 Decision Matrix (the hero chart)

Scatter plot, full-width, ~420px tall:
- **X-axis**: Net OI / WLP (0% → 50%)
- **Y-axis**: Total OI / WLP (0% → 200%)
- **Quadrant background shading** (subtle, using semantic colors at low opacity ~10%):
  - Top-left (low risk, high activity): green tint — IDEAL
  - Top-right (high risk, high activity): red tint — DANGER
  - Bottom-left (low risk, low activity): blue tint — DORMANT
  - Bottom-right (high risk, low activity): orange tint — UNILATERAL PRESSURE
- **Quadrant dividers**: vertical line at net_oi_ratio=0.15, horizontal at total_oi_ratio=0.70, both dashed white 30% opacity
- **Quadrant labels**: in each quadrant corner, small uppercase label (IDEAL / DANGER / DORMANT / UNILATERAL PRESSURE) in text-tertiary
- **Data points**:
  - One **large point** for aggregate pool (diameter ~16px, cyan, with cyan ring)
  - One small point per market, diameter proportional to that market's share of total OI (min 4px, max 12px)
  - Point color = market's individual quadrant color
  - On hover: tooltip with market symbol, net OI $, total OI $, both ratios, which quadrant

### Bottom: Time series (full width, ~320px tall)

Dual-axis line chart, 30 days:
- Left axis (0-50%): Net OI / WLP (cyan line)
- Right axis (0-200%): Total OI / WLP (orange line)
- Third overlay line (dashed, green to red gradient by value): Reserve Util (uses left axis scaled 0-100%)
- Horizontal reference line at Reserve Factor 0.85 (red, labeled "RF cap")
- Zone bands shown as subtle horizontal colored strips on left axis for Net OI zones

Time range selector above chart: 7d / 30d / All (default 30d)

---

## View 3: Incentive ROI

Split-column layout: **left = Points Program (purple accent), right = Moonshot Incentive (orange accent).**

### Top row: Budget & Emission (side by side)

Each column:
- Period selector (current week / last week / last 4 weeks avg)
- Total emission/budget (large mono)
- Per-behavior-category breakdown as horizontal bar chart with values labeled
- Points: bars for trading_volume / wlp_lp / referral / ai_copilot_usage / holding_lock
- Moonshot: bars for lp_apr_boost / trading_rebate / referral_bonus

### Middle row: Efficiency Metrics (side by side)

Each column shows 4 metrics in its native units:

**Points column (raw points):**
- Points per $1M Volume
- Points per $1M TVL growth
- Points per Active User
- Points per Retained D7 User

**Moonshot column (USD):**
- $ per $1M Volume
- $ per $1M TVL growth
- $ per Active User
- $ per Retained D7 User

Under each metric, show WoW delta arrow (green ↓ means cost went down = more efficient).

**Important banner above this row**: `Points and USD shown in native units. Do not directly compare magnitudes across sources — compare WoW trends and per-category proportions.`

### Bottom row: Decision Matrix (full-width, spanning both columns)

2D scatter showing **elasticity × deviation**:
- **X-axis**: Elasticity coefficient (how much $1 of incentive produces Δ behavior, from 4-week regression)
- **Y-axis**: Current deviation from target, in σ (standardized score)
- Each behavior category is a point (Trading Volume, WLP LP, Referral, AI Copilot, Holding Lock)
- Point **shape** distinguishes source: ◆ = Points, ● = Moonshot
- So up to 10 points total (5 categories × 2 sources)
- **Top-right quadrant highlighted subtle green**: "BOOST THIS WEEK"
- **Top-left**: "Deviation exists but incentive doesn't move it — investigate root cause"
- **Bottom-right**: "Efficient but not needed — trim if budget constrained"
- **Bottom-left**: "Inactive — safe to deprioritize"

Below the matrix, generate the recommendation block:

```
┌─ THIS WEEK'S RECOMMENDATIONS ────────────────────────┐
│                                                       │
│ ▲ BOOST: WLP LP (Moonshot)                           │
│   Elasticity 1.82× (high), deviation +1.4σ           │
│   Rationale: Net OI/WLP trending up 11.7% → 14.1%    │
│   over 2 weeks. Moonshot LP APR boost has 2.3× the   │
│   TVL elasticity of Points LP weight.                │
│                                                       │
│ ▼ TRIM: Trading Volume (Points)                      │
│   Elasticity 0.45× (declining), deviation -0.2σ      │
│   Rationale: Volume already in target range, Points  │
│   → Volume elasticity down 35% over 4 weeks.         │
│   Diminishing returns.                               │
│                                                       │
│ ● HOLD: Referral, AI Copilot, Holding Lock           │
│                                                       │
└───────────────────────────────────────────────────────┘
```

---

## View 4: Per-Market

### Top: Market selector tabs (horizontal, scrollable if needed)

BTC / ETH / SOL / SUI / DEEP / WAL / NVDAX / TSLAX — each tab shows the symbol, current OI in small mono text below, and a tiny health dot matching its quadrant color.

### Once a market is selected, show a 2x2 grid of panels:

**Top-left: OI & Volume time series**
- Dual axis: total OI (area chart, cyan) + Volume (bars, amber) over 30 days

**Top-right: Long/Short Breakdown**
- Stacked area chart of OI Long (green) vs OI Short (red, stacked going down from zero) over 30 days
- Current skew shown as big mono number above chart

**Bottom-left: Funding Rate**
- Line chart of 8h funding rate over 30 days
- Zero line highlighted
- Annotate peaks >0.025% with small warning markers
- Y-axis in % with 3 decimals

**Bottom-right: Incentive Attractiveness**
- Horizontal bar chart comparing all markets: "Volume generated per unit of trading incentive allocated to that market"
- Current market's bar highlighted/colored distinctively
- Caption: "Relative efficiency of Points+Moonshot incentive spend across markets this week"

---

## View 5: Simulator

**Left column (40% width): Input Panel**

Three scenario quick-load buttons at top:
- **Day 1 Launch** (WLP $2M, low volume, W1 emission schedule)
- **Week 4 Mature** (default current state)
- **Stress Test** (WLP drops 50%, volume 2×, net long skew)

Below, all inputs controllable:
- **WLP TVL**: slider (range = current value ± 50%) + number input
- **Per-market volume**: 8 sliders (one per market)
- **Per-market OI Long + OI Short**: 16 sliders (so user controls implied net OI)
- **Points emission total**: slider + number input
- **Points weights**: 5 sliders, constrained to sum to 100% — when one changes, auto-rebalance others proportionally
- **Moonshot total budget**: slider + number input
- **Moonshot allocation**: 3 sliders, constrained to sum to 100%
- **PnL loss compensation rate**: slider 0-100%

Each input shows current value | new value side-by-side with a thin arrow between.

**Right column (60% width): Instant Preview**

Renders a condensed version of WLP Health + ROI recommendation block, computed from simulator inputs, with side-by-side deltas shown:

- **Top**: Three primary metric cards, each showing `current → simulated` with colored arrow
- **Middle**: The 2×2 matrix, with the aggregate dot at current position (faded) AND at simulated position (full color), connected by an arrow
- **Below matrix**: Simulated health score donut (current → simulated)
- **Bottom**: Regenerated recommendations block based on simulated state

---

## Recommendation Engine Logic

Implement as pure functions in `lib/engine/`.

### Quadrant classifier

```typescript
function classifyQuadrant(net_oi_ratio: number, total_oi_ratio: number): Quadrant {
  const riskHigh = net_oi_ratio > CONFIG.MATRIX_DIVIDERS.net_oi_ratio;
  const activityHigh = total_oi_ratio > CONFIG.MATRIX_DIVIDERS.total_oi_ratio;
  if (!riskHigh && activityHigh) return 'ideal';
  if (!riskHigh && !activityHigh) return 'dormant';
  if (riskHigh && !activityHigh) return 'unilateral_pressure';
  return 'danger';
}
```

### Base recommendation by quadrant + reserve override

```typescript
function baseRecommendation(quadrant: Quadrant, reserve_util: number) {
  // Hard override — reserve is a safety constraint
  if (reserve_util >= CONFIG.RESERVE_FACTOR_MIN) return {
    severity: 'critical',
    summary: 'Reserve near Reserve Factor cap — emergency LP incentive boost, pause all OI-increasing rewards',
    boost: ['wlp_lp'],
    trim: ['trading_volume'],
    hold: ['referral', 'ai_copilot_usage', 'holding_lock'],
  };
  
  switch (quadrant) {
    case 'ideal':
      return {
        severity: 'positive',
        summary: 'Pool in ideal zone — maintain allocation, consider trimming aggregate incentive by 5-10% to preserve runway',
        boost: [],
        trim: ['trading_volume', 'wlp_lp'],
        hold: ['referral', 'ai_copilot_usage', 'holding_lock'],
      };
    case 'dormant':
      return {
        severity: 'warning',
        summary: 'Pool under-utilized — boost trading incentives to attract OI, LP is already sufficient',
        boost: ['trading_volume', 'referral', 'ai_copilot_usage'],
        trim: ['wlp_lp'],
        hold: ['holding_lock'],
      };
    case 'unilateral_pressure':
      return {
        severity: 'warning',
        summary: 'Few large directional positions pressuring LP — boost LP incentives, review max leverage',
        boost: ['wlp_lp'],
        trim: [],
        hold: ['trading_volume', 'referral', 'ai_copilot_usage', 'holding_lock'],
      };
    case 'danger':
      return {
        severity: 'critical',
        summary: 'Unilateral market + high activity — urgent LP boost, pause trading boosts, consider lowering leverage',
        boost: ['wlp_lp'],
        trim: ['trading_volume'],
        hold: ['referral', 'ai_copilot_usage', 'holding_lock'],
      };
  }
}
```

### Elasticity computation

```typescript
// Linear regression over CONFIG.ELASTICITY_WINDOW_WEEKS weeks:
// x = weekly incentive spend for that category
// y = weekly change in the target metric (TVL growth for lp, volume for trading, new users for referral)
// Return the slope.
function computeElasticity(weeklyHistory, category): number {
  // simple OLS: slope = Σ((x - x̄)(y - ȳ)) / Σ((x - x̄)²)
}
```

### Source preference (Points vs Moonshot for same category)

Between Points and Moonshot for the same category (e.g. LP), prefer whichever has higher elasticity in the recommendation output. This is why the decision matrix uses different shapes — to visualize both sources.

### Deviation score

Z-score of current metric vs trailing 4-week mean and stddev. Used for the ROI decision matrix Y-axis.

```typescript
function zScore(currentValue, history): number {
  const mean = average(history);
  const stddev = standardDeviation(history);
  return stddev === 0 ? 0 : (currentValue - mean) / stddev;
}
```

### Refinement layer

After base recommendation, apply:
- For each category in `boost`: if elasticity is declining WoW (compare this week's regression to last week's), add a caveat "elasticity declining, consider alternative approach"
- For each category in `trim`: if elasticity is still rising, add caveat "elasticity still positive, trim gradually"

---

## Alert Generation Rules

Run on every data update in `lib/engine/alerts.ts`. Generate alerts for:

**Critical**:
- Reserve util ≥ 0.80
- Net OI/WLP ≥ 0.40 (critical zone)
- Any single market's reserve_used > 50% of that market's OI (meaning that market is close to its individual Reserve Factor)
- D7 retention dropped ≥ 20% WoW

**Warning**:
- Net OI/WLP in elevated zone (0.15-0.25) for 3+ consecutive days
- Any market funding rate > 0.025% for 3+ consecutive days
- WoW TVL drop ≥ 15%
- WoW volume drop ≥ 30%
- Points → Volume or Moonshot → TVL elasticity dropped > 25% WoW

**Insight**:
- Points vs Moonshot elasticity gap > 2× for same category
- Any market volume/OI ratio > 5× (potential wash trading flag)
- New user cost-per-acquisition jumped > 50% WoW
- Health score shifted between zones

---

## File Structure

```
app/
  layout.tsx
  page.tsx                      # tab host, reads active tab from Zustand
  globals.css                   # Tailwind directives + CSS variables
components/
  layout/
    TopBar.tsx
    TabNav.tsx
    InputDrawer.tsx
  shared/
    KpiCard.tsx
    ZoneBadge.tsx
    Sparkline.tsx
    DataPanel.tsx               # bordered panel with header
    ReserveUtilPill.tsx
    MetricLabel.tsx             # small uppercase label component
    DeltaChip.tsx               # WoW delta display
  views/
    OverviewView.tsx
    WlpHealthView.tsx
    IncentiveRoiView.tsx
    PerMarketView.tsx
    SimulatorView.tsx
  charts/
    DecisionMatrix.tsx          # the 2x2 scatter
    HealthRadar.tsx
    DualAxisTimeSeries.tsx
    ElasticityMatrix.tsx
lib/
  config.ts                     # CONFIG constant
  types.ts                      # all TypeScript interfaces
  store.ts                      # Zustand store
  mock/
    generator.ts                # seeds 30 days of data
    week4-scenario.ts
    day1-scenario.ts
    stress-scenario.ts
  engine/
    metrics.ts                  # derive all metrics from inputs
    zones.ts                    # classify into zones
    elasticity.ts               # regression
    recommendations.ts          # recommendation engine
    alerts.ts                   # alert generation
    health-score.ts
  utils/
    format.ts                   # formatUsdCompact, formatPct, formatNumber
    colors.ts                   # getZoneColor, getQuadrantColor
```

---

## Implementation Order (DO IT IN THIS SEQUENCE)

Build foundation first. No shortcuts — the engine logic is the hardest part and everything depends on it.

1. **Set up Next.js + Tailwind + fonts + color tokens** (tailwind.config with CSS variables, global styles, JetBrains Mono loaded via next/font/google)
2. **Build `lib/config.ts` and `lib/types.ts`**
3. **Build `lib/mock/generator.ts`** — generate 30-day history converging to the Week 4 scenario end-state
4. **Build `lib/engine/`** — pure functions, write with basic unit-testability in mind
5. **Build `lib/store.ts`** — Zustand store wrapping mock data, with setters for manual inputs and scenario loaders
6. **Build shared components** (KpiCard, ZoneBadge, DataPanel, ReserveUtilPill, etc.)
7. **Build TopBar and TabNav layout**
8. **Build Overview view**
9. **Build WLP Health view** (including the 2×2 decision matrix)
10. **Build Incentive ROI view**
11. **Build Per-Market view**
12. **Build Simulator view** (heavy input panel + live preview)
13. **Build Input Drawer** (manual input for everything on the current day)
14. **Polish**: loading states, empty states, hover tooltips across all charts

---

## Specific Implementation Notes

- **Number formatting**: always use `formatUsdCompact` helper that returns `$1.2M`, `$450K`, `$12.4B`. Only exception is in input fields where raw numbers are needed.
- **All charts**: remove default gridlines, use thin 1px stroke in `border-subtle` color for axes. Tooltips should be dark panels matching the terminal aesthetic — `bg-[#11161d] border border-[#374151] text-gray-200`.
- **Percentage display**: 1 decimal place for ratios (e.g. `11.7%`), 3 decimals for funding rates (e.g. `0.012%`)
- **Dates**: relative ("2h ago", "3d ago") in alert feeds, absolute (YYYY-MM-DD) in data tables and axes
- **Slider constraints**: Points weight sliders must sum to 100% — auto-rebalance other sliders proportionally when one changes. Same for Moonshot allocations.
- **Persistence**: Zustand `persist` middleware, key the store with version `v1` so future schema changes can migrate cleanly.
- **No authentication, no backend, no real API calls** — this is a pure client-side mock tool.
- **Accessibility**: keyboard-focusable, reasonable contrast, but don't over-engineer — this is 2 internal users.

---

## Acceptance Criteria

The dashboard is done when:

1. Loading the app shows Overview with the Week 4 scenario data, Reserve pill in top-right, full alert feed populated
2. Clicking each tab switches views without page reload
3. Opening the Input drawer lets me change today's WLP TVL and any per-market value, and see all derived metrics + the 2×2 matrix + recommendations update in real time
4. The 2×2 matrix on WLP Health shows aggregate pool + 8 market dots, colored by their quadrant, sized by OI share, hoverable with tooltips
5. The Incentive ROI view shows Points (purple) and Moonshot (orange) side-by-side with matching layout but different units, and generates a boost/trim/hold recommendation block based on current state
6. The Simulator lets me adjust any input and see the recommendation block regenerate in real time, with scenario preset buttons that instantly reshape the inputs
7. All numerical data is rendered in JetBrains Mono monospace with tabular-nums
8. All five status zones (blue/green/yellow/orange/red) are used consistently across all views
9. Persisting state: refreshing the page keeps any manual input changes I made

---

**Start with step 1 of the implementation order. Don't try to build everything at once — build the foundation (config, types, mock generator, engine, store) solid before touching components. When you finish a step, verify it works before moving to the next.**
