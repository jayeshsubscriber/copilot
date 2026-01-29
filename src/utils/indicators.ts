import type {
  OHLCData,
  LineData,
  HistogramData,
  VWAPResult,
  SupertrendResult,
  StochasticResult,
  BollingerBandsResult,
} from '../types/copilot';

// Re-export types for backward compatibility
export type { OHLCData, LineData, HistogramData };

// Calculate Exponential Moving Average (EMA)
export function calculateEMA(data: OHLCData[], period: number): LineData[] {
  const result: LineData[] = [];
  const multiplier = 2 / (period + 1);
  
  if (data.length < period) return result;
  
  // Calculate initial SMA
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i].close;
  }
  let ema = sum / period;
  
  result.push({ time: data[period - 1].time, value: ema });
  
  // Calculate EMA for remaining data
  for (let i = period; i < data.length; i++) {
    ema = (data[i].close - ema) * multiplier + ema;
    result.push({ time: data[i].time, value: ema });
  }
  
  return result;
}

// Calculate Simple Moving Average (SMA)
export function calculateSMA(data: OHLCData[], period: number): LineData[] {
  const result: LineData[] = [];
  
  if (data.length < period) return result;
  
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += data[i - j].close;
    }
    result.push({ time: data[i].time, value: sum / period });
  }
  
  return result;
}

// Calculate RSI (Relative Strength Index)
export function calculateRSI(data: OHLCData[], period: number = 14): LineData[] {
  const result: LineData[] = [];
  
  if (data.length < period + 1) return result;
  
  const gains: number[] = [];
  const losses: number[] = [];
  
  // Calculate price changes
  for (let i = 1; i < data.length; i++) {
    const change = data[i].close - data[i - 1].close;
    gains.push(change > 0 ? change : 0);
    losses.push(change < 0 ? Math.abs(change) : 0);
  }
  
  // Calculate initial average gain and loss
  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  
  // Calculate RSI for first period
  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  let rsi = 100 - (100 / (1 + rs));
  result.push({ time: data[period].time, value: rsi });
  
  // Calculate RSI for remaining data using smoothed averages
  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    
    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi = 100 - (100 / (1 + rs));
    result.push({ time: data[i + 1].time, value: rsi });
  }
  
  return result;
}

// Calculate MACD (Moving Average Convergence Divergence)
export interface MACDResult {
  macdLine: LineData[];
  signalLine: LineData[];
  histogram: HistogramData[];
}

