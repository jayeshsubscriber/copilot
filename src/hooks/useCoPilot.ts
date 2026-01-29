// ==========================================
// CO-PILOT HOOK - ORCHESTRATES AI ANALYSIS
// ==========================================

import { useState, useCallback, useRef, useEffect } from 'react';
import type {
  OHLCData,
  CoPilotAnalysisInput,
  CoPilotAnalysisOutput,
  CoPilotState,
  CoPilotMode,
  CoPilotPreferences,
  AnalysisStatus,
  KeyLevels,
  MarketContext,
} from '../types/copilot';

// Indicator calculations
import {
  getCurrentEMA,
  getCurrentSMA,
  getCurrentRSI,
  getCurrentMACD,
  getCurrentVWAP,
  getCurrentATR,
  getCurrentADX,
  getCurrentStochastic,
  getCurrentSupertrend,
  getCurrentBollingerBands,
} from '../utils/indicators';

// Analysis utilities
import { calculateAllPivotPoints } from '../utils/pivotPoints';
import { detectAllPatterns } from '../utils/candlestickPatterns';
import { analyzeVolume } from '../utils/volumeAnalysis';
import { analyzeTrend } from '../utils/trendAnalysis';
import { analyzeGap } from '../utils/gapAnalysis';

// API service
import { analyzeMarket, analyzeMarketDeep } from '../services/geminiService';

// ===== DEFAULT STATE =====

const defaultPreferences: CoPilotPreferences = {
  riskPercent: 1,
  preferredRiskReward: 2,
  tradeStyle: 'all',
  selectedIndicators: ['vwap', 'ema', 'rsi', 'pivots'],
  minConfidenceThreshold: 60,
  enableAutoAnalysis: false,
  enableSoundAlerts: false,
  analysisInterval: '15m',  // Default to 15-minute for intraday analysis
};

const defaultState: CoPilotState = {
  mode: 'intraday',
  isEnabled: false,
  isPanelOpen: false,
  status: 'idle',
  lastAnalysis: null,
  lastAnalysisTime: null,
  error: null,
  preferences: defaultPreferences,
};

// ===== HOOK =====

interface UseCoPilotProps {
  currentData: OHLCData[];
  previousDayData?: OHLCData;
  symbol: string;
  interval: string;
  simulatedDateTime?: Date | null;  // For simulation mode
}

interface UseCoPilotReturn {
  state: CoPilotState;
  analysis: CoPilotAnalysisOutput | null;
  
  // Actions
  analyze: () => Promise<void>;
  analyzeDeep: (chartImage: string) => Promise<void>;
  
  // State management
  setMode: (mode: CoPilotMode) => void;
  setEnabled: (enabled: boolean) => void;
  togglePanel: () => void;
  updatePreferences: (prefs: Partial<CoPilotPreferences>) => void;
  clearAnalysis: () => void;
  
  // Computed data
  analysisInput: CoPilotAnalysisInput | null;
  isAnalyzing: boolean;
  hasError: boolean;
}

