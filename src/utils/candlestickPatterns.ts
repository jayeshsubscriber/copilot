// ==========================================
// CANDLESTICK PATTERN DETECTION
// ==========================================

import type {
  OHLCData,
  CandlePattern,
  DetectedPattern,
  CandlestickPatternResult,
  PatternType,
  PatternStrength,
} from '../types/copilot';

// ===== HELPER FUNCTIONS =====

/**
 * Calculate candle body size
 */
function bodySize(candle: OHLCData): number {
  return Math.abs(candle.close - candle.open);
}

/**
 * Calculate upper shadow (wick) size
 */
function upperShadow(candle: OHLCData): number {
  return candle.high - Math.max(candle.open, candle.close);
}

/**
 * Calculate lower shadow (tail) size
 */
function lowerShadow(candle: OHLCData): number {
  return Math.min(candle.open, candle.close) - candle.low;
}

/**
 * Calculate total candle range
 */
function candleRange(candle: OHLCData): number {
  return candle.high - candle.low;
}

/**
 * Check if candle is bullish (green)
 */
function isBullish(candle: OHLCData): boolean {
  return candle.close > candle.open;
}

/**
 * Check if candle is bearish (red)
 */
function isBearish(candle: OHLCData): boolean {
  return candle.close < candle.open;
}

/**
 * Calculate average candle body size from recent candles
 */
function averageBodySize(candles: OHLCData[]): number {
  if (candles.length === 0) return 0;
  const sum = candles.reduce((acc, c) => acc + bodySize(c), 0);
  return sum / candles.length;
}

// ===== SINGLE CANDLE PATTERNS =====

/**
 * Detect Doji
 * Body is very small compared to range (< 10% of range)
 */
export function detectDoji(candle: OHLCData): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const bodyRatio = body / range;
  
  if (bodyRatio < 0.1) {
    return {
      name: 'Doji',
      type: 'neutral',
      strength: 'moderate',
      description: 'Indecision candle - buyers and sellers in equilibrium',
    };
  }
  return null;
}

/**
 * Detect Dragonfly Doji
 * Doji with long lower shadow, no/tiny upper shadow
 */
export function detectDragonflyDoji(candle: OHLCData): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  if (body / range < 0.1 && lower > range * 0.6 && upper < range * 0.1) {
    return {
      name: 'Dragonfly Doji',
      type: 'bullish',
      strength: 'moderate',
      description: 'Potential bullish reversal - buyers rejected lower prices',
    };
  }
  return null;
}

/**
 * Detect Gravestone Doji
 * Doji with long upper shadow, no/tiny lower shadow
 */
export function detectGravestoneDoji(candle: OHLCData): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  if (body / range < 0.1 && upper > range * 0.6 && lower < range * 0.1) {
    return {
      name: 'Gravestone Doji',
      type: 'bearish',
      strength: 'moderate',
      description: 'Potential bearish reversal - sellers rejected higher prices',
    };
  }
  return null;
}

/**
 * Detect Hammer (bullish reversal at bottom)
 * Small body at top, long lower shadow (2x+ body), small upper shadow
 */
export function detectHammer(candle: OHLCData, recentTrend: 'up' | 'down' | 'sideways'): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  // Body should be in upper third, long lower shadow
  const bodyTop = Math.max(candle.open, candle.close);
  const bodyInUpperThird = (candle.high - bodyTop) < range * 0.33;
  
  if (bodyInUpperThird && lower >= body * 2 && upper < body * 0.5) {
    // Hammer is most significant after a downtrend
    const strength: PatternStrength = recentTrend === 'down' ? 'strong' : 'weak';
    return {
      name: 'Hammer',
      type: 'bullish',
      strength,
      description: 'Bullish reversal signal - sellers pushed price down but buyers recovered',
    };
  }
  return null;
}

/**
 * Detect Inverted Hammer (bullish reversal at bottom)
 * Small body at bottom, long upper shadow (2x+ body), small lower shadow
 */
export function detectInvertedHammer(candle: OHLCData, recentTrend: 'up' | 'down' | 'sideways'): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  // Body should be in lower third, long upper shadow
  const bodyBottom = Math.min(candle.open, candle.close);
  const bodyInLowerThird = (bodyBottom - candle.low) < range * 0.33;
  
  if (bodyInLowerThird && upper >= body * 2 && lower < body * 0.5) {
    const strength: PatternStrength = recentTrend === 'down' ? 'moderate' : 'weak';
    return {
      name: 'Inverted Hammer',
      type: 'bullish',
      strength,
      description: 'Potential bullish reversal - buyers attempted to push higher',
    };
  }
  return null;
}