export function calculateMACD(
  data: OHLCData[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): MACDResult {
  const result: MACDResult = {
    macdLine: [],
    signalLine: [],
    histogram: [],
  };
  
  if (data.length < slowPeriod) return result;
  
  // Calculate EMAs
  const ema12 = calculateEMAValues(data.map(d => d.close), fastPeriod);
  const ema26 = calculateEMAValues(data.map(d => d.close), slowPeriod);
  
  // Calculate MACD line (EMA12 - EMA26)
  const macdValues: number[] = [];
  const startIndex = slowPeriod - 1;
  
  for (let i = startIndex; i < data.length; i++) {
    const ema12Index = i - (fastPeriod - 1);
    const ema26Index = i - (slowPeriod - 1);
    
    if (ema12Index >= 0 && ema26Index >= 0 && ema12[ema12Index] !== undefined && ema26[ema26Index] !== undefined) {
      const macdValue = ema12[ema12Index] - ema26[ema26Index];
      macdValues.push(macdValue);
      result.macdLine.push({ time: data[i].time, value: macdValue });
    }
  }
  
  // Calculate Signal line (9-period EMA of MACD)
  if (macdValues.length >= signalPeriod) {
    const signalEMA = calculateEMAValues(macdValues, signalPeriod);
    
    for (let i = signalPeriod - 1; i < macdValues.length; i++) {
      const signalIndex = i - (signalPeriod - 1);
      const dataIndex = startIndex + i;
      
      if (signalEMA[signalIndex] !== undefined) {
        result.signalLine.push({ time: data[dataIndex].time, value: signalEMA[signalIndex] });
        
        // Calculate histogram
        const histValue = macdValues[i] - signalEMA[signalIndex];
        result.histogram.push({
          time: data[dataIndex].time,
          value: histValue,
          color: histValue >= 0 ? '#26a69a' : '#ef5350',
        });
      }
    }
  }
  
  return result;
}

// Helper function to calculate EMA values
function calculateEMAValues(values: number[], period: number): number[] {
  const result: number[] = [];
  const multiplier = 2 / (period + 1);
  
  if (values.length < period) return result;
  
  // Calculate initial SMA
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let ema = sum / period;
  result.push(ema);
  
  // Calculate EMA for remaining data
  for (let i = period; i < values.length; i++) {
    ema = (values[i] - ema) * multiplier + ema;
    result.push(ema);
  }
  
  return result;
}

// Calculate Volume data with colors
export function calculateVolumeData(data: OHLCData[]): HistogramData[] {
  return data.map((candle) => ({
    time: candle.time,
    value: candle.volume,
    color: candle.close >= candle.open ? '#26a69a80' : '#ef535080',
  }));
}

// ==========================================
// NEW INDICATORS FOR CO-PILOT
// ==========================================

/**
 * Calculate VWAP (Volume Weighted Average Price)
 * VWAP = Cumulative(Typical Price * Volume) / Cumulative(Volume)
 * Typical Price = (High + Low + Close) / 3
 * 
 * Note: VWAP resets daily, so pass only current day's data
 */
export function calculateVWAP(data: OHLCData[]): VWAPResult[] {
  const results: VWAPResult[] = [];
  
  if (data.length === 0) return results;
  
  let cumulativeTPV = 0;  // Cumulative Typical Price * Volume
  let cumulativeVolume = 0;
  const vwapValues: number[] = [];
  
  for (let i = 0; i < data.length; i++) {
    const typicalPrice = (data[i].high + data[i].low + data[i].close) / 3;
    cumulativeTPV += typicalPrice * data[i].volume;
    cumulativeVolume += data[i].volume;
    
    const vwap = cumulativeVolume > 0 ? cumulativeTPV / cumulativeVolume : typicalPrice;
    vwapValues.push(vwap);
  }
  
  // Calculate standard deviation for bands
  for (let i = 0; i < data.length; i++) {
    const vwap = vwapValues[i];
    
    // Calculate variance up to this point
    let sumSquaredDiff = 0;
    for (let j = 0; j <= i; j++) {
      const typicalPrice = (data[j].high + data[j].low + data[j].close) / 3;
      sumSquaredDiff += Math.pow(typicalPrice - vwap, 2);
    }
    const stdDev = Math.sqrt(sumSquaredDiff / (i + 1));
    
    results.push({
      vwap,
      upperBand: vwap + 2 * stdDev,
      lowerBand: vwap - 2 * stdDev,
      time: data[i].time,
    });
  }
  
  return results;
}

/**
 * Get current VWAP value (last calculated)
 */
export function getCurrentVWAP(data: OHLCData[]): VWAPResult | null {
  const vwapData = calculateVWAP(data);
  return vwapData.length > 0 ? vwapData[vwapData.length - 1] : null;
}

/**
 * Calculate ATR (Average True Range)
 * True Range = max(High - Low, |High - PrevClose|, |Low - PrevClose|)
 * ATR = SMA of True Range
 */
export function calculateATR(data: OHLCData[], period: number = 14): LineData[] {
  const results: LineData[] = [];
  
  if (data.length < period + 1) return results;
  
  const trueRanges: number[] = [];
  
  // Calculate True Range for each candle
  for (let i = 1; i < data.length; i++) {
    const high = data[i].high;
    const low = data[i].low;
    const prevClose = data[i - 1].close;
    
    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );
    trueRanges.push(tr);
  }
  
  // Calculate initial ATR (SMA of first 'period' true ranges)
  let atr = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
  results.push({ time: data[period].time, value: atr });
  
  // Calculate smoothed ATR for remaining data
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
    results.push({ time: data[i + 1].time, value: atr });
  }
  
  return results;
}

