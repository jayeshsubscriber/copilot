// ==========================================
// VOLUME ANALYSIS UTILITIES
// ==========================================

import type { OHLCData, VolumeAnalysis } from '../types/copilot';

/**
 * Calculate volume analysis metrics
 * 
 * @param candles - OHLCV data array
 * @param averagePeriod - Period for calculating average volume (default: 20)
 */
export function analyzeVolume(
  candles: OHLCData[],
  averagePeriod: number = 20
): VolumeAnalysis {
  if (candles.length === 0) {
    return {
      currentVolume: 0,
      averageVolume: 0,
      volumeRatio: 0,
      isVolumeSpike: false,
      volumeTrend: 'stable',
      volumePercentile: 50,
    };
  }
  
  const currentVolume = candles[candles.length - 1].volume;
  
  // Calculate average volume
  const recentCandles = candles.slice(-averagePeriod);
  const averageVolume = recentCandles.reduce((sum, c) => sum + c.volume, 0) / recentCandles.length;
  
  // Calculate volume ratio
  const volumeRatio = averageVolume > 0 ? currentVolume / averageVolume : 1;
  
  // Determine if volume spike (>2x average)
  const isVolumeSpike = volumeRatio > 2;
  
  // Calculate volume trend
  const volumeTrend = calculateVolumeTrend(candles, 5);
  
  // Calculate volume percentile
  const volumePercentile = calculateVolumePercentile(candles, currentVolume, averagePeriod);
  
  return {
    currentVolume: Math.round(currentVolume),
    averageVolume: Math.round(averageVolume),
    volumeRatio: roundToTwo(volumeRatio),
    isVolumeSpike,
    volumeTrend,
    volumePercentile: Math.round(volumePercentile),
  };
}

/**
 * Calculate volume trend over recent candles
 */
function calculateVolumeTrend(
  candles: OHLCData[],
  lookback: number = 5
): 'increasing' | 'decreasing' | 'stable' {
  if (candles.length < lookback) return 'stable';
  
  const recent = candles.slice(-lookback);
  
  // Calculate average of first half vs second half
  const midpoint = Math.floor(lookback / 2);
  const firstHalf = recent.slice(0, midpoint);
  const secondHalf = recent.slice(midpoint);
  
  const avgFirst = firstHalf.reduce((sum, c) => sum + c.volume, 0) / firstHalf.length;
  const avgSecond = secondHalf.reduce((sum, c) => sum + c.volume, 0) / secondHalf.length;
  
  const changePercent = ((avgSecond - avgFirst) / avgFirst) * 100;
  
  if (changePercent > 20) return 'increasing';
  if (changePercent < -20) return 'decreasing';
  return 'stable';
}

/**
 * Calculate where current volume sits in recent volume distribution
 */
function calculateVolumePercentile(
  candles: OHLCData[],
  currentVolume: number,
  lookback: number = 20
): number {
  if (candles.length < 2) return 50;
  
  const recentVolumes = candles.slice(-lookback).map(c => c.volume);
  const sortedVolumes = [...recentVolumes].sort((a, b) => a - b);
  
  let rank = 0;
  for (const vol of sortedVolumes) {
    if (currentVolume >= vol) rank++;
  }
  
  return (rank / sortedVolumes.length) * 100;
}

/**
 * Detect volume divergence (price up + volume down or vice versa)
 */
export function detectVolumeDivergence(
  candles: OHLCData[],
  lookback: number = 5
): {
  hasDivergence: boolean;
  type: 'bullish' | 'bearish' | 'none';
  description: string;
} {
  if (candles.length < lookback) {
    return { hasDivergence: false, type: 'none', description: '' };
  }
  
  const recent = candles.slice(-lookback);
  
  // Calculate price change
  const priceChange = recent[recent.length - 1].close - recent[0].close;
  const priceDirection = priceChange > 0 ? 'up' : 'down';
  
  // Calculate volume trend
  const volumeTrend = calculateVolumeTrend(candles, lookback);
  
  // Bearish divergence: price up but volume decreasing
  if (priceDirection === 'up' && volumeTrend === 'decreasing') {
    return {
      hasDivergence: true,
      type: 'bearish',
      description: 'Price rising on declining volume - potential weakness',
    };
  }
  
  // Bullish divergence: price down but volume decreasing
  if (priceDirection === 'down' && volumeTrend === 'decreasing') {
    return {
      hasDivergence: true,
      type: 'bullish',
      description: 'Price falling on declining volume - selling pressure may be exhausting',
    };
  }
  
  return { hasDivergence: false, type: 'none', description: '' };
}

