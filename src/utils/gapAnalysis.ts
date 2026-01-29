// ==========================================
// GAP ANALYSIS UTILITIES
// ==========================================

import type { OHLCData, GapAnalysis, GapType } from '../types/copilot';

/**
 * Analyze gap between previous close and current open
 * 
 * Gap Up: Today's open > Yesterday's high (true gap) or > Yesterday's close (partial gap)
 * Gap Down: Today's open < Yesterday's low (true gap) or < Yesterday's close (partial gap)
 * 
 * @param previousDayCandle - Previous day's OHLCV data
 * @param currentDayCandles - Current day's intraday candles
 * @param gapThreshold - Minimum % to consider as gap (default: 0.3%)
 */
export function analyzeGap(
  previousDayCandle: OHLCData,
  currentDayCandles: OHLCData[],
  gapThreshold: number = 0.3
): GapAnalysis {
  if (currentDayCandles.length === 0) {
    return getDefaultGapAnalysis(previousDayCandle.close);
  }
  
  const todayOpen = currentDayCandles[0].open;
  const previousClose = previousDayCandle.close;
  const currentPrice = currentDayCandles[currentDayCandles.length - 1].close;
  
  // Calculate gap
  const gapPoints = todayOpen - previousClose;
  const gapPercent = (gapPoints / previousClose) * 100;
  
  // Determine gap type
  let gapType: GapType = 'flat';
  if (gapPercent > gapThreshold) {
    gapType = 'gap_up';
  } else if (gapPercent < -gapThreshold) {
    gapType = 'gap_down';
  }
  
  // Check if gap is filled
  let gapFilled = false;
  if (gapType === 'gap_up') {
    // Gap up is filled when price comes back to previous close
    const dayLow = Math.min(...currentDayCandles.map(c => c.low));
    gapFilled = dayLow <= previousClose;
  } else if (gapType === 'gap_down') {
    // Gap down is filled when price comes back to previous close
    const dayHigh = Math.max(...currentDayCandles.map(c => c.high));
    gapFilled = dayHigh >= previousClose;
  }
  
  // Calculate distance from gap fill level
  const currentVsGapFill = ((currentPrice - previousClose) / previousClose) * 100;
  
  return {
    gapType,
    gapPercent: roundToTwo(Math.abs(gapPercent)),
    gapPoints: roundToTwo(Math.abs(gapPoints)),
    gapFilled,
    gapFillLevel: previousClose,
    currentVsGapFill: roundToTwo(currentVsGapFill),
  };
}

/**
 * Classify gap type based on context
 */
export function classifyGapType(
  gapAnalysis: GapAnalysis,
  volumeRatio: number,
  isAtResistance: boolean,
  isAtSupport: boolean
): {
  classification: string;
  tradingImplication: string;
} {
  const { gapType, gapPercent, gapFilled } = gapAnalysis;
  
  if (gapType === 'flat') {
    return {
      classification: 'No Gap',
      tradingImplication: 'Normal open - no gap-based trading setup',
    };
  }
  
  // Common gap (most likely to fill)
  if (gapPercent < 0.5) {
    return {
      classification: 'Common Gap',
      tradingImplication: 'Small gap - likely to fill. Consider fading the gap.',
    };
  }
  
  // Breakaway gap (at key level with high volume)
  if ((isAtResistance || isAtSupport) && volumeRatio > 1.5) {
    return {
      classification: 'Breakaway Gap',
      tradingImplication: gapType === 'gap_up'
        ? 'Strong breakout above resistance - trade with trend, gaps rarely fill'
        : 'Strong breakdown below support - trade with trend, gaps rarely fill',
    };
  }
  
  // Exhaustion gap (at extended levels)
  if (gapPercent > 2 && !gapFilled) {
    return {
      classification: 'Potential Exhaustion Gap',
      tradingImplication: 'Large gap after extended move - watch for reversal if gap fills',
    };
  }
  
  // Regular gap
  return {
    classification: gapType === 'gap_up' ? 'Gap Up' : 'Gap Down',
    tradingImplication: gapFilled
      ? 'Gap has been filled - original gap trade invalidated'
      : `Gap not filled yet - ${gapPercent > 1 ? 'may act as support/resistance' : 'likely to fill'}`,
  };
}

/**
 * Get gap trading setup
 */