export function useCoPilot({
  currentData,
  previousDayData,
  symbol,
  interval,
  simulatedDateTime,
}: UseCoPilotProps): UseCoPilotReturn {
  // State
  const [state, setState] = useState<CoPilotState>(defaultState);
  
  // Refs for debouncing
  const lastAnalysisTimeRef = useRef<number>(0);
  const analysisInProgressRef = useRef<boolean>(false);
  
  // ===== PREPARE ANALYSIS INPUT =====
  
  const prepareAnalysisInput = useCallback((): CoPilotAnalysisInput | null => {
    if (!currentData || currentData.length < 50) {
      console.log('[CoPilot] Not enough data for analysis');
      return null;
    }

    try {
      const currentCandle = currentData[currentData.length - 1];
      
      // Calculate all indicators with error handling
      const ema9 = getCurrentEMA(currentData, 9);
      const ema20 = getCurrentEMA(currentData, 20);
      const ema50 = getCurrentEMA(currentData, 50);
      const sma200 = getCurrentSMA(currentData, 200);
      const vwap = getCurrentVWAP(currentData);
      const rsi = getCurrentRSI(currentData);
      const macd = getCurrentMACD(currentData);
      const atr = getCurrentATR(currentData);
      const adx = getCurrentADX(currentData);
      const stochastic = getCurrentStochastic(currentData);
      const supertrend = getCurrentSupertrend(currentData);
      const bollingerBands = getCurrentBollingerBands(currentData);

    // Calculate pivot points (need previous day data)
    let pivotPoints;
    if (previousDayData) {
      pivotPoints = calculateAllPivotPoints(
        previousDayData.high,
        previousDayData.low,
        previousDayData.close
      );
    } else {
      // Use first candle's data as fallback
      pivotPoints = calculateAllPivotPoints(
        currentData[0].high,
        currentData[0].low,
        currentData[0].close
      );
    }

    // Calculate key levels - pass interval for opening range calculation
    const keyLevels = calculateKeyLevels(currentData, previousDayData, interval, simulatedDateTime);

    // Gap analysis
    const gapAnalysis = previousDayData
      ? analyzeGap(previousDayData, currentData)
      : {
          gapType: 'flat' as const,
          gapPercent: 0,
          gapPoints: 0,
          gapFilled: false,
          gapFillLevel: currentData[0].open,
          currentVsGapFill: 0,
        };

    // Candlestick patterns
    const candlestickPatterns = detectAllPatterns(currentData);

    // Volume analysis
    const volumeAnalysis = analyzeVolume(currentData);

    // Trend analysis
    const trendAnalysis = analyzeTrend(currentData);

    // Market context (use simulated time if available)
    const context = getMarketContext(symbol, interval, simulatedDateTime);

    // Build the input
      // For intraday: send last 100 candles (enough for 3 days of 15m data)
      // This ensures AI has enough context for pattern recognition
      const analysisInput: CoPilotAnalysisInput = {
        currentCandle,
        recentCandles: currentData.slice(-100),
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
        preferences: state.preferences,
      };

      return analysisInput;
    } catch (error) {
      console.error('[CoPilot] Error preparing analysis input:', error);
      return null;
    }
  }, [currentData, previousDayData, symbol, interval, state.preferences, simulatedDateTime]);

  // ===== ANALYZE =====
  
  const analyze = useCallback(async () => {
    // Debounce: minimum 5 seconds between analyses
    const now = Date.now();
    if (now - lastAnalysisTimeRef.current < 5000) {
      console.log('[CoPilot] Debouncing analysis request');
      return;
    }

    // Prevent concurrent analyses
    if (analysisInProgressRef.current) {
      console.log('[CoPilot] Analysis already in progress');
      return;
    }

    const analysisInput = prepareAnalysisInput();
    if (!analysisInput) {
      setState(prev => ({
        ...prev,
        status: 'error',
        error: 'Not enough data for analysis',
      }));
      return;
    }

    // Log data being sent to AI
    // Note: Candle times have IST offset baked in, so use toUTCString for correct display
    console.log('[CoPilot] ======= DATA SENT TO AI =======');
    console.log('[CoPilot] Symbol:', analysisInput.context.symbol);
    console.log('[CoPilot] Interval:', analysisInput.context.interval);
    console.log('[CoPilot] Total candles:', currentData.length);
    console.log('[CoPilot] Simulated DateTime:', simulatedDateTime?.toLocaleString() || 'LIVE MODE');
    if (currentData.length > 0) {
      const firstCandle = currentData[0];
      const lastCandle = currentData[currentData.length - 1];
      // Use toUTCString because candle times have IST offset baked in (they display as IST when treated as UTC)
      console.log('[CoPilot] First candle time (IST):', typeof firstCandle.time === 'number' ? new Date(firstCandle.time * 1000).toUTCString() : firstCandle.time);
      console.log('[CoPilot] Last candle time (IST):', typeof lastCandle.time === 'number' ? new Date(lastCandle.time * 1000).toUTCString() : lastCandle.time);
      console.log('[CoPilot] Current candle (latest):', analysisInput.currentCandle);
    }
    console.log('[CoPilot] ================================');

    analysisInProgressRef.current = true;
    lastAnalysisTimeRef.current = now;

    setState(prev => ({
      ...prev,
      status: 'analyzing',
      error: null,
    }));

    try {
      const result = await analyzeMarket(analysisInput, state.mode, simulatedDateTime);

      setState(prev => ({
        ...prev,
        status: 'success',
        lastAnalysis: result,
        lastAnalysisTime: new Date(),
        error: null,
      }));

      console.log('[CoPilot] Analysis complete:', result.setups?.length || 0, 'setups', simulatedDateTime ? '(simulation mode)' : '');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Analysis failed';
      console.error('[CoPilot] Analysis error:', errorMessage);

      setState(prev => ({
        ...prev,
        status: 'error',
        error: errorMessage,
      }));
    } finally {
      analysisInProgressRef.current = false;
    }
  }, [prepareAnalysisInput, state.mode, simulatedDateTime]);

  // ===== DEEP ANALYZE (with chart image) =====
  
  const analyzeDeep = useCallback(async (chartImage: string) => {
    if (analysisInProgressRef.current) {
      console.log('[CoPilot] Analysis already in progress');
      return;
    }

    const analysisInput = prepareAnalysisInput();
    if (!analysisInput) {
      setState(prev => ({
        ...prev,
        status: 'error',
        error: 'Not enough data for analysis',
      }));
      return;
    }

    analysisInProgressRef.current = true;
    lastAnalysisTimeRef.current = Date.now();

    setState(prev => ({
      ...prev,
      status: 'analyzing',
      error: null,
    }));

    try {
      const result = await analyzeMarketDeep(analysisInput, chartImage, state.mode, simulatedDateTime);

      setState(prev => ({
        ...prev,
        status: 'success',
        lastAnalysis: result,
        lastAnalysisTime: new Date(),
        error: null,
      }));

      console.log('[CoPilot] Deep analysis complete', simulatedDateTime ? '(simulation mode)' : '');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Deep analysis failed';
      console.error('[CoPilot] Deep analysis error:', errorMessage);

      setState(prev => ({
        ...prev,
        status: 'error',
        error: errorMessage,
      }));
    } finally {
      analysisInProgressRef.current = false;
    }
  }, [prepareAnalysisInput, state.mode, simulatedDateTime]);

  // ===== STATE MANAGEMENT =====
  
  const setMode = useCallback((mode: CoPilotMode) => {
    setState(prev => ({ ...prev, mode }));
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    setState(prev => ({ ...prev, isEnabled: enabled }));
  }, []);

  const togglePanel = useCallback(() => {
    setState(prev => ({ ...prev, isPanelOpen: !prev.isPanelOpen }));
  }, []);

  const updatePreferences = useCallback((prefs: Partial<CoPilotPreferences>) => {
    setState(prev => ({
      ...prev,
      preferences: { ...prev.preferences, ...prefs },
    }));
  }, []);

  const clearAnalysis = useCallback(() => {
    setState(prev => ({
      ...prev,
      lastAnalysis: null,
      lastAnalysisTime: null,
      status: 'idle',
      error: null,
    }));
  }, []);

  // ===== AUTO-ANALYSIS ON NEW CANDLE =====
  
  const prevCandleCountRef = useRef<number>(0);
  
  useEffect(() => {
    // Only auto-analyze if enabled, panel is open, and we have enough data
    if (!state.isEnabled || !state.isPanelOpen || !state.preferences.enableAutoAnalysis) {
      return;
    }

    // Need at least 50 candles for analysis
    if (!currentData || currentData.length < 50) {
      return;
    }

    // Check if new candle formed (data length increased)
    const currentCandleCount = currentData.length;
    if (currentCandleCount > prevCandleCountRef.current && prevCandleCountRef.current > 0) {
      console.log('[CoPilot] New candle detected, triggering analysis');
      analyze();
    }
    
    prevCandleCountRef.current = currentCandleCount;
  }, [currentData?.length, state.isEnabled, state.isPanelOpen, state.preferences.enableAutoAnalysis, analyze]);

  // ===== COMPUTED VALUES =====
  
  // Only compute analysis input when there's sufficient data
  const analysisInput = currentData && currentData.length >= 50 ? prepareAnalysisInput() : null;
  const isAnalyzing = state.status === 'analyzing';
  const hasError = state.status === 'error';

  return {
    state,
    analysis: state.lastAnalysis,
    analyze,
    analyzeDeep,
    setMode,
    setEnabled,
    togglePanel,
    updatePreferences,
    clearAnalysis,
    analysisInput,
    isAnalyzing,
    hasError,
  };
}