/**
 * Get current ATR value
 */
export function getCurrentATR(data: OHLCData[], period: number = 14): number | null {
  const atrData = calculateATR(data, period);
  return atrData.length > 0 ? atrData[atrData.length - 1].value : null;
}

/**
 * Calculate Supertrend
 * Supertrend = Basic Upper/Lower Band with ATR
 * Upper Band = (High + Low) / 2 + Multiplier * ATR
 * Lower Band = (High + Low) / 2 - Multiplier * ATR
 */
export function calculateSupertrend(
  data: OHLCData[],
  period: number = 10,
  multiplier: number = 3
): SupertrendResult[] {
  const results: SupertrendResult[] = [];
  
  if (data.length < period + 1) return results;
  
  // First calculate ATR
  const atrData = calculateATR(data, period);
  if (atrData.length === 0) return results;
  
  // Start from where we have ATR data
  const startIndex = period;
  
  let prevUpperBand = 0;
  let prevLowerBand = 0;
  let prevSupertrend = 0;
  let prevDirection: 'bullish' | 'bearish' = 'bullish';
  
  for (let i = 0; i < atrData.length; i++) {
    const dataIndex = startIndex + i;
    const atr = atrData[i].value;
    const hl2 = (data[dataIndex].high + data[dataIndex].low) / 2;
    
    // Calculate basic bands
    let upperBand = hl2 + multiplier * atr;
    let lowerBand = hl2 - multiplier * atr;
    
    // Adjust bands based on previous values
    if (i > 0) {
      const prevClose = data[dataIndex - 1].close;
      
      // Upper band: take lower of current and previous if previous close was above previous upper band
      if (prevClose <= prevUpperBand) {
        upperBand = Math.min(upperBand, prevUpperBand);
      }
      
      // Lower band: take higher of current and previous if previous close was above previous lower band
      if (prevClose >= prevLowerBand) {
        lowerBand = Math.max(lowerBand, prevLowerBand);
      }
    }
    
    // Determine supertrend and direction
    let supertrend: number;
    let direction: 'bullish' | 'bearish';
    
    if (i === 0) {
      // Initialize
      supertrend = upperBand;
      direction = 'bearish';
    } else {
      const close = data[dataIndex].close;
      
      if (prevSupertrend === prevUpperBand) {
        // Previous was bearish
        if (close > upperBand) {
          supertrend = lowerBand;
          direction = 'bullish';
        } else {
          supertrend = upperBand;
          direction = 'bearish';
        }
      } else {
        // Previous was bullish
        if (close < lowerBand) {
          supertrend = upperBand;
          direction = 'bearish';
        } else {
          supertrend = lowerBand;
          direction = 'bullish';
        }
      }
    }
    
    results.push({
      value: supertrend,
      direction,
      time: data[dataIndex].time,
    });
    
    prevUpperBand = upperBand;
    prevLowerBand = lowerBand;
    prevSupertrend = supertrend;
    prevDirection = direction;
  }
  
  return results;
}

/**
 * Get current Supertrend value and direction
 */
export function getCurrentSupertrend(
  data: OHLCData[],
  period: number = 10,
  multiplier: number = 3
): SupertrendResult | null {
  const stData = calculateSupertrend(data, period, multiplier);
  return stData.length > 0 ? stData[stData.length - 1] : null;
}

/**
 * Calculate ADX (Average Directional Index)
 * Measures trend strength (not direction)
 * ADX > 25 = Strong trend, ADX < 20 = Weak/No trend
 */
