// ==========================================
// BULK ANALYSIS HOOK
// Runs Co-Pilot analysis for all stocks in parallel
// ==========================================

import { useState, useCallback, useRef } from 'react';
import { STOCKS, type Stock } from '../constants/stocks';
import { fetchHistoricalData, fetchIntradayCandles, getDateRange } from '../utils/api';
import { INTERVALS, type Interval } from '../constants/intervals';
import type { 
  CoPilotAnalysisOutput, 
  CoPilotAnalysisInput,
  AnalysisInterval,
  CoPilotPreferences,
} from '../types/copilot';
import type { OHLCData } from '../utils/indicators';
import { analyzeMarket } from '../services/geminiService';
import {
  getCurrentEMA,
  getCurrentSMA,
  getCurrentVWAP,
  getCurrentRSI,
  getCurrentMACD,
  getCurrentATR,
  getCurrentADX,
  getCurrentStochastic,
  getCurrentSupertrend,
  getCurrentBollingerBands,
} from '../utils/indicators';
import { calculateAllPivotPoints } from '../utils/pivotPoints';
import { detectAllPatterns } from '../utils/candlestickPatterns';
import { analyzeVolume } from '../utils/volumeAnalysis';
import { analyzeTrend } from '../utils/trendAnalysis';
import { analyzeGap } from '../utils/gapAnalysis';
import type { KeyLevels, GapAnalysis, MarketContext } from '../types/copilot';

// Result for a single stock
export interface BulkAnalysisResult {
  stock: Stock;
  analysis: CoPilotAnalysisOutput | null;
  error?: string;
  timestamp: number;
}

// Progress state
export interface BulkAnalysisProgress {
  total: number;
  completed: number;
  inProgress: boolean;
  currentStock?: string;
}

// Return type for the hook
interface UseBulkAnalysisReturn {
  results: Map<string, BulkAnalysisResult>;
  progress: BulkAnalysisProgress;
  runBulkAnalysis: () => Promise<void>;
  clearResults: () => void;
  getResultForStock: (symbol: string) => BulkAnalysisResult | undefined;
  hasResult: (symbol: string) => boolean;
}

/**
 * Filter data to last N trading days
 */
function filterToLastNDays(
  data: OHLCData[], 
  days: number, 
  referenceDate?: Date | null
): OHLCData[] {
  if (data.length === 0) return data;

  const tradingDaysMap = new Map<string, number>();
  for (const candle of data) {
    const time = typeof candle.time === 'number' ? candle.time * 1000 : new Date(candle.time).getTime();
    const date = new Date(time).toISOString().split('T')[0];
    if (!tradingDaysMap.has(date)) {
      tradingDaysMap.set(date, time);
    }
  }

  const sortedDays = Array.from(tradingDaysMap.keys()).sort().reverse();
  
  let relevantDays = sortedDays;
  if (referenceDate) {
    const refYear = referenceDate.getFullYear();
    const refMonth = String(referenceDate.getMonth() + 1).padStart(2, '0');
    const refDay = String(referenceDate.getDate()).padStart(2, '0');
    const refDateStr = `${refYear}-${refMonth}-${refDay}`;
    relevantDays = sortedDays.filter(d => d <= refDateStr);
  }
  
  const daysToInclude = new Set(relevantDays.slice(0, days));

  return data.filter(candle => {
    const time = typeof candle.time === 'number' ? candle.time * 1000 : new Date(candle.time).getTime();
    const date = new Date(time).toISOString().split('T')[0];
    return daysToInclude.has(date);
  });
}

/**
 * Filter data by simulated time
 */
function filterBySimulatedTime(data: OHLCData[], simulatedDateTime: Date | null): OHLCData[] {
  if (!simulatedDateTime || data.length === 0) return data;

  const simYear = simulatedDateTime.getFullYear();
  const simMonth = simulatedDateTime.getMonth();
  const simDay = simulatedDateTime.getDate();
  const simHours = simulatedDateTime.getHours();
  const simMinutes = simulatedDateTime.getMinutes();
  const simTimeAsUtc = Date.UTC(simYear, simMonth, simDay, simHours, simMinutes, 0, 0);

  return data.filter(candle => {
    const candleTime = typeof candle.time === 'number' 
      ? candle.time * 1000 
      : new Date(candle.time).getTime();
    return candleTime <= simTimeAsUtc;
  });
}

/**
 * Get candle date (Upstox uses IST-as-UTC)
 */
function getCandleDate(candle: OHLCData): string {
  const time = typeof candle.time === 'number' ? candle.time * 1000 : new Date(candle.time).getTime();
  return new Date(time).toISOString().split('T')[0];
}

