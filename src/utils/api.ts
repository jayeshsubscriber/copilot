import type { OHLCData } from './indicators';
import type { Interval } from '../constants/intervals';

export interface UpstoxCandle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  openInterest: number;
}

// Aggregate 1-minute candles into larger timeframes (5m, 15m, etc.)
function aggregateCandles(candles: OHLCData[], minutes: number): OHLCData[] {
  if (candles.length === 0 || minutes <= 1) return candles;
  
  const aggregated: OHLCData[] = [];
  let currentGroup: OHLCData[] = [];
  let groupStartTime: number | null = null;
  
  for (const candle of candles) {
    const candleTime = typeof candle.time === 'number' ? candle.time : parseInt(candle.time);
    const candleMinute = Math.floor(candleTime / 60);
    const groupMinute = Math.floor(candleMinute / minutes) * minutes;
    const expectedGroupStart = groupMinute * 60;
    
    if (groupStartTime === null) {
      groupStartTime = expectedGroupStart;
    }
    
    if (expectedGroupStart !== groupStartTime && currentGroup.length > 0) {
      // Aggregate the current group
      aggregated.push({
        time: groupStartTime,
        open: currentGroup[0].open,
        high: Math.max(...currentGroup.map(c => c.high)),
        low: Math.min(...currentGroup.map(c => c.low)),
        close: currentGroup[currentGroup.length - 1].close,
        volume: currentGroup.reduce((sum, c) => sum + c.volume, 0),
      });
      currentGroup = [];
      groupStartTime = expectedGroupStart;
    }
    
    currentGroup.push(candle);
  }
  
  // Don't forget the last group
  if (currentGroup.length > 0 && groupStartTime !== null) {
    aggregated.push({
      time: groupStartTime,
      open: currentGroup[0].open,
      high: Math.max(...currentGroup.map(c => c.high)),
      low: Math.min(...currentGroup.map(c => c.low)),
      close: currentGroup[currentGroup.length - 1].close,
      volume: currentGroup.reduce((sum, c) => sum + c.volume, 0),
    });
  }
  
  return aggregated;
}

export async function fetchHistoricalData(
  instrumentKey: string,
  interval: Interval,
  fromDate: string,
  toDate: string
): Promise<OHLCData[]> {
  try {
    const encodedKey = encodeURIComponent(instrumentKey);
    const url = `/api/historical/${encodedKey}/${interval.upstoxInterval}/${toDate}/${fromDate}`;
    
    console.log(`[API] Requesting: ${url}`);
    console.log(`[API] Date range: ${fromDate} to ${toDate}`);
    
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    if (data.status !== 'success' || !data.data?.candles) {
      console.error('[API] Invalid response:', data);
      throw new Error('Invalid response format');
    }
    
    // Log raw data info
    const rawCandles = data.data.candles;
    console.log(`[API] Received ${rawCandles.length} raw candles from Upstox`);
    if (rawCandles.length > 0) {
      console.log(`[API] First raw candle timestamp: ${rawCandles[rawCandles.length - 1][0]}`);
      console.log(`[API] Last raw candle timestamp: ${rawCandles[0][0]}`);
    }

    // Transform Upstox data to our format
    // Upstox returns: [timestamp, open, high, low, close, volume, open_interest]
    const isIntraday = interval.upstoxInterval === '1minute' || interval.upstoxInterval === '30minute';
    
    // IST offset: +5:30 = 19800 seconds
    // Lightweight Charts displays Unix timestamps as UTC, so we add IST offset
    // to make times display correctly for Indian market hours (9:15 AM - 3:30 PM IST)
    const IST_OFFSET_SECONDS = 19800;
    
    let candles: OHLCData[] = data.data.candles
      .map((candle: (string | number)[]) => {
        const timestamp = candle[0].toString();
        let time: string | number;
        
        if (isIntraday) {
          // For intraday, use Unix timestamp as number
          // Add IST offset so chart displays Indian market times correctly
          const date = new Date(timestamp);
          time = Math.floor(date.getTime() / 1000) + IST_OFFSET_SECONDS;
        } else {
          // For daily and above, use date string format (YYYY-MM-DD)
          time = timestamp.split('T')[0];
        }
        
        return {
          time,
          open: candle[1] as number,
          high: candle[2] as number,
          low: candle[3] as number,
          close: candle[4] as number,
          volume: candle[5] as number,
        };
      })
      .sort((a: OHLCData, b: OHLCData) => {
        // Sort by time ascending
        if (typeof a.time === 'number' && typeof b.time === 'number') {
          return a.time - b.time;
        }
        return a.time.toString().localeCompare(b.time.toString());
      });

    // Aggregate candles if needed (for 5m, 15m intervals derived from 1-minute data)
    if (interval.aggregateMinutes && interval.aggregateMinutes > 1) {
      candles = aggregateCandles(candles, interval.aggregateMinutes);
    }

    return candles;
  } catch (error) {
    console.error('Error fetching historical data:', error);
    throw error;
  }
}

