import { useState, useEffect, useCallback } from 'react';
import { fetchHistoricalData, fetchLiveOHLC, fetchIntradayCandles, getDateRange } from '../utils/api';
import type { OHLCData } from '../utils/indicators';
import type { Stock } from '../constants/stocks';
import type { Interval } from '../constants/intervals';

// Helper to get candle duration in seconds based on interval
function getCandleDuration(interval: Interval): number {
  const id = interval.id;
  if (id === '1m') return 60;
  if (id === '5m') return 300;
  if (id === '15m') return 900;
  if (id === '30m') return 1800;
  if (id === '1D') return 86400;
  if (id === '1W') return 86400 * 7;
  if (id === '1M') return 86400 * 30;
  return 86400; // Default to daily
}

interface UseStockDataReturn {
  data: OHLCData[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useStockData(stock: Stock, interval: Interval): UseStockDataReturn {
  const [data, setData] = useState<OHLCData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { fromDate, toDate } = getDateRange(interval);
      console.log(`[StockData] Fetching ${stock.symbol} ${interval.id}: ${fromDate} to ${toDate}`);
      
      // Fetch historical data
      const historicalData = await fetchHistoricalData(
        stock.instrumentKey,
        interval,
        fromDate,
        toDate
      );
      
      // Log the date range of returned historical data
      if (historicalData.length > 0) {
        const firstCandle = historicalData[0];
        const lastCandle = historicalData[historicalData.length - 1];
        console.log(`[StockData] Received ${historicalData.length} historical candles`);
        console.log(`[StockData] First candle: ${typeof firstCandle.time === 'number' ? new Date(firstCandle.time * 1000).toISOString() : firstCandle.time}`);
        console.log(`[StockData] Last candle: ${typeof lastCandle.time === 'number' ? new Date(lastCandle.time * 1000).toISOString() : lastCandle.time}`);
      } else {
        console.log(`[StockData] No historical candles returned!`);
      }
      
      // Determine if this is an intraday interval
      const isIntraday = interval.upstoxInterval === '1minute' || interval.upstoxInterval === '30minute';
      
      let result = historicalData;
      
      // For intraday intervals, fetch today's candles using the Intraday Candle API
      if (isIntraday) {
        console.log(`[StockData] Fetching today's intraday candles...`);
        const intradayCandles = await fetchIntradayCandles(stock.instrumentKey, interval);
        
        if (intradayCandles.length > 0) {
          console.log(`[StockData] Received ${intradayCandles.length} intraday candles for today`);
          
          // Get the last historical candle's time
          const lastHistoricalTime = historicalData.length > 0 
            ? (typeof historicalData[historicalData.length - 1].time === 'number' 
                ? historicalData[historicalData.length - 1].time 
                : 0)
            : 0;
          
          // Filter intraday candles to only include ones after the last historical candle
          // This avoids duplicates
          const newIntradayCandles = intradayCandles.filter(candle => {
            const candleTime = typeof candle.time === 'number' ? candle.time : 0;
            return candleTime > lastHistoricalTime;
          });
          
          console.log(`[StockData] Adding ${newIntradayCandles.length} new intraday candles after filtering duplicates`);
          
          // Merge historical + intraday candles
          result = [...historicalData, ...newIntradayCandles];
          console.log(`[StockData] Total candles after merge: ${result.length}`);
        }
        
        // Check if we need to add a current running candle
        // The Intraday API returns candles including the current running one with correct OHL
        const candleDurationSeconds = getCandleDuration(interval);
        const IST_OFFSET_SECONDS = 19800;
        const now = new Date();
        const nowSeconds = Math.floor(now.getTime() / 1000) + IST_OFFSET_SECONDS;
        const currentCandleStart = Math.floor(nowSeconds / candleDurationSeconds) * candleDurationSeconds;
        
        const lastCandle = result[result.length - 1];
        const lastCandleTime = typeof lastCandle?.time === 'number' ? lastCandle.time : 0;
        
        console.log(`[StockData] Last candle time: ${lastCandleTime}, Current candle should start: ${currentCandleStart}`);
        
        // Try to get live price from Live OHLC API (just for the close price)
        console.log(`[StockData] Fetching live OHLC for current price...`);
        const liveCandle = await fetchLiveOHLC(stock.instrumentKey, interval.upstoxInterval, isIntraday);
        const currentPrice = liveCandle?.close || 0;
        
        // Check if the last candle from Intraday API is the current running candle
        // Allow small tolerance for timing differences (within the same candle period)
        const isCurrentCandleFromAPI = lastCandleTime >= currentCandleStart - candleDurationSeconds && 
                                        lastCandleTime <= currentCandleStart;
        
        if (isCurrentCandleFromAPI && lastCandle) {
          // The Intraday API already returned the current running candle
          // Trust its OHL values (they're calculated from all trades in this period)
          // Only update Close with the live price if available
          if (currentPrice > 0) {
            result[result.length - 1] = {
              ...lastCandle,
              // Keep original Open from API (first trade of this candle period)
              open: lastCandle.open,
              // Update High/Low based on current price
              high: Math.max(lastCandle.high, currentPrice),
              low: Math.min(lastCandle.low, currentPrice),
              // Update Close with current price
              close: currentPrice,
            };
            console.log(`[StockData] Updated running candle - O:${lastCandle.open} H:${Math.max(lastCandle.high, currentPrice)} L:${Math.min(lastCandle.low, currentPrice)} C:${currentPrice}`);
          } else {
            console.log(`[StockData] Keeping running candle from API - O:${lastCandle.open} H:${lastCandle.high} L:${lastCandle.low} C:${lastCandle.close}`);
          }
        } else if (currentCandleStart > lastCandleTime) {
          // The current candle period hasn't started in the API yet
          // This can happen if we're at the very beginning of a new candle period
          // Create a new candle using current price for all values
          const priceToUse = currentPrice || lastCandle?.close || 0;
          if (priceToUse > 0) {
            const currentLiveCandle = {
              time: currentCandleStart,
              open: priceToUse,
              high: priceToUse,
              low: priceToUse,
              close: priceToUse,
              volume: 0,
            };
            result = [...result, currentLiveCandle];
            const candleTimeStr = new Date((currentCandleStart - IST_OFFSET_SECONDS) * 1000).toLocaleTimeString('en-IN');
            console.log(`[StockData] Created new running candle at ${candleTimeStr} with price ${priceToUse}`);
          }
        }
        
        console.log(`[StockData] Final total: ${result.length} candles`);
      } else {
        // For daily/weekly/monthly - use live OHLC to get the current day's candle
        const liveCandle = await fetchLiveOHLC(stock.instrumentKey, interval.upstoxInterval, isIntraday);
        
        if (liveCandle) {
          const lastCandle = historicalData[historicalData.length - 1];
          const lastHistoricalDate = typeof lastCandle?.time === 'string' ? lastCandle.time : '';
          const liveDate = typeof liveCandle.time === 'string' ? liveCandle.time : '';
          
          console.log(`[StockData] Last historical date: ${lastHistoricalDate}, Live date: ${liveDate}`);
          
          if (liveDate > lastHistoricalDate) {
            result = [...historicalData, liveCandle];
            console.log(`[StockData] Appended live candle. Total: ${result.length} candles`);
          } else if (liveDate === lastHistoricalDate) {
            result = [...historicalData];
            result[result.length - 1] = liveCandle;
            console.log(`[StockData] Updated last candle with live data`);
          }
        }
      }
      
      setData(result);
    } catch (err) {
      console.error(`[StockData] Error fetching data:`, err);
      setError(err instanceof Error ? err.message : 'Failed to fetch data');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [stock.instrumentKey, interval, stock.symbol]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