/**
 * Calculate key levels for a stock
 */
function calculateKeyLevelsForBulk(
  currentData: OHLCData[],
  interval: string,
  simulatedDateTime?: Date | null
): KeyLevels {
  if (currentData.length === 0) {
    return {
      previousDayHigh: 0, previousDayLow: 0, previousDayClose: 0, previousDayOpen: 0,
      dayOpen: 0, dayHigh: 0, dayLow: 0,
      openingRangeHigh: 0, openingRangeLow: 0, openingRangeMid: 0,
      weekHigh: 0, weekLow: 0,
    };
  }

  const lastCandle = currentData[currentData.length - 1];
  let currentDate: string;
  
  if (simulatedDateTime) {
    const simYear = simulatedDateTime.getFullYear();
    const simMonth = String(simulatedDateTime.getMonth() + 1).padStart(2, '0');
    const simDay = String(simulatedDateTime.getDate()).padStart(2, '0');
    currentDate = `${simYear}-${simMonth}-${simDay}`;
  } else {
    currentDate = getCandleDate(lastCandle);
  }

  const todayCandles: OHLCData[] = [];
  const previousDayCandles: OHLCData[] = [];
  let previousDate: string | null = null;

  for (const candle of currentData) {
    const candleDate = getCandleDate(candle);
    if (candleDate === currentDate) {
      todayCandles.push(candle);
    } else {
      if (!previousDate || candleDate > previousDate) {
        if (previousDate && candleDate !== previousDate) {
          previousDayCandles.length = 0;
        }
        previousDate = candleDate;
      }
      if (candleDate === previousDate) {
        previousDayCandles.push(candle);
      }
    }
  }

  const candlesForToday = todayCandles.length > 0 ? todayCandles : previousDayCandles;
  
  let dayOpen = candlesForToday[0]?.open ?? lastCandle.open;
  let dayHigh = -Infinity;
  let dayLow = Infinity;

  for (const candle of candlesForToday) {
    if (candle.high > dayHigh) dayHigh = candle.high;
    if (candle.low < dayLow) dayLow = candle.low;
  }

  if (dayHigh === -Infinity) dayHigh = lastCandle.high;
  if (dayLow === Infinity) dayLow = lastCandle.low;

  let prevDayHigh = -Infinity;
  let prevDayLow = Infinity;
  let prevDayOpen = previousDayCandles[0]?.open ?? dayOpen;
  let prevDayClose = previousDayCandles[previousDayCandles.length - 1]?.close ?? dayOpen;

  for (const candle of previousDayCandles) {
    if (candle.high > prevDayHigh) prevDayHigh = candle.high;
    if (candle.low < prevDayLow) prevDayLow = candle.low;
  }

  if (prevDayHigh === -Infinity) prevDayHigh = dayHigh;
  if (prevDayLow === Infinity) prevDayLow = dayLow;

  let openingRangeCandles = 1;
  if (interval.includes('1m') || interval === '1minute') openingRangeCandles = 30;
  else if (interval.includes('5m') || interval === '5minute') openingRangeCandles = 6;
  else if (interval.includes('15m')) openingRangeCandles = 2;
  else if (interval.includes('30m') || interval === '30minute') openingRangeCandles = 1;

  const orCandles = candlesForToday.slice(0, Math.min(openingRangeCandles, candlesForToday.length));
  let openingRangeHigh = -Infinity;
  let openingRangeLow = Infinity;

  for (const candle of orCandles) {
    if (candle.high > openingRangeHigh) openingRangeHigh = candle.high;
    if (candle.low < openingRangeLow) openingRangeLow = candle.low;
  }

  if (openingRangeHigh === -Infinity) openingRangeHigh = dayOpen;
  if (openingRangeLow === Infinity) openingRangeLow = dayOpen;

  let weekHigh = -Infinity;
  let weekLow = Infinity;
  for (const candle of currentData) {
    if (candle.high > weekHigh) weekHigh = candle.high;
    if (candle.low < weekLow) weekLow = candle.low;
  }

  return {
    previousDayHigh: prevDayHigh,
    previousDayLow: prevDayLow,
    previousDayClose: prevDayClose,
    previousDayOpen: prevDayOpen,
    dayOpen,
    dayHigh,
    dayLow,
    openingRangeHigh,
    openingRangeLow,
    openingRangeMid: (openingRangeHigh + openingRangeLow) / 2,
    weekHigh,
    weekLow,
  };
}

/**
 * Get market context
 */