// Helper to format date as YYYY-MM-DD
export function formatDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Fetch intraday candles for the current trading day using V3 API
 * This returns ALL candles from 9:15 AM to the current time
 * 
 * @param instrumentKey - The instrument key
 * @param interval - The interval config
 * @returns Array of OHLC data for today
 */
export async function fetchIntradayCandles(
  instrumentKey: string,
  interval: Interval
): Promise<OHLCData[]> {
  try {
    const encodedKey = encodeURIComponent(instrumentKey);
    
    // Determine the unit and interval for V3 API
    // For intraday intervals like 1m, 5m, 15m, 30m - use minutes
    let unit = 'minutes';
    let apiInterval = '1';
    
    // Check if interval needs aggregation (5m, 15m from 1-minute base)
    if (interval.aggregateMinutes && interval.aggregateMinutes > 1) {
      // Use the aggregateMinutes directly as the V3 API supports custom intervals
      apiInterval = interval.aggregateMinutes.toString();
    } else if (interval.upstoxInterval === '30minute') {
      apiInterval = '30';
    } else if (interval.upstoxInterval === '1minute') {
      apiInterval = '1';
    }
    
    const url = `/api/intraday/${encodedKey}/${unit}/${apiInterval}`;
    
    console.log(`[API] Fetching intraday candles: ${url}`);
    
    const response = await fetch(url);
    
    if (!response.ok) {
      console.error(`[API] Intraday candles error: ${response.status}`);
      return [];
    }
    
    const data = await response.json();
    
    if (data.status !== 'success' || !data.data?.candles) {
      console.log('[API] No intraday candles available');
      return [];
    }
    
    const rawCandles = data.data.candles;
    console.log(`[API] Received ${rawCandles.length} intraday candles for today`);
    
    // IST offset for proper display
    const IST_OFFSET_SECONDS = 19800;
    
    // Transform to our format
    const candles: OHLCData[] = rawCandles
      .map((candle: (string | number)[]) => {
        const timestamp = candle[0].toString();
        const date = new Date(timestamp);
        const time = Math.floor(date.getTime() / 1000) + IST_OFFSET_SECONDS;
        
        return {
          time,
          open: candle[1] as number,
          high: candle[2] as number,
          low: candle[3] as number,
          close: candle[4] as number,
          volume: candle[5] as number,
        };
      })
      .sort((a: OHLCData, b: OHLCData) => {
        // Sort by time ascending
        if (typeof a.time === 'number' && typeof b.time === 'number') {
          return a.time - b.time;
        }
        return 0;
      });
    
    if (candles.length > 0) {
      const firstTime = new Date((candles[0].time as number - IST_OFFSET_SECONDS) * 1000);
      const lastTime = new Date((candles[candles.length - 1].time as number - IST_OFFSET_SECONDS) * 1000);
      console.log(`[API] Intraday range: ${firstTime.toISOString()} to ${lastTime.toISOString()}`);
    }
    
    return candles;
  } catch (error) {
    console.error('[API] Error fetching intraday candles:', error);
    return [];
  }
}