/**
 * Detect Shooting Star (bearish reversal at top)
 * Same shape as inverted hammer but after uptrend
 */
export function detectShootingStar(candle: OHLCData, recentTrend: 'up' | 'down' | 'sideways'): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  // Body should be in lower third, long upper shadow
  const bodyBottom = Math.min(candle.open, candle.close);
  const bodyInLowerThird = (bodyBottom - candle.low) < range * 0.33;
  
  if (bodyInLowerThird && upper >= body * 2 && lower < body * 0.5) {
    const strength: PatternStrength = recentTrend === 'up' ? 'strong' : 'weak';
    return {
      name: 'Shooting Star',
      type: 'bearish',
      strength,
      description: 'Bearish reversal signal - buyers pushed higher but sellers took control',
    };
  }
  return null;
}

/**
 * Detect Hanging Man (bearish reversal at top)
 * Same shape as hammer but after uptrend
 */
export function detectHangingMan(candle: OHLCData, recentTrend: 'up' | 'down' | 'sideways'): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  const bodyTop = Math.max(candle.open, candle.close);
  const bodyInUpperThird = (candle.high - bodyTop) < range * 0.33;
  
  if (bodyInUpperThird && lower >= body * 2 && upper < body * 0.5) {
    const strength: PatternStrength = recentTrend === 'up' ? 'strong' : 'weak';
    return {
      name: 'Hanging Man',
      type: 'bearish',
      strength,
      description: 'Bearish reversal signal - selling pressure emerging',
    };
  }
  return null;
}

/**
 * Detect Spinning Top
 * Small body in middle with similar upper and lower shadows
 */
export function detectSpinningTop(candle: OHLCData): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  // Small body (< 30% of range), similar shadows
  const bodyRatio = body / range;
  const shadowRatio = Math.min(upper, lower) / Math.max(upper, lower);
  
  if (bodyRatio < 0.3 && bodyRatio > 0.1 && shadowRatio > 0.6) {
    return {
      name: 'Spinning Top',
      type: 'neutral',
      strength: 'weak',
      description: 'Indecision - neither buyers nor sellers in control',
    };
  }
  return null;
}

/**
 * Detect Marubozu (strong trend candle)
 * Full body candle with no/tiny shadows
 */
export function detectMarubozu(candle: OHLCData): CandlePattern | null {
  const range = candleRange(candle);
  if (range === 0) return null;
  
  const body = bodySize(candle);
  const upper = upperShadow(candle);
  const lower = lowerShadow(candle);
  
  // Body should be > 90% of range
  if (body / range > 0.9) {
    const type: PatternType = isBullish(candle) ? 'bullish' : 'bearish';
    return {
      name: type === 'bullish' ? 'Bullish Marubozu' : 'Bearish Marubozu',
      type,
      strength: 'strong',
      description: `Strong ${type} momentum - ${type === 'bullish' ? 'buyers' : 'sellers'} in full control`,
    };
  }
  return null;
}

// ===== DOUBLE CANDLE PATTERNS =====

/**
 * Detect Bullish Engulfing
 * Current bullish candle completely engulfs previous bearish candle
 */
export function detectBullishEngulfing(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  if (!isBearish(prev) || !isBullish(curr)) return null;
  
  // Current body must engulf previous body
  if (curr.open <= prev.close && curr.close >= prev.open) {
    // Stronger if current body is significantly larger
    const prevBody = bodySize(prev);
    const currBody = bodySize(curr);
    const strength: PatternStrength = currBody > prevBody * 1.5 ? 'strong' : 'moderate';
    
    return {
      name: 'Bullish Engulfing',
      type: 'bullish',
      strength,
      description: 'Strong bullish reversal - buyers overwhelmed sellers',
    };
  }
  return null;
}

/**
 * Detect Bearish Engulfing
 * Current bearish candle completely engulfs previous bullish candle
 */