export function calculateADX(data: OHLCData[], period: number = 14): LineData[] {
  const results: LineData[] = [];
  
  if (data.length < period * 2) return results;
  
  const plusDM: number[] = [];
  const minusDM: number[] = [];
  const tr: number[] = [];
  
  // Calculate +DM, -DM, and TR
  for (let i = 1; i < data.length; i++) {
    const highDiff = data[i].high - data[i - 1].high;
    const lowDiff = data[i - 1].low - data[i].low;
    
    // +DM
    if (highDiff > lowDiff && highDiff > 0) {
      plusDM.push(highDiff);
    } else {
      plusDM.push(0);
    }
    
    // -DM
    if (lowDiff > highDiff && lowDiff > 0) {
      minusDM.push(lowDiff);
    } else {
      minusDM.push(0);
    }
    
    // True Range
    const trValue = Math.max(
      data[i].high - data[i].low,
      Math.abs(data[i].high - data[i - 1].close),
      Math.abs(data[i].low - data[i - 1].close)
    );
    tr.push(trValue);
  }
  
  // Calculate smoothed values
  const smoothPlusDM: number[] = [];
  const smoothMinusDM: number[] = [];
  const smoothTR: number[] = [];
  
  // Initial smoothed values (sum of first 'period' values)
  let sumPlusDM = plusDM.slice(0, period).reduce((a, b) => a + b, 0);
  let sumMinusDM = minusDM.slice(0, period).reduce((a, b) => a + b, 0);
  let sumTR = tr.slice(0, period).reduce((a, b) => a + b, 0);
  
  smoothPlusDM.push(sumPlusDM);
  smoothMinusDM.push(sumMinusDM);
  smoothTR.push(sumTR);
  
  // Wilder's smoothing for remaining values
  for (let i = period; i < plusDM.length; i++) {
    sumPlusDM = sumPlusDM - sumPlusDM / period + plusDM[i];
    sumMinusDM = sumMinusDM - sumMinusDM / period + minusDM[i];
    sumTR = sumTR - sumTR / period + tr[i];
    
    smoothPlusDM.push(sumPlusDM);
    smoothMinusDM.push(sumMinusDM);
    smoothTR.push(sumTR);
  }
  
  // Calculate +DI, -DI, and DX
  const dx: number[] = [];
  for (let i = 0; i < smoothPlusDM.length; i++) {
    const plusDI = smoothTR[i] > 0 ? (smoothPlusDM[i] / smoothTR[i]) * 100 : 0;
    const minusDI = smoothTR[i] > 0 ? (smoothMinusDM[i] / smoothTR[i]) * 100 : 0;
    
    const diSum = plusDI + minusDI;
    const dxValue = diSum > 0 ? (Math.abs(plusDI - minusDI) / diSum) * 100 : 0;
    dx.push(dxValue);
  }
  
  // Calculate ADX (smoothed DX)
  if (dx.length >= period) {
    let adx = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;
    const startDataIndex = period + period; // Need 2*period data points
    
    // Ensure we don't access out of bounds
    if (startDataIndex < data.length) {
      results.push({ time: data[startDataIndex].time, value: adx });
      
      for (let i = period; i < dx.length; i++) {
        adx = (adx * (period - 1) + dx[i]) / period;
        const dataIndex = i + period + 1;
        if (dataIndex < data.length) {
          results.push({ time: data[dataIndex].time, value: adx });
        }
      }
    }
  }
  
  return results;
}

/**
 * Get current ADX value
 */
export function getCurrentADX(data: OHLCData[], period: number = 14): number | null {
  const adxData = calculateADX(data, period);
  return adxData.length > 0 ? adxData[adxData.length - 1].value : null;
}

/**
 * Calculate Stochastic Oscillator
 * %K = (Current Close - Lowest Low) / (Highest High - Lowest Low) * 100
 * %D = SMA of %K
 */