/**
 * Analyze volume on breakout/breakdown
 */
export function analyzeBreakoutVolume(
  candles: OHLCData[],
  breakoutLevel: number,
  isBreakout: boolean // true = upside breakout, false = breakdown
): {
  isVolumeConfirmed: boolean;
  volumeStrength: 'strong' | 'moderate' | 'weak';
  description: string;
} {
  if (candles.length < 2) {
    return {
      isVolumeConfirmed: false,
      volumeStrength: 'weak',
      description: 'Insufficient data',
    };
  }
  
  const analysis = analyzeVolume(candles);
  const currentCandle = candles[candles.length - 1];
  
  // Check if price actually broke the level
  const didBreak = isBreakout 
    ? currentCandle.close > breakoutLevel
    : currentCandle.close < breakoutLevel;
  
  if (!didBreak) {
    return {
      isVolumeConfirmed: false,
      volumeStrength: 'weak',
      description: 'No breakout detected',
    };
  }
  
  // Evaluate volume strength
  let volumeStrength: 'strong' | 'moderate' | 'weak';
  let isVolumeConfirmed: boolean;
  
  if (analysis.volumeRatio >= 2) {
    volumeStrength = 'strong';
    isVolumeConfirmed = true;
  } else if (analysis.volumeRatio >= 1.5) {
    volumeStrength = 'moderate';
    isVolumeConfirmed = true;
  } else {
    volumeStrength = 'weak';
    isVolumeConfirmed = false;
  }
  
  const direction = isBreakout ? 'breakout' : 'breakdown';
  const description = isVolumeConfirmed
    ? `${direction.charAt(0).toUpperCase() + direction.slice(1)} confirmed with ${volumeStrength} volume (${analysis.volumeRatio.toFixed(1)}x average)`
    : `${direction.charAt(0).toUpperCase() + direction.slice(1)} on weak volume - may be false ${direction}`;
  
  return {
    isVolumeConfirmed,
    volumeStrength,
    description,
  };
}

/**
 * Calculate On-Balance Volume (OBV) for trend confirmation
 */
export function calculateOBV(candles: OHLCData[]): number[] {
  if (candles.length === 0) return [];
  
  const obv: number[] = [0];
  
  for (let i = 1; i < candles.length; i++) {
    const prevObv = obv[i - 1];
    const priceChange = candles[i].close - candles[i - 1].close;
    
    if (priceChange > 0) {
      obv.push(prevObv + candles[i].volume);
    } else if (priceChange < 0) {
      obv.push(prevObv - candles[i].volume);
    } else {
      obv.push(prevObv);
    }
  }
  
  return obv;
}

/**
 * Detect volume climax (extremely high volume at potential turning points)
 */
export function detectVolumeClimax(
  candles: OHLCData[],
  threshold: number = 3 // 3x average volume
): {
  isClimax: boolean;
  type: 'buying_climax' | 'selling_climax' | 'none';
  description: string;
} {
  if (candles.length < 20) {
    return { isClimax: false, type: 'none', description: '' };
  }
  
  const analysis = analyzeVolume(candles);
  const currentCandle = candles[candles.length - 1];
  
  if (analysis.volumeRatio < threshold) {
    return { isClimax: false, type: 'none', description: '' };
  }
  
  const isBullishCandle = currentCandle.close > currentCandle.open;
  
  if (isBullishCandle) {
    return {
      isClimax: true,
      type: 'buying_climax',
      description: `Buying climax detected (${analysis.volumeRatio.toFixed(1)}x volume) - potential exhaustion top`,
    };
  } else {
    return {
      isClimax: true,
      type: 'selling_climax',
      description: `Selling climax detected (${analysis.volumeRatio.toFixed(1)}x volume) - potential capitulation bottom`,
    };
  }
}

// ===== HELPER FUNCTIONS =====

function roundToTwo(num: number): number {
  return Math.round(num * 100) / 100;
}