export function detectBearishEngulfing(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  if (!isBullish(prev) || !isBearish(curr)) return null;
  
  // Current body must engulf previous body
  if (curr.open >= prev.close && curr.close <= prev.open) {
    const prevBody = bodySize(prev);
    const currBody = bodySize(curr);
    const strength: PatternStrength = currBody > prevBody * 1.5 ? 'strong' : 'moderate';
    
    return {
      name: 'Bearish Engulfing',
      type: 'bearish',
      strength,
      description: 'Strong bearish reversal - sellers overwhelmed buyers',
    };
  }
  return null;
}

/**
 * Detect Piercing Line (bullish reversal)
 * Bearish candle followed by bullish that opens below and closes above midpoint
 */
export function detectPiercingLine(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  if (!isBearish(prev) || !isBullish(curr)) return null;
  
  const prevMidpoint = (prev.open + prev.close) / 2;
  
  // Current opens below previous low, closes above previous midpoint
  if (curr.open < prev.low && curr.close > prevMidpoint && curr.close < prev.open) {
    return {
      name: 'Piercing Line',
      type: 'bullish',
      strength: 'moderate',
      description: 'Bullish reversal - buyers recovered from gap down',
    };
  }
  return null;
}

/**
 * Detect Dark Cloud Cover (bearish reversal)
 * Bullish candle followed by bearish that opens above and closes below midpoint
 */
export function detectDarkCloudCover(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  if (!isBullish(prev) || !isBearish(curr)) return null;
  
  const prevMidpoint = (prev.open + prev.close) / 2;
  
  // Current opens above previous high, closes below previous midpoint
  if (curr.open > prev.high && curr.close < prevMidpoint && curr.close > prev.open) {
    return {
      name: 'Dark Cloud Cover',
      type: 'bearish',
      strength: 'moderate',
      description: 'Bearish reversal - sellers took control from gap up',
    };
  }
  return null;
}

/**
 * Detect Tweezer Top (bearish reversal)
 * Two candles with same/similar highs at resistance
 */
export function detectTweezerTop(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  const tolerance = candleRange(prev) * 0.02; // 2% tolerance
  
  if (Math.abs(prev.high - curr.high) <= tolerance && isBullish(prev) && isBearish(curr)) {
    return {
      name: 'Tweezer Top',
      type: 'bearish',
      strength: 'moderate',
      description: 'Bearish reversal - price rejected at same level twice',
    };
  }
  return null;
}

/**
 * Detect Tweezer Bottom (bullish reversal)
 * Two candles with same/similar lows at support
 */
export function detectTweezerBottom(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  const tolerance = candleRange(prev) * 0.02; // 2% tolerance
  
  if (Math.abs(prev.low - curr.low) <= tolerance && isBearish(prev) && isBullish(curr)) {
    return {
      name: 'Tweezer Bottom',
      type: 'bullish',
      strength: 'moderate',
      description: 'Bullish reversal - price found support at same level twice',
    };
  }
  return null;
}

/**
 * Detect Bullish Harami
 * Large bearish candle followed by small bullish candle within its body
 */
export function detectBullishHarami(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  if (!isBearish(prev) || !isBullish(curr)) return null;
  
  // Current body must be inside previous body
  if (curr.open > prev.close && curr.close < prev.open &&
      curr.open < prev.open && curr.close > prev.close) {
    return {
      name: 'Bullish Harami',
      type: 'bullish',
      strength: 'weak',
      description: 'Potential bullish reversal - selling momentum weakening',
    };
  }
  return null;
}

/**
 * Detect Bearish Harami
 * Large bullish candle followed by small bearish candle within its body
 */
export function detectBearishHarami(prev: OHLCData, curr: OHLCData): CandlePattern | null {
  if (!isBullish(prev) || !isBearish(curr)) return null;
  
  // Current body must be inside previous body
  if (curr.open < prev.close && curr.close > prev.open &&
      curr.open > prev.open && curr.close < prev.close) {
    return {
      name: 'Bearish Harami',
      type: 'bearish',
      strength: 'weak',
      description: 'Potential bearish reversal - buying momentum weakening',
    };
  }
  return null;
}

// ===== TRIPLE CANDLE PATTERNS =====

/**
 * Detect Morning Star (bullish reversal)
 * Bearish -> Small body (Doji/Spinning top) -> Bullish
 */