export function getGapTradingSetup(
  gapAnalysis: GapAnalysis,
  currentPrice: number,
  atr: number
): {
  hasSetup: boolean;
  setupType: 'gap_fill_long' | 'gap_fill_short' | 'gap_continuation' | 'none';
  entry: number;
  stopLoss: number;
  target: number;
  description: string;
} {
  const { gapType, gapFilled, gapFillLevel, gapPercent } = gapAnalysis;
  
  // No setup if no significant gap
  if (gapType === 'flat' || gapPercent < 0.3) {
    return {
      hasSetup: false,
      setupType: 'none',
      entry: 0,
      stopLoss: 0,
      target: 0,
      description: 'No gap trading setup available',
    };
  }
  
  // Gap already filled - no setup
  if (gapFilled) {
    return {
      hasSetup: false,
      setupType: 'none',
      entry: 0,
      stopLoss: 0,
      target: 0,
      description: 'Gap already filled - setup invalidated',
    };
  }
  
  const distanceToFill = Math.abs(currentPrice - gapFillLevel);
  
  // Gap fill trade (fade the gap)
  if (gapPercent < 1.5 && distanceToFill > atr * 0.5) {
    if (gapType === 'gap_up') {
      // Short setup to fill gap
      return {
        hasSetup: true,
        setupType: 'gap_fill_short',
        entry: currentPrice,
        stopLoss: currentPrice + atr * 1.5,
        target: gapFillLevel,
        description: `Gap fill short - target previous close at ${gapFillLevel.toFixed(2)}`,
      };
    } else {
      // Long setup to fill gap
      return {
        hasSetup: true,
        setupType: 'gap_fill_long',
        entry: currentPrice,
        stopLoss: currentPrice - atr * 1.5,
        target: gapFillLevel,
        description: `Gap fill long - target previous close at ${gapFillLevel.toFixed(2)}`,
      };
    }
  }
  
  // Large gap continuation trade (don't fade)
  if (gapPercent >= 1.5) {
    if (gapType === 'gap_up') {
      return {
        hasSetup: true,
        setupType: 'gap_continuation',
        entry: currentPrice,
        stopLoss: gapFillLevel - atr * 0.5, // Below gap fill
        target: currentPrice + (currentPrice - gapFillLevel), // Project gap size
        description: 'Large gap up - trade continuation, use gap fill as stop',
      };
    } else {
      return {
        hasSetup: true,
        setupType: 'gap_continuation',
        entry: currentPrice,
        stopLoss: gapFillLevel + atr * 0.5, // Above gap fill
        target: currentPrice - (gapFillLevel - currentPrice), // Project gap size
        description: 'Large gap down - trade continuation, use gap fill as stop',
      };
    }
  }
  
  return {
    hasSetup: false,
    setupType: 'none',
    entry: 0,
    stopLoss: 0,
    target: 0,
    description: 'No clear gap trading setup',
  };
}

/**
 * Analyze gap fill probability based on historical data
 */
export function analyzeGapFillProbability(
  gapPercent: number,
  isFirstHour: boolean,
  volumeRatio: number
): {
  probability: number;
  reasoning: string;
} {
  // Base probability - most gaps fill
  let probability = 70;
  
  // Adjust based on gap size
  if (gapPercent < 0.5) {
    probability += 15; // Small gaps almost always fill
  } else if (gapPercent > 2) {
    probability -= 30; // Large gaps less likely to fill same day
  } else if (gapPercent > 1) {
    probability -= 15;
  }
  
  // First hour adjustment
  if (isFirstHour) {
    probability += 10; // Gaps often fill in first hour
  }
  
  // Volume adjustment
  if (volumeRatio > 2) {
    probability -= 15; // High volume gaps less likely to fill
  }
  
  // Cap probability
  probability = Math.max(10, Math.min(90, probability));
  
  let reasoning: string;
  if (probability >= 70) {
    reasoning = 'High probability of gap fill - consider fading';
  } else if (probability >= 50) {
    reasoning = 'Moderate probability of gap fill - wait for confirmation';
  } else {
    reasoning = 'Low probability of gap fill - consider continuation trade';
  }
  
  return { probability, reasoning };
}

/**
 * Get default gap analysis
 */
function getDefaultGapAnalysis(previousClose: number): GapAnalysis {
  return {
    gapType: 'flat',
    gapPercent: 0,
    gapPoints: 0,
    gapFilled: false,
    gapFillLevel: previousClose,
    currentVsGapFill: 0,
  };
}

// ===== HELPER FUNCTIONS =====

function roundToTwo(num: number): number {
  return Math.round(num * 100) / 100;
}