// Live OHLC response from Upstox V3 API
interface LiveOHLCResponse {
  status: string;
  data: {
    [key: string]: {
      last_price: number;
      instrument_token: string;
      prev_ohlc: {
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
        ts: number;
      };
      live_ohlc: {
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
        ts: number;
      };
    };
  };
}

/**
 * Fetch live OHLC data from Upstox V3 API
 * This provides the current (live) candle that historical API doesn't have
 * 
 * @param instrumentKey - The instrument key
 * @param interval - The upstox interval (1minute, 30minute, day, week, month)
 * @param isIntraday - Whether this is an intraday interval (affects time format)
 */
export async function fetchLiveOHLC(
  instrumentKey: string,
  interval: string,
  isIntraday: boolean = true
): Promise<OHLCData | null> {
  try {
    const encodedKey = encodeURIComponent(instrumentKey);
    
    // Map interval to Upstox V3 format (I1 = 1min, I30 = 30min, 1d = daily)
    let upstoxInterval = '1d';
    if (interval === '1minute' || interval.includes('1m') || interval.includes('5m') || interval.includes('15m')) {
      upstoxInterval = 'I1';
    } else if (interval === '30minute' || interval.includes('30m')) {
      upstoxInterval = 'I30';
    }
    
    const url = `/api/ohlc/${encodedKey}/${upstoxInterval}`;
    console.log(`[API] Fetching live OHLC: ${url}`);
    
    const response = await fetch(url);
    
    if (!response.ok) {
      console.error(`[API] Live OHLC error: ${response.status}`);
      return null;
    }
    
    const data: LiveOHLCResponse = await response.json();
    
    if (data.status !== 'success' || !data.data) {
      console.error('[API] Invalid live OHLC response:', data);
      return null;
    }
    
    // Get the first (and usually only) instrument data
    const instrumentData = Object.values(data.data)[0];
    if (!instrumentData || !instrumentData.live_ohlc) {
      console.log('[API] No live OHLC data available');
      return null;
    }
    
    const liveOhlc = instrumentData.live_ohlc;
    
    console.log(`[API] Live OHLC: time=${new Date(liveOhlc.ts).toISOString()}, close=${liveOhlc.close}`);
    
    // Format time based on whether it's intraday or daily
    let time: number | string;
    if (isIntraday) {
      // For intraday: use Unix timestamp with IST offset
      const IST_OFFSET_SECONDS = 19800;
      time = Math.floor(liveOhlc.ts / 1000) + IST_OFFSET_SECONDS;
    } else {
      // For daily/weekly/monthly: use date string format (YYYY-MM-DD)
      // The API returns timestamp in IST, so we need to format in IST (not UTC)
      // Using local date components to get the correct date in IST
      const date = new Date(liveOhlc.ts);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      time = `${year}-${month}-${day}`;
      console.log(`[API] Daily candle date: ${time} (from ts=${liveOhlc.ts})`);
    }
    
    return {
      time,
      open: liveOhlc.open,
      high: liveOhlc.high,
      low: liveOhlc.low,
      close: liveOhlc.close,
      volume: liveOhlc.volume,
    };
  } catch (error) {
    console.error('[API] Error fetching live OHLC:', error);
    return null;
  }
}

// Get date range based on interval
export function getDateRange(interval: Interval): { fromDate: string; toDate: string } {
  const toDate = new Date();
  const fromDate = new Date();
  
  // Different date ranges based on interval type
  if (interval.upstoxInterval === '1minute') {
    // Last 30 days for 1-minute (API limit)
    // This also applies to 5m and 15m which aggregate from 1-minute data
    fromDate.setDate(fromDate.getDate() - 30);
  } else if (interval.upstoxInterval === '30minute') {
    // Last 3 months for 30-minute (API limit - not 1 year as documented)
    fromDate.setMonth(fromDate.getMonth() - 3);
  } else {
    // For day, week, month - from Jan 1, 2023
    const jan2023 = new Date('2023-01-01');
    
    // Use Jan 2023 as the start date
    fromDate.setTime(jan2023.getTime());
  }

  return {
    fromDate: formatDate(fromDate),
    toDate: formatDate(toDate),
  };
}
