// ==========================================
// PIVOT POINTS CALCULATIONS
// ==========================================

import type {
  OHLCData,
  ClassicPivotPoints,
  CamarillaPivotPoints,
  CPRPivotPoints,
  AllPivotPoints,
} from '../types/copilot';

/**
 * Calculate Classic (Floor) Pivot Points
 * 
 * PP = (High + Low + Close) / 3
 * R1 = 2 * PP - Low
 * R2 = PP + (High - Low)
 * R3 = High + 2 * (PP - Low)
 * S1 = 2 * PP - High
 * S2 = PP - (High - Low)
 * S3 = Low - 2 * (High - PP)
 */
export function calculateClassicPivots(
  high: number,
  low: number,
  close: number
): ClassicPivotPoints {
  const pp = (high + low + close) / 3;
  const range = high - low;
  
  return {
    pp: roundPrice(pp),
    r1: roundPrice(2 * pp - low),
    r2: roundPrice(pp + range),
    r3: roundPrice(high + 2 * (pp - low)),
    s1: roundPrice(2 * pp - high),
    s2: roundPrice(pp - range),
    s3: roundPrice(low - 2 * (high - pp)),
  };
}

/**
 * Calculate Camarilla Pivot Points
 * 
 * Used primarily for intraday trading
 * R4 = Close + (High - Low) * 1.1 / 2
 * R3 = Close + (High - Low) * 1.1 / 4
 * R2 = Close + (High - Low) * 1.1 / 6
 * R1 = Close + (High - Low) * 1.1 / 12
 * S1 = Close - (High - Low) * 1.1 / 12
 * S2 = Close - (High - Low) * 1.1 / 6
 * S3 = Close - (High - Low) * 1.1 / 4
 * S4 = Close - (High - Low) * 1.1 / 2
 * 
 * Trading Strategy:
 * - R3/S3: Primary reversal levels (look for bounce/rejection)
 * - R4/S4: Breakout levels (trade with trend if broken)
 */
export function calculateCamarillaPivots(
  high: number,
  low: number,
  close: number
): CamarillaPivotPoints {
  const range = high - low;
  const multiplier = 1.1;
  
  return {
    r4: roundPrice(close + range * multiplier / 2),
    r3: roundPrice(close + range * multiplier / 4),
    r2: roundPrice(close + range * multiplier / 6),
    r1: roundPrice(close + range * multiplier / 12),
    s1: roundPrice(close - range * multiplier / 12),
    s2: roundPrice(close - range * multiplier / 6),
    s3: roundPrice(close - range * multiplier / 4),
    s4: roundPrice(close - range * multiplier / 2),
  };
}

/**
 * Calculate CPR (Central Pivot Range)
 * 
 * Pivot = (High + Low + Close) / 3
 * BC (Bottom Central) = (High + Low) / 2
 * TC (Top Central) = (Pivot - BC) + Pivot
 * 
 * Trading Strategy:
 * - Narrow CPR: Expect trending day, look for breakout trades
 * - Wide CPR: Expect range-bound day, look for reversal trades
 * - Price above TC: Bullish bias
 * - Price below BC: Bearish bias
 * - Price within CPR: No trade zone (wait for breakout)
 */
export function calculateCPR(
  high: number,
  low: number,
  close: number
): CPRPivotPoints {
  const pivot = (high + low + close) / 3;
  const bc = (high + low) / 2;
  const tc = (pivot - bc) + pivot;
  
  // Calculate CPR width as percentage of price
  const width = ((tc - bc) / close) * 100;
  
  // Narrow CPR is typically < 0.5% of price (varies by instrument)
  const isNarrow = width < 0.5;
  
  return {
    pivot: roundPrice(pivot),
    bc: roundPrice(bc),
    tc: roundPrice(tc),
    width: roundPercent(width),
    isNarrow,
  };
}

/**
 * Calculate all pivot point types at once
 */
export function calculateAllPivotPoints(
  high: number,
  low: number,
  close: number
): AllPivotPoints {
  return {
    classic: calculateClassicPivots(high, low, close),
    camarilla: calculateCamarillaPivots(high, low, close),
    cpr: calculateCPR(high, low, close),
  };
}

/**
 * Calculate pivot points from previous day's OHLC data
 */
export function calculatePivotPointsFromCandle(candle: OHLCData): AllPivotPoints {
  return calculateAllPivotPoints(candle.high, candle.low, candle.close);
}

/**
 * Get previous day's candle from data array
 * Assumes data is sorted chronologically (oldest first)
 */
export function getPreviousDayCandle(dailyData: OHLCData[]): OHLCData | null {
  if (dailyData.length < 2) return null;
  return dailyData[dailyData.length - 2];
}

/**
 * Get current day's OHLC from intraday data
 * Used to track today's high/low/open
 */
export function getCurrentDayOHLC(intradayData: OHLCData[]): {
  open: number;
  high: number;
  low: number;
  close: number;
} | null {
  if (intradayData.length === 0) return null;
  
  let high = -Infinity;
  let low = Infinity;
  const open = intradayData[0].open;
  const close = intradayData[intradayData.length - 1].close;
  
  for (const candle of intradayData) {
    if (candle.high > high) high = candle.high;
    if (candle.low < low) low = candle.low;
  }
  
  return { open, high, low, close };
}

/**
 * Determine where price is relative to pivot levels
 */
export function getPriceRelativeToPivots(
  price: number,
  pivots: ClassicPivotPoints
): {
  nearestSupport: { level: string; price: number; distance: number };
  nearestResistance: { level: string; price: number; distance: number };
  position: string;
} {
  const levels = [
    { level: 'S3', price: pivots.s3 },
    { level: 'S2', price: pivots.s2 },
    { level: 'S1', price: pivots.s1 },
    { level: 'PP', price: pivots.pp },
    { level: 'R1', price: pivots.r1 },
    { level: 'R2', price: pivots.r2 },
    { level: 'R3', price: pivots.r3 },
  ];
  
  let nearestSupport = levels[0];
  let nearestResistance = levels[levels.length - 1];
  let position = 'Above R3';
  
  for (let i = 0; i < levels.length; i++) {
    if (price < levels[i].price) {
      nearestResistance = levels[i];
      nearestSupport = i > 0 ? levels[i - 1] : levels[0];
      position = i === 0 
        ? 'Below S3'
        : `Between ${levels[i - 1].level} and ${levels[i].level}`;
      break;
    }
  }
  
  return {
    nearestSupport: {
      level: nearestSupport.level,
      price: nearestSupport.price,
      distance: roundPercent(((price - nearestSupport.price) / price) * 100),
    },
    nearestResistance: {
      level: nearestResistance.level,
      price: nearestResistance.price,
      distance: roundPercent(((nearestResistance.price - price) / price) * 100),
    },
    position,
  };
}

/**
 * Get price position relative to CPR
 */
export function getPriceRelativeToCPR(
  price: number,
  cpr: CPRPivotPoints
): 'above_tc' | 'within_cpr' | 'below_bc' {
  if (price > cpr.tc) return 'above_tc';
  if (price < cpr.bc) return 'below_bc';
  return 'within_cpr';
}

// ===== HELPER FUNCTIONS =====

function roundPrice(price: number): number {
  // Round to 2 decimal places
  return Math.round(price * 100) / 100;
}

function roundPercent(percent: number): number {
  // Round percentage to 2 decimal places
  return Math.round(percent * 100) / 100;
}
