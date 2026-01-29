// ==========================================
// TREND ANALYSIS UTILITIES
// ==========================================

import type {
  OHLCData,
  TrendAnalysis,
  TrendDirection,
  PricePosition,
  EMAAlignment,
} from '../types/copilot';
import { getCurrentEMA, getCurrentSMA, getCurrentVWAP, getCurrentADX } from './indicators';

/**
 * Analyze overall trend from multiple perspectives
 */
export function analyzeTrend(candles: OHLCData[]): TrendAnalysis {
  if (candles.length < 50) {
    return getDefaultTrendAnalysis();
  }
  
  const currentPrice = candles[candles.length - 1].close;
  
  // Get EMA values
  const ema9 = getCurrentEMA(candles, 9);
  const ema20 = getCurrentEMA(candles, 20);
  const ema50 = getCurrentEMA(candles, 50);
  const sma200 = getCurrentSMA(candles, 200);
  
  // Get VWAP (use only today's data for intraday)
  const vwapResult = getCurrentVWAP(candles);
  const vwap = vwapResult?.vwap ?? currentPrice;
  
  // Get ADX for trend strength
  const adx = getCurrentADX(candles) ?? 20;
  
  // Analyze short-term trend (EMA 9 vs 20)
  const shortTermTrend = analyzeShortTermTrend(ema9, ema20, currentPrice);
  
  // Analyze medium-term trend (EMA 20 vs 50)
  const mediumTermTrend = analyzeMediumTermTrend(ema20, ema50, currentPrice);
  
  // Analyze long-term trend (price vs SMA 200)
  const longTermTrend = analyzeLongTermTrend(sma200, currentPrice);
  
  // Analyze price positions
  const priceVsVwap = getPricePosition(currentPrice, vwap);
  const priceVsEma20 = getPricePosition(currentPrice, ema20 ?? currentPrice);
  const priceVsEma50 = getPricePosition(currentPrice, ema50 ?? currentPrice);
  
  // Analyze swing structure
  const swingAnalysis = analyzeSwingStructure(candles);
  
  // Analyze EMA alignment
  const emaAlignment = analyzeEMAAlignment(ema9, ema20, ema50);
  
  return {
    shortTermTrend,
    mediumTermTrend,
    longTermTrend,
    priceVsVwap,
    priceVsEma20,
    priceVsEma50,
    higherHighs: swingAnalysis.higherHighs,
    higherLows: swingAnalysis.higherLows,
    lowerHighs: swingAnalysis.lowerHighs,
    lowerLows: swingAnalysis.lowerLows,
    emaAlignment,
    trendStrength: Math.round(adx),
  };
}

/**
 * Analyze short-term trend using EMA 9 and 20
 */
function analyzeShortTermTrend(
  ema9: number | null,
  ema20: number | null,
  currentPrice: number
): TrendDirection {
  if (ema9 === null || ema20 === null) return 'sideways';
  
  // Strong bullish: price > EMA 9 > EMA 20
  if (currentPrice > ema9 && ema9 > ema20) return 'bullish';
  
  // Strong bearish: price < EMA 9 < EMA 20
  if (currentPrice < ema9 && ema9 < ema20) return 'bearish';
  
  // Check for trend change
  const emaDiff = ((ema9 - ema20) / ema20) * 100;
  if (Math.abs(emaDiff) < 0.2) return 'sideways'; // EMAs too close
  
  return ema9 > ema20 ? 'bullish' : 'bearish';
}

/**
 * Analyze medium-term trend using EMA 20 and 50
 */
function analyzeMediumTermTrend(
  ema20: number | null,
  ema50: number | null,
  currentPrice: number
): TrendDirection {
  if (ema20 === null || ema50 === null) return 'sideways';
  
  if (currentPrice > ema20 && ema20 > ema50) return 'bullish';
  if (currentPrice < ema20 && ema20 < ema50) return 'bearish';
  
  const emaDiff = ((ema20 - ema50) / ema50) * 100;
  if (Math.abs(emaDiff) < 0.5) return 'sideways';
  
  return ema20 > ema50 ? 'bullish' : 'bearish';
}