// ===== HELPER FUNCTIONS =====

/**
 * Calculate key price levels from data
 * Properly identifies day boundaries and calculates levels accordingly
 * @param currentData Array of candle data
 * @param previousDayData Optional previous day candle for pivot calculations
 * @param interval Chart interval for opening range calculation
 * @param simulatedDateTime Optional simulated date for backtesting (determines "today")
 */
function calculateKeyLevels(
  currentData: OHLCData[],
  previousDayData?: OHLCData,
  interval?: string,
  simulatedDateTime?: Date | null
): KeyLevels {
  if (currentData.length === 0) {
    return {
      previousDayHigh: 0,
      previousDayLow: 0,
      previousDayClose: 0,
      previousDayOpen: 0,
      dayOpen: 0,
      dayHigh: 0,
      dayLow: 0,
      openingRangeHigh: 0,
      openingRangeLow: 0,
      openingRangeMid: 0,
      weekHigh: 0,
      weekLow: 0,
    };
  }

  // Helper to get date string from candle timestamp
  // Upstox timestamps are IST times stored as if they were UTC
  // So we interpret them directly without timezone conversion
  const getCandleDate = (candle: OHLCData): string => {
    const time = typeof candle.time === 'number' ? candle.time * 1000 : new Date(candle.time).getTime();
    const date = new Date(time);
    return date.toISOString().split('T')[0];
  };

  // Determine "today" - use simulated date if provided, otherwise last candle's date
  const lastCandle = currentData[currentData.length - 1];
  let currentDate: string;
  
  if (simulatedDateTime) {
    // Use simulated date as "today"
    // Convert to the same format as candle dates (treat as IST-as-UTC)
    // Note: simulatedDateTime is in local timezone (IST), need to extract just the date
    const simYear = simulatedDateTime.getFullYear();
    const simMonth = String(simulatedDateTime.getMonth() + 1).padStart(2, '0');
    const simDay = String(simulatedDateTime.getDate()).padStart(2, '0');
    currentDate = `${simYear}-${simMonth}-${simDay}`;
    console.log(`[KeyLevels] Using SIMULATED date as today: ${currentDate}`);
  } else {
    currentDate = getCandleDate(lastCandle);
    console.log(`[KeyLevels] Using LAST CANDLE date as today: ${currentDate}`);
  }

  // Separate candles by day
  const todayCandles: OHLCData[] = [];
  const previousDayCandles: OHLCData[] = [];
  let previousDate: string | null = null;

  for (const candle of currentData) {
    const candleDate = getCandleDate(candle);
    if (candleDate === currentDate) {
      todayCandles.push(candle);
    } else {
      // Track the most recent previous day
      if (!previousDate || candleDate > previousDate) {
        if (previousDate && candleDate !== previousDate) {
          // New previous day found, clear old data
          previousDayCandles.length = 0;
        }
        previousDate = candleDate;
      }
      if (candleDate === previousDate) {
        previousDayCandles.push(candle);
      }
    }
  }

  console.log(`[KeyLevels] Current date: ${currentDate}, Today candles: ${todayCandles.length}, Previous day (${previousDate}): ${previousDayCandles.length} candles`);

  // If simulating a date with no data, warn and use previous day as "today"
  if (simulatedDateTime && todayCandles.length === 0) {
    console.warn(`[KeyLevels] WARNING: No data for simulated date ${currentDate}. Using previous day data.`);
    // Shift: what was "previous day" becomes "today" for key levels
    // This handles cases where user simulates a date beyond available data
  }

  // Calculate TODAY's levels
  let dayOpen = todayCandles.length > 0 ? todayCandles[0].open : previousDayCandles[0]?.open ?? lastCandle.open;
  let dayHigh = -Infinity;
  let dayLow = Infinity;

  // Use today's candles if available, otherwise use the most recent day's candles
  const candlesForToday = todayCandles.length > 0 ? todayCandles : previousDayCandles;
  
  for (const candle of candlesForToday) {
    if (candle.high > dayHigh) dayHigh = candle.high;
    if (candle.low < dayLow) dayLow = candle.low;
  }

  // Fallback if still no candles
  if (dayHigh === -Infinity) dayHigh = lastCandle.high;
  if (dayLow === Infinity) dayLow = lastCandle.low;

  // Calculate PREVIOUS DAY's levels from actual previous day candles
  let prevDayHigh = -Infinity;
  let prevDayLow = Infinity;
  let prevDayOpen = previousDayCandles.length > 0 ? previousDayCandles[0].open : dayOpen;
  let prevDayClose = previousDayCandles.length > 0 ? previousDayCandles[previousDayCandles.length - 1].close : dayOpen;

  for (const candle of previousDayCandles) {
    if (candle.high > prevDayHigh) prevDayHigh = candle.high;
    if (candle.low < prevDayLow) prevDayLow = candle.low;
  }

  // Fallback if no previous day data
  if (prevDayHigh === -Infinity) prevDayHigh = previousDayData?.high ?? dayHigh;
  if (prevDayLow === Infinity) prevDayLow = previousDayData?.low ?? dayLow;

  // Opening range calculation - depends on interval
  // For intraday: first 15-30 minutes of TODAY
  // 1m interval: first 15-30 candles
  // 5m interval: first 3-6 candles
  // 15m interval: first 1-2 candles
  // 30m interval: first 1 candle (30 min)
  // Daily/Weekly: N/A
  let openingRangeCandles = 1;
  if (interval) {
    if (interval.includes('1m') || interval === '1minute') openingRangeCandles = 30; // 30 min
    else if (interval.includes('5m') || interval === '5minute') openingRangeCandles = 6; // 30 min
    else if (interval.includes('15m')) openingRangeCandles = 2; // 30 min
    else if (interval.includes('30m') || interval === '30minute') openingRangeCandles = 1; // 30 min
    else openingRangeCandles = 1;
  }

  const orCandles = candlesForToday.slice(0, Math.min(openingRangeCandles, candlesForToday.length));
  let openingRangeHigh = -Infinity;
  let openingRangeLow = Infinity;

  for (const candle of orCandles) {
    if (candle.high > openingRangeHigh) openingRangeHigh = candle.high;
    if (candle.low < openingRangeLow) openingRangeLow = candle.low;
  }

  // Fallback if no opening range data
  if (openingRangeHigh === -Infinity) openingRangeHigh = dayOpen;
  if (openingRangeLow === Infinity) openingRangeLow = dayOpen;

  const openingRangeMid = (openingRangeHigh + openingRangeLow) / 2;

  // Calculate week high/low from all available data
  let weekHigh = -Infinity;
  let weekLow = Infinity;
  for (const candle of currentData) {
    if (candle.high > weekHigh) weekHigh = candle.high;
    if (candle.low < weekLow) weekLow = candle.low;
  }

  console.log(`[KeyLevels] Today: Open=${dayOpen}, High=${dayHigh}, Low=${dayLow}`);
  console.log(`[KeyLevels] Previous Day: High=${prevDayHigh}, Low=${prevDayLow}, Close=${prevDayClose}`);
  console.log(`[KeyLevels] Opening Range (${orCandles.length} candles): High=${openingRangeHigh}, Low=${openingRangeLow}`);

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
    openingRangeMid,
    weekHigh,
    weekLow,
  };
}

/**
 * Get market context information
 * @param symbol Stock symbol
 * @param interval Chart interval
 * @param simulatedDateTime Optional simulated date/time for backtesting
 */
function getMarketContext(
  symbol: string, 
  interval: string, 
  simulatedDateTime?: Date | null
): MarketContext {
  // Use simulated time if provided, otherwise use current time
  const referenceTime = simulatedDateTime || new Date();
  const hours = referenceTime.getHours();
  const minutes = referenceTime.getMinutes();
  const timeString = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;

  // NSE trading hours: 9:15 AM - 3:30 PM IST
  const marketOpenMinutes = 9 * 60 + 15; // 9:15 AM
  const marketCloseMinutes = 15 * 60 + 30; // 3:30 PM
  const currentMinutes = hours * 60 + minutes;

  const minutesSinceOpen = Math.max(0, currentMinutes - marketOpenMinutes);

  // Determine market status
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
