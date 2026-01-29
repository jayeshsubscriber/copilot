// ==========================================
// CO-PILOT DATA HOOK
// Fetches data specifically for Co-Pilot analysis
// Independent of chart interval
// ==========================================

import { useState, useEffect, useCallback } from 'react';
import { fetchHistoricalData, fetchIntradayCandles, getDateRange } from '../utils/api';
import type { OHLCData } from '../utils/indicators';
import type { Stock } from '../constants/stocks';
import type { Interval } from '../constants/intervals';
import type { AnalysisInterval, CoPilotMode } from '../types/copilot';
import { INTERVALS } from '../constants/intervals';

interface UseCoPilotDataReturn {
  data: OHLCData[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  interval: string;  // The actual interval used (e.g., '15m')
}

/**
 * Filter data to last N trading days up to a reference date
 * Trading days = days that have candles (excludes weekends/holidays)
 * @param data - All candle data
 * @param days - Number of trading days to include
 * @param referenceDate - The date to count back from (defaults to latest in data)
 */
function filterToLastNDays(
  data: OHLCData[], 
  days: number, 
  referenceDate?: Date | null
): OHLCData[] {
  if (data.length === 0) return data;

  // Get unique trading days from the data
  const tradingDaysMap = new Map<string, number>(); // date string -> timestamp
  for (const candle of data) {
    const time = typeof candle.time === 'number' ? candle.time * 1000 : new Date(candle.time).getTime();
    const date = new Date(time).toISOString().split('T')[0];
    if (!tradingDaysMap.has(date)) {
      tradingDaysMap.set(date, time);
    }
  }

  // Sort days descending
  const sortedDays = Array.from(tradingDaysMap.keys()).sort().reverse();
  
  // If reference date is provided, filter to days up to and including that date
  let relevantDays = sortedDays;
  if (referenceDate) {
    // Use local date components (which are IST for Indian users) to match Upstox's IST-as-UTC format
    const refYear = referenceDate.getFullYear();
    const refMonth = String(referenceDate.getMonth() + 1).padStart(2, '0');
    const refDay = String(referenceDate.getDate()).padStart(2, '0');
    const refDateStr = `${refYear}-${refMonth}-${refDay}`;
    console.log(`[CoPilotData] Reference date (local): ${refDateStr}`);
    
    // Find days that are on or before the reference date
    relevantDays = sortedDays.filter(d => d <= refDateStr);
    console.log(`[CoPilotData] Days on/before reference: ${relevantDays.length}`);
  }
  
  // Get the last N trading days from the relevant days
  const daysToInclude = new Set(relevantDays.slice(0, days));
  
  console.log(`[CoPilotData] Filtering to last ${days} trading days. Available: ${relevantDays.length}, Included: ${daysToInclude.size}`);
  console.log(`[CoPilotData] Days included: ${Array.from(daysToInclude).join(', ')}`);

  // Filter candles to only include these days
  return data.filter(candle => {
    const time = typeof candle.time === 'number' ? candle.time * 1000 : new Date(candle.time).getTime();
    const date = new Date(time).toISOString().split('T')[0];
    return daysToInclude.has(date);
  });
}

/**
 * Get the interval config for Co-Pilot analysis
 */
function getCoPilotInterval(analysisInterval: AnalysisInterval): Interval {
  const intervalConfig = INTERVALS.find(i => i.id === analysisInterval);
  if (!intervalConfig) {
    // Fallback to 15m
    return INTERVALS.find(i => i.id === '15m')!;
  }
  return intervalConfig;
}

/**
 * Hook to fetch data specifically for Co-Pilot analysis
 * 
 * - For intraday mode: Fetches 5m or 15m data (based on preference), last 3 days
 * - Independent of what's displayed on the chart
 * - When simulatedDateTime is provided, filters to 3 days up to that date
 */
export function useCoPilotData(
  stock: Stock,
  mode: CoPilotMode,
  analysisInterval: AnalysisInterval,
  simulatedDateTime?: Date | null
): UseCoPilotDataReturn {
  const [data, setData] = useState<OHLCData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Determine the interval based on mode
  const getEffectiveInterval = useCallback((): Interval => {
    if (mode === 'intraday') {
      return getCoPilotInterval(analysisInterval);
    }
    // For other modes, we'll handle later (for now, use daily)
    return INTERVALS.find(i => i.id === '1D')!;
  }, [mode, analysisInterval]);

  // Determine how many days of data to fetch based on mode
  const getDaysToFetch = useCallback((): number => {
    switch (mode) {
      case 'intraday':
        return 3;  // Last 3 trading days
      case 'positional':
        return 30; // Not implementing yet
      case 'swing':
        return 90; // Not implementing yet
      case 'long_term':
        return 365; // Not implementing yet
      default:
        return 3;
    }
  }, [mode]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const interval = getEffectiveInterval();
      const { fromDate, toDate } = getDateRange(interval);
      
      console.log(`[CoPilotData] Fetching ${interval.id} data for ${stock.symbol} (mode: ${mode})`);
      console.log(`[CoPilotData] Date range: ${fromDate} to ${toDate}`);
      if (simulatedDateTime) {
        console.log(`[CoPilotData] Simulation mode - reference date: ${simulatedDateTime.toISOString()}`);
      }

      // Fetch historical data
      let result = await fetchHistoricalData(
        stock.instrumentKey,
        interval,
        fromDate,
        toDate
      );
      
      // For intraday intervals, also fetch today's candles
      const isIntraday = interval.upstoxInterval === '1minute' || interval.upstoxInterval === '30minute';
      if (isIntraday && !simulatedDateTime) {
        console.log(`[CoPilotData] Fetching today's intraday candles...`);
        const intradayCandles = await fetchIntradayCandles(stock.instrumentKey, interval);
        
        if (intradayCandles.length > 0) {
          console.log(`[CoPilotData] Received ${intradayCandles.length} intraday candles for today`);
          
          // Get the last historical candle's time
          const lastHistoricalTime = result.length > 0 
            ? (typeof result[result.length - 1].time === 'number' 
                ? result[result.length - 1].time 
                : 0)
            : 0;
          
          // Filter intraday candles to only include ones after the last historical candle
          const newIntradayCandles = intradayCandles.filter(candle => {
            const candleTime = typeof candle.time === 'number' ? candle.time : 0;
            return candleTime > lastHistoricalTime;
          });
          
          console.log(`[CoPilotData] Adding ${newIntradayCandles.length} new intraday candles after filtering duplicates`);
          result = [...result, ...newIntradayCandles];
        }
      }

      // For intraday mode, filter to last 3 trading days (relative to simulated date if provided)
      if (mode === 'intraday') {
        const daysToKeep = getDaysToFetch();
        const filteredData = filterToLastNDays(result, daysToKeep, simulatedDateTime);
        console.log(`[CoPilotData] Filtered from ${result.length} to ${filteredData.length} candles (last ${daysToKeep} days)`);
        setData(filteredData);
      } else {
        setData(result);
      }
    } catch (err) {
      console.error('[CoPilotData] Error fetching data:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch Co-Pilot data');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [stock.instrumentKey, mode, getEffectiveInterval, getDaysToFetch, simulatedDateTime]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { 
    data, 
    loading, 
    error, 
    refetch: fetchData,
    interval: getEffectiveInterval().id,
  };
}