/**
 * Analyze long-term trend using SMA 200
 */
function analyzeLongTermTrend(
  sma200: number | null,
  currentPrice: number
): TrendDirection {
  if (sma200 === null) return 'sideways';
  
  const priceDiff = ((currentPrice - sma200) / sma200) * 100;
  
  if (priceDiff > 2) return 'bullish';
  if (priceDiff < -2) return 'bearish';
  return 'sideways';
}

/**
 * Get price position relative to a level
 */
function getPricePosition(price: number, level: number): PricePosition {
  const diff = ((price - level) / level) * 100;
  
  if (diff > 0.1) return 'above';
  if (diff < -0.1) return 'below';
  return 'at';
}

/**
 * Analyze EMA alignment for trend strength
 */
function analyzeEMAAlignment(
  ema9: number | null,
  ema20: number | null,
  ema50: number | null
): EMAAlignment {
  if (ema9 === null || ema20 === null || ema50 === null) return 'mixed';
  
  // Perfect bullish alignment: EMA 9 > EMA 20 > EMA 50
  if (ema9 > ema20 && ema20 > ema50) return 'bullish';
  
  // Perfect bearish alignment: EMA 9 < EMA 20 < EMA 50
  if (ema9 < ema20 && ema20 < ema50) return 'bearish';
  
  return 'mixed';
}

/**
 * Analyze swing structure (higher highs/lows, lower highs/lows)
 */
function analyzeSwingStructure(
  candles: OHLCData[],
  lookback: number = 20
): {
  higherHighs: boolean;
  higherLows: boolean;
  lowerHighs: boolean;
  lowerLows: boolean;
} {
  if (candles.length < lookback) {
    return {
      higherHighs: false,
      higherLows: false,
      lowerHighs: false,
      lowerLows: false,
    };
  }
  
  const recent = candles.slice(-lookback);
  const swingHighs = findSwingHighs(recent);
  const swingLows = findSwingLows(recent);
  
  // Need at least 2 swing points to compare
  const higherHighs = swingHighs.length >= 2 && 
    swingHighs[swingHighs.length - 1] > swingHighs[swingHighs.length - 2];
  
  const lowerHighs = swingHighs.length >= 2 && 
    swingHighs[swingHighs.length - 1] < swingHighs[swingHighs.length - 2];
  
  const higherLows = swingLows.length >= 2 && 
    swingLows[swingLows.length - 1] > swingLows[swingLows.length - 2];
  
  const lowerLows = swingLows.length >= 2 && 
    swingLows[swingLows.length - 1] < swingLows[swingLows.length - 2];
  
  return { higherHighs, higherLows, lowerHighs, lowerLows };
}

/**
 * Find swing highs (local maxima)
 */
function findSwingHighs(candles: OHLCData[], strength: number = 2): number[] {
  const swingHighs: number[] = [];
  
  for (let i = strength; i < candles.length - strength; i++) {
    let isSwingHigh = true;
    
    for (let j = 1; j <= strength; j++) {
      if (candles[i].high <= candles[i - j].high || 
          candles[i].high <= candles[i + j].high) {
        isSwingHigh = false;
        break;
      }
    }
    
    if (isSwingHigh) {
      swingHighs.push(candles[i].high);
    }
  }
  
  return swingHighs;
}

/**
 * Find swing lows (local minima)
 */
function findSwingLows(candles: OHLCData[], strength: number = 2): number[] {
  const swingLows: number[] = [];
  
  for (let i = strength; i < candles.length - strength; i++) {
    let isSwingLow = true;
    
    for (let j = 1; j <= strength; j++) {
      if (candles[i].low >= candles[i - j].low || 
          candles[i].low >= candles[i + j].low) {
        isSwingLow = false;
        break;
      }
    }
    
    if (isSwingLow) {
      swingLows.push(candles[i].low);
    }
  }
  
  return swingLows;
}

/**
 * Detect trend reversal signals
 */