export function detectMorningStar(candles: OHLCData[]): CandlePattern | null {
  if (candles.length < 3) return null;
  
  const [first, second, third] = candles.slice(-3);
  const avgBody = averageBodySize(candles.slice(-10));
  
  // First: large bearish
  // Second: small body (gap down preferred)
  // Third: large bullish closing above first's midpoint
  if (isBearish(first) && bodySize(first) > avgBody * 0.8 &&
      bodySize(second) < avgBody * 0.5 &&
      isBullish(third) && bodySize(third) > avgBody * 0.8) {
    
    const firstMid = (first.open + first.close) / 2;
    if (third.close > firstMid) {
      return {
        name: 'Morning Star',
        type: 'bullish',
        strength: 'strong',
        description: 'Strong bullish reversal - clear shift from sellers to buyers',
      };
    }
  }
  return null;
}

/**
 * Detect Evening Star (bearish reversal)
 * Bullish -> Small body (Doji/Spinning top) -> Bearish
 */
export function detectEveningStar(candles: OHLCData[]): CandlePattern | null {
  if (candles.length < 3) return null;
  
  const [first, second, third] = candles.slice(-3);
  const avgBody = averageBodySize(candles.slice(-10));
  
  // First: large bullish
  // Second: small body (gap up preferred)
  // Third: large bearish closing below first's midpoint
  if (isBullish(first) && bodySize(first) > avgBody * 0.8 &&
      bodySize(second) < avgBody * 0.5 &&
      isBearish(third) && bodySize(third) > avgBody * 0.8) {
    
    const firstMid = (first.open + first.close) / 2;
    if (third.close < firstMid) {
      return {
        name: 'Evening Star',
        type: 'bearish',
        strength: 'strong',
        description: 'Strong bearish reversal - clear shift from buyers to sellers',
      };
    }
  }
  return null;
}

/**
 * Detect Three White Soldiers (strong bullish continuation)
 * Three consecutive bullish candles with higher closes
 */
export function detectThreeWhiteSoldiers(candles: OHLCData[]): CandlePattern | null {
  if (candles.length < 3) return null;
  
  const [first, second, third] = candles.slice(-3);
  const avgBody = averageBodySize(candles.slice(-10));
  
  // All three bullish with decent body size
  if (isBullish(first) && isBullish(second) && isBullish(third) &&
      bodySize(first) > avgBody * 0.6 &&
      bodySize(second) > avgBody * 0.6 &&
      bodySize(third) > avgBody * 0.6) {
    
    // Each opens within previous body and closes higher
    if (second.open > first.open && second.open < first.close &&
        second.close > first.close &&
        third.open > second.open && third.open < second.close &&
        third.close > second.close) {
      return {
        name: 'Three White Soldiers',
        type: 'bullish',
        strength: 'strong',
        description: 'Strong bullish momentum - sustained buying pressure',
      };
    }
  }
  return null;
}

/**
 * Detect Three Black Crows (strong bearish continuation)
 * Three consecutive bearish candles with lower closes
 */
export function detectThreeBlackCrows(candles: OHLCData[]): CandlePattern | null {
  if (candles.length < 3) return null;
  
  const [first, second, third] = candles.slice(-3);
  const avgBody = averageBodySize(candles.slice(-10));
  
  // All three bearish with decent body size
  if (isBearish(first) && isBearish(second) && isBearish(third) &&
      bodySize(first) > avgBody * 0.6 &&
      bodySize(second) > avgBody * 0.6 &&
      bodySize(third) > avgBody * 0.6) {
    
    // Each opens within previous body and closes lower
    if (second.open < first.open && second.open > first.close &&
        second.close < first.close &&
        third.open < second.open && third.open > second.close &&
        third.close < second.close) {
      return {
        name: 'Three Black Crows',
        type: 'bearish',
        strength: 'strong',
        description: 'Strong bearish momentum - sustained selling pressure',
      };
    }
  }
  return null;
}

/**
 * Detect Three Inside Up (bullish reversal)
 * Bearish -> Bullish Harami -> Bullish closing above first
 */
export function detectThreeInsideUp(candles: OHLCData[]): CandlePattern | null {
  if (candles.length < 3) return null;
  
  const [first, second, third] = candles.slice(-3);
  
  // Check for Bullish Harami in first two candles
  const harami = detectBullishHarami(first, second);
  if (harami && isBullish(third) && third.close > first.open) {
    return {
      name: 'Three Inside Up',
      type: 'bullish',
      strength: 'strong',
      description: 'Confirmed bullish reversal - Harami pattern with follow-through',
    };
  }
  return null;
}