export function calculateStochastic(
  data: OHLCData[],
  kPeriod: number = 14,
  dPeriod: number = 3
): StochasticResult[] {
  const results: StochasticResult[] = [];
  
  if (data.length < kPeriod) return results;
  
  const kValues: number[] = [];
  
  // Calculate %K
  for (let i = kPeriod - 1; i < data.length; i++) {
    let highestHigh = -Infinity;
    let lowestLow = Infinity;
    
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (data[j].high > highestHigh) highestHigh = data[j].high;
      if (data[j].low < lowestLow) lowestLow = data[j].low;
    }
    
    const range = highestHigh - lowestLow;
    const k = range > 0 ? ((data[i].close - lowestLow) / range) * 100 : 50;
    kValues.push(k);
  }
  
  // Calculate %D (SMA of %K)
  for (let i = dPeriod - 1; i < kValues.length; i++) {
    let sum = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) {
      sum += kValues[j];
    }
    const d = sum / dPeriod;
    const dataIndex = kPeriod - 1 + i;
    
    results.push({
      k: kValues[i],
      d,
      time: data[dataIndex].time,
    });
  }
  
  return results;
}

/**
 * Get current Stochastic values
 */
export function getCurrentStochastic(
  data: OHLCData[],
  kPeriod: number = 14,
  dPeriod: number = 3
): StochasticResult | null {
  const stochData = calculateStochastic(data, kPeriod, dPeriod);
  return stochData.length > 0 ? stochData[stochData.length - 1] : null;
}

/**
 * Calculate Bollinger Bands
 * Middle Band = SMA(period)
 * Upper Band = Middle + (stdDev * multiplier)
 * Lower Band = Middle - (stdDev * multiplier)
 */
export function calculateBollingerBands(
  data: OHLCData[],
  period: number = 20,
  multiplier: number = 2
): BollingerBandsResult[] {
  const results: BollingerBandsResult[] = [];
  
  if (data.length < period) return results;
  
  for (let i = period - 1; i < data.length; i++) {
    // Calculate SMA (middle band)
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += data[j].close;
    }
    const middle = sum / period;
    
    // Calculate standard deviation
    let sumSquaredDiff = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sumSquaredDiff += Math.pow(data[j].close - middle, 2);
    }
    const stdDev = Math.sqrt(sumSquaredDiff / period);
    
    results.push({
      upper: middle + multiplier * stdDev,
      middle,
      lower: middle - multiplier * stdDev,
      time: data[i].time,
    });
  }
  
  return results;
}

/**
 * Get current Bollinger Bands values
 */
export function getCurrentBollingerBands(
  data: OHLCData[],
  period: number = 20,
  multiplier: number = 2
): BollingerBandsResult | null {
  const bbData = calculateBollingerBands(data, period, multiplier);
  return bbData.length > 0 ? bbData[bbData.length - 1] : null;
}

/**
 * Get current RSI value
 */
export function getCurrentRSI(data: OHLCData[], period: number = 14): number | null {
  const rsiData = calculateRSI(data, period);
  return rsiData.length > 0 ? rsiData[rsiData.length - 1].value : null;
}

/**
 * Get current EMA value
 */
export function getCurrentEMA(data: OHLCData[], period: number): number | null {
  const emaData = calculateEMA(data, period);
  return emaData.length > 0 ? emaData[emaData.length - 1].value : null;
}

/**
 * Get current SMA value
 */
export function getCurrentSMA(data: OHLCData[], period: number): number | null {
  const smaData = calculateSMA(data, period);
  return smaData.length > 0 ? smaData[smaData.length - 1].value : null;
}

/**
 * Get current MACD values
 */
export function getCurrentMACD(
  data: OHLCData[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): { macd: number; signal: number; histogram: number } | null {
  const macdResult = calculateMACD(data, fastPeriod, slowPeriod, signalPeriod);
  
  if (macdResult.macdLine.length === 0 || macdResult.signalLine.length === 0) {
    return null;
  }
  
  const lastMacd = macdResult.macdLine[macdResult.macdLine.length - 1].value;
  const lastSignal = macdResult.signalLine[macdResult.signalLine.length - 1].value;
  const lastHistogram = macdResult.histogram.length > 0 
    ? macdResult.histogram[macdResult.histogram.length - 1].value 
    : lastMacd - lastSignal;
  
  return {
    macd: lastMacd,
    signal: lastSignal,
    histogram: lastHistogram,
  };
}