export function detectTrendReversal(
  candles: OHLCData[]
): {
  isReversal: boolean;
  type: 'bullish_reversal' | 'bearish_reversal' | 'none';
  signals: string[];
} {
  if (candles.length < 50) {
    return { isReversal: false, type: 'none', signals: [] };
  }
  
  const trendAnalysis = analyzeTrend(candles);
  const signals: string[] = [];
  
  // Bullish reversal signals
  if (trendAnalysis.mediumTermTrend === 'bearish') {
    if (trendAnalysis.shortTermTrend === 'bullish') {
      signals.push('Short-term trend turning bullish');
    }
    if (trendAnalysis.higherLows) {
      signals.push('Higher lows forming');
    }
    if (trendAnalysis.priceVsEma20 === 'above') {
      signals.push('Price crossed above EMA 20');
    }
  }
  
  // Bearish reversal signals
  if (trendAnalysis.mediumTermTrend === 'bullish') {
    if (trendAnalysis.shortTermTrend === 'bearish') {
      signals.push('Short-term trend turning bearish');
    }
    if (trendAnalysis.lowerHighs) {
      signals.push('Lower highs forming');
    }
    if (trendAnalysis.priceVsEma20 === 'below') {
      signals.push('Price crossed below EMA 20');
    }
  }
  
  const bullishSignals = signals.filter(s => 
    s.includes('bullish') || s.includes('Higher') || s.includes('above')
  ).length;
  
  const bearishSignals = signals.filter(s => 
    s.includes('bearish') || s.includes('Lower') || s.includes('below')
  ).length;
  
  if (bullishSignals >= 2) {
    return { isReversal: true, type: 'bullish_reversal', signals };
  }
  
  if (bearishSignals >= 2) {
    return { isReversal: true, type: 'bearish_reversal', signals };
  }
  
  return { isReversal: false, type: 'none', signals };
}

/**
 * Calculate trend strength based on multiple factors
 */
export function calculateTrendStrength(candles: OHLCData[]): {
  strength: number; // 0-100
  description: string;
} {
  if (candles.length < 50) {
    return { strength: 50, description: 'Insufficient data' };
  }
  
  const trendAnalysis = analyzeTrend(candles);
  let score = 50; // Start neutral
  
  // ADX contribution (0-30 points)
  if (trendAnalysis.trendStrength > 40) score += 30;
  else if (trendAnalysis.trendStrength > 25) score += 15;
  else score -= 10;
  
  // EMA alignment (0-20 points)
  if (trendAnalysis.emaAlignment === 'bullish' || trendAnalysis.emaAlignment === 'bearish') {
    score += 20;
  }
  
  // Trend consistency (0-20 points)
  const trendsAligned = 
    (trendAnalysis.shortTermTrend === trendAnalysis.mediumTermTrend) &&
    (trendAnalysis.mediumTermTrend === trendAnalysis.longTermTrend);
  if (trendsAligned && trendAnalysis.shortTermTrend !== 'sideways') {
    score += 20;
  }
  
  // Swing structure (0-10 points)
  if (trendAnalysis.higherHighs && trendAnalysis.higherLows) score += 10;
  else if (trendAnalysis.lowerHighs && trendAnalysis.lowerLows) score += 10;
  
  // Cap score between 0-100
  score = Math.max(0, Math.min(100, score));
  
  let description: string;
  if (score >= 80) description = 'Very strong trend';
  else if (score >= 60) description = 'Moderate trend';
  else if (score >= 40) description = 'Weak/Developing trend';
  else description = 'No clear trend / Choppy';
  
  return { strength: score, description };
}

/**
 * Get default trend analysis for insufficient data
 */
function getDefaultTrendAnalysis(): TrendAnalysis {
  return {
    shortTermTrend: 'sideways',
    mediumTermTrend: 'sideways',
    longTermTrend: 'sideways',
    priceVsVwap: 'at',
    priceVsEma20: 'at',
    priceVsEma50: 'at',
    higherHighs: false,
    higherLows: false,
    lowerHighs: false,
    lowerLows: false,
    emaAlignment: 'mixed',
    trendStrength: 0,
  };
}