/**
 * Detect Three Inside Down (bearish reversal)
 * Bullish -> Bearish Harami -> Bearish closing below first
 */
export function detectThreeInsideDown(candles: OHLCData[]): CandlePattern | null {
  if (candles.length < 3) return null;
  
  const [first, second, third] = candles.slice(-3);
  
  // Check for Bearish Harami in first two candles
  const harami = detectBearishHarami(first, second);
  if (harami && isBearish(third) && third.close < first.open) {
    return {
      name: 'Three Inside Down',
      type: 'bearish',
      strength: 'strong',
      description: 'Confirmed bearish reversal - Harami pattern with follow-through',
    };
  }
  return null;
}

// ===== MAIN PATTERN DETECTION FUNCTION =====

/**
 * Detect recent trend from candles
 */
function detectRecentTrend(candles: OHLCData[], lookback: number = 5): 'up' | 'down' | 'sideways' {
  if (candles.length < lookback) return 'sideways';
  
  const recent = candles.slice(-lookback);
  const firstClose = recent[0].close;
  const lastClose = recent[recent.length - 1].close;
  const change = ((lastClose - firstClose) / firstClose) * 100;
  
  if (change > 1) return 'up';
  if (change < -1) return 'down';
  return 'sideways';
}

/**
 * Detect all candlestick patterns in the data
 */
export function detectAllPatterns(candles: OHLCData[]): CandlestickPatternResult {
  const result: CandlestickPatternResult = {
    current: [],
    recent: [],
  };
  
  if (candles.length < 3) return result;
  
  const currentCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];
  const recentTrend = detectRecentTrend(candles);
  
  // Detect single candle patterns on current candle
  const singlePatterns = [
    detectDoji(currentCandle),
    detectDragonflyDoji(currentCandle),
    detectGravestoneDoji(currentCandle),
    detectHammer(currentCandle, recentTrend),
    detectInvertedHammer(currentCandle, recentTrend),
    detectShootingStar(currentCandle, recentTrend),
    detectHangingMan(currentCandle, recentTrend),
    detectSpinningTop(currentCandle),
    detectMarubozu(currentCandle),
  ];
  
  // Detect double candle patterns
  const doublePatterns = [
    detectBullishEngulfing(prevCandle, currentCandle),
    detectBearishEngulfing(prevCandle, currentCandle),
    detectPiercingLine(prevCandle, currentCandle),
    detectDarkCloudCover(prevCandle, currentCandle),
    detectTweezerTop(prevCandle, currentCandle),
    detectTweezerBottom(prevCandle, currentCandle),
    detectBullishHarami(prevCandle, currentCandle),
    detectBearishHarami(prevCandle, currentCandle),
  ];
  
  // Detect triple candle patterns
  const triplePatterns = [
    detectMorningStar(candles),
    detectEveningStar(candles),
    detectThreeWhiteSoldiers(candles),
    detectThreeBlackCrows(candles),
    detectThreeInsideUp(candles),
    detectThreeInsideDown(candles),
  ];
  
  // Collect current patterns
  const allCurrentPatterns = [...singlePatterns, ...doublePatterns, ...triplePatterns];
  result.current = allCurrentPatterns.filter((p): p is CandlePattern => p !== null);
  
  // Detect patterns in recent candles (last 5)
  for (let i = Math.max(0, candles.length - 6); i < candles.length - 1; i++) {
    const candlesAgo = candles.length - 1 - i;
    const subCandles = candles.slice(0, i + 1);
    
    if (subCandles.length >= 3) {
      const subCurrent = subCandles[subCandles.length - 1];
      const subPrev = subCandles[subCandles.length - 2];
      const subTrend = detectRecentTrend(subCandles);
      
      const patterns = [
        detectDoji(subCurrent),
        detectHammer(subCurrent, subTrend),
        detectShootingStar(subCurrent, subTrend),
        detectBullishEngulfing(subPrev, subCurrent),
        detectBearishEngulfing(subPrev, subCurrent),
        detectMorningStar(subCandles),
        detectEveningStar(subCandles),
      ].filter((p): p is CandlePattern => p !== null);
      
      for (const pattern of patterns) {
        result.recent.push({
          pattern,
          candlesAgo,
          time: subCurrent.time,
        });
      }
    }
  }
  
  return result;
}