function getMarketContextForBulk(
  symbol: string, 
  interval: string, 
  simulatedDateTime?: Date | null
): MarketContext {
  const referenceTime = simulatedDateTime || new Date();
  const hours = referenceTime.getHours();
  const minutes = referenceTime.getMinutes();
  const timeString = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;

  const marketOpenMinutes = 9 * 60 + 15;
  const marketCloseMinutes = 15 * 60 + 30;
  const currentMinutes = hours * 60 + minutes;
  const minutesSinceOpen = Math.max(0, currentMinutes - marketOpenMinutes);

  let marketStatus: 'pre_open' | 'open' | 'closing_soon' | 'closed';
  if (currentMinutes < marketOpenMinutes) {
    marketStatus = 'pre_open';
  } else if (currentMinutes >= marketCloseMinutes) {
    marketStatus = 'closed';
  } else if (currentMinutes >= marketCloseMinutes - 30) {
    marketStatus = 'closing_soon';
  } else {
    marketStatus = 'open';
  }

  return {
    symbol,
    interval,
    marketStatus,
    timeOfDay: timeString,
    minutesSinceOpen,
    isFirstHour: minutesSinceOpen <= 60,
    isLastHour: currentMinutes >= marketCloseMinutes - 60 && currentMinutes < marketCloseMinutes,
    isLunchTime: hours >= 12 && hours < 14,
  };
}

/**
 * Prepare analysis input for a stock
 */
function prepareAnalysisInputForStock(
  data: OHLCData[],
  stock: Stock,
  interval: string,
  preferences: CoPilotPreferences,
  simulatedDateTime?: Date | null
): CoPilotAnalysisInput | null {
  if (data.length < 50) {
    return null;
  }

  try {
    const currentCandle = data[data.length - 1];

    const ema9 = getCurrentEMA(data, 9);
    const ema20 = getCurrentEMA(data, 20);
    const ema50 = getCurrentEMA(data, 50);
    const sma200 = getCurrentSMA(data, 200);
    const vwap = getCurrentVWAP(data);
    const rsi = getCurrentRSI(data);
    const macd = getCurrentMACD(data);
    const atr = getCurrentATR(data);
    const adx = getCurrentADX(data);
    const stochastic = getCurrentStochastic(data);
    const supertrend = getCurrentSupertrend(data);
    const bollingerBands = getCurrentBollingerBands(data);

    const pivotPoints = calculateAllPivotPoints(
      currentCandle.high,
      currentCandle.low,
      currentCandle.close
    );

    const keyLevels = calculateKeyLevelsForBulk(data, interval, simulatedDateTime);

    const gapAnalysis: GapAnalysis = {
      gapType: 'flat',
      gapPercent: 0,
      gapPoints: 0,
      gapFilled: false,
      gapFillLevel: currentCandle.open,
      currentVsGapFill: 0,
    };

    const candlestickPatterns = detectAllPatterns(data);
    const volumeAnalysis = analyzeVolume(data);
    const trendAnalysis = analyzeTrend(data);
    const context = getMarketContextForBulk(stock.symbol, interval, simulatedDateTime);

    return {
      currentCandle,
      recentCandles: data.slice(-100),
      indicators: {
        ema9: ema9 ?? 0,
        ema20: ema20 ?? 0,
        ema50: ema50 ?? 0,
        sma200: sma200 ?? 0,
        vwap: vwap ?? { vwap: currentCandle.close, upperBand: 0, lowerBand: 0, time: currentCandle.time },
        rsi: rsi ?? 50,
        macd: macd ?? { macd: 0, signal: 0, histogram: 0 },
        stochastic: stochastic ?? { k: 50, d: 50, time: currentCandle.time },
        supertrend: supertrend ?? { value: currentCandle.close, direction: 'bullish', time: currentCandle.time },
        atr: atr ?? 0,
        adx: adx ?? 20,
        bollingerBands: bollingerBands ?? { upper: 0, middle: 0, lower: 0, time: currentCandle.time },
      },
      pivotPoints,
      keyLevels,
      gapAnalysis,
      candlestickPatterns,
      volumeAnalysis,
      trendAnalysis,
      context,
      preferences,
    };
  } catch (error) {
    console.error(`[BulkAnalysis] Error preparing input for ${stock.symbol}:`, error);
    return null;
  }
}

/**
 * Hook for bulk analysis of all stocks
 */
export function useBulkAnalysis(
  analysisInterval: AnalysisInterval,
  preferences: CoPilotPreferences,
  simulatedDateTime: Date | null
): UseBulkAnalysisReturn {
  const [results, setResults] = useState<Map<string, BulkAnalysisResult>>(new Map());
  const [progress, setProgress] = useState<BulkAnalysisProgress>({
    total: 0,
    completed: 0,
    inProgress: false,
  });
  
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Run analysis for a single stock
   */
  const analyzeStock = async (stock: Stock): Promise<BulkAnalysisResult> => {
    try {
      // Get the interval config
      const intervalConfig = INTERVALS.find(i => i.id === analysisInterval) || INTERVALS.find(i => i.id === '15m')!;
      
      // Fetch data for this stock
      const { fromDate, toDate } = getDateRange(intervalConfig);
      let rawData = await fetchHistoricalData(stock.instrumentKey, intervalConfig, fromDate, toDate);
      
      // For intraday intervals, also fetch today's candles (only if not in simulation mode)
      const isIntraday = intervalConfig.upstoxInterval === '1minute' || intervalConfig.upstoxInterval === '30minute';
      if (isIntraday && !simulatedDateTime) {
        const intradayCandles = await fetchIntradayCandles(stock.instrumentKey, intervalConfig);
        if (intradayCandles.length > 0) {
          const lastHistoricalTime = rawData.length > 0 
            ? (typeof rawData[rawData.length - 1].time === 'number' 
                ? rawData[rawData.length - 1].time 
                : 0)
            : 0;
          
          const newIntradayCandles = intradayCandles.filter(candle => {
            const candleTime = typeof candle.time === 'number' ? candle.time : 0;
            return candleTime > lastHistoricalTime;
          });
          
          rawData = [...rawData, ...newIntradayCandles];
        }
      }
      
      // Filter to last 3 days
      let data = filterToLastNDays(rawData, 3, simulatedDateTime);
      
      // Filter by simulated time if active
      if (simulatedDateTime) {
        data = filterBySimulatedTime(data, simulatedDateTime);
      }
      
      // Prepare analysis input
      const analysisInput = prepareAnalysisInputForStock(
        data,
        stock,
        analysisInterval,
        preferences,
        simulatedDateTime
      );
      
      if (!analysisInput) {
        return {
          stock,
          analysis: null,
          error: 'Not enough data',
          timestamp: Date.now(),
        };
      }
      
      // Call the analysis API
      const analysis = await analyzeMarket(analysisInput, 'intraday', simulatedDateTime);
      
      return {
        stock,
        analysis,
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error(`[BulkAnalysis] Error analyzing ${stock.symbol}:`, error);
      return {
        stock,
        analysis: null,
        error: error instanceof Error ? error.message : 'Analysis failed',
        timestamp: Date.now(),
      };
    }
  };

  /**
   * Run bulk analysis for all stocks in parallel
   */
  const runBulkAnalysis = useCallback(async () => {
    // Abort any previous analysis
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    // Clear previous results
    setResults(new Map());
    
    // Initialize progress
    setProgress({
      total: STOCKS.length,
      completed: 0,
      inProgress: true,
      currentStock: STOCKS[0]?.symbol,
    });

    console.log(`[BulkAnalysis] Starting analysis for ${STOCKS.length} stocks`);

    // Run all analyses in parallel
    const promises = STOCKS.map(async (stock) => {
      const result = await analyzeStock(stock);
      
      // Update progress
      setProgress(prev => ({
        ...prev,
        completed: prev.completed + 1,
        currentStock: stock.symbol,
      }));
      
      // Update results
      setResults(prev => {
        const newResults = new Map(prev);
        newResults.set(stock.symbol, result);
        return newResults;
      });
      
      return result;
    });

    // Wait for all to complete
    await Promise.all(promises);

    // Mark as complete
    setProgress(prev => ({
      ...prev,
      inProgress: false,
      currentStock: undefined,
    }));

    console.log('[BulkAnalysis] Completed all analyses');
  }, [analysisInterval, preferences, simulatedDateTime]);

  /**
   * Clear all results
   */
  const clearResults = useCallback(() => {
    setResults(new Map());
    setProgress({
      total: 0,
      completed: 0,
      inProgress: false,
    });
  }, []);

  /**
   * Get result for a specific stock
   */
  const getResultForStock = useCallback((symbol: string): BulkAnalysisResult | undefined => {
    return results.get(symbol);
  }, [results]);

  /**
   * Check if a stock has a result
   */
  const hasResult = useCallback((symbol: string): boolean => {
    const result = results.get(symbol);
    return result?.analysis !== null && result?.analysis !== undefined;
  }, [results]);

  return {
    results,
    progress,
    runBulkAnalysis,
    clearResults,
    getResultForStock,
    hasResult,
  };
}
