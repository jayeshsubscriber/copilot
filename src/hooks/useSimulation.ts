// ==========================================
// SIMULATION / BACKTESTING HOOK
// ==========================================

import { useState, useCallback, useMemo, useEffect } from 'react';
// Define types locally to avoid import issues
interface SimulationState {
  isActive: boolean;
  simulatedDateTime: Date | null;
  currentIndex: number;
  totalCandles: number;
}

interface SimulationConfig {
  date: string;
  time: string;
}

interface OHLCData {
  time: string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

interface UseSimulationProps {
  fullData: OHLCData[];
  interval: string;
  onSimulationChange?: (filteredData: OHLCData[], simulatedDateTime: Date | null) => void;
}

interface UseSimulationReturn {
  // State
  simulationState: SimulationState;
  isSimulationActive: boolean;
  simulatedDateTime: Date | null;
  
  // Filtered data
  filteredData: OHLCData[];
  
  // Actions
  startSimulation: (config: SimulationConfig) => void;
  stopSimulation: () => void;
  stepForward: () => boolean;  // Returns true if there are more candles
  
  // Helpers
  canStepForward: boolean;
  getSimulationDisplayText: () => string;
  
  // Validation
  validateDate: (date: string, time: string) => { valid: boolean; error?: string };
  getDateRange: () => { minDate: Date | null; maxDate: Date | null };
}

// IST offset in seconds (5 hours 30 minutes) - same as used in api.ts
const IST_OFFSET_SECONDS = 19800;

/**
 * Parse time string from candle data to timestamp (milliseconds)
 * Note: Candle times for intraday data have IST offset added to them
 */
function parseTimeToTimestamp(time: string | number): number {
  if (typeof time === 'number') {
    // Unix timestamp (seconds) - convert to milliseconds
    // The candle times already have IST offset baked in
    return time * 1000;
  }
  // ISO string or date string
  return new Date(time).getTime();
}

/**
 * Convert local time to candle-compatible timestamp
 * Candles have IST offset added, so we need to match that format
 */
function localTimeToCandelTimestamp(localDate: Date): number {
  // Get UTC timestamp in seconds
  const utcSeconds = Math.floor(localDate.getTime() / 1000);
  // Add IST offset to match candle format, then convert to milliseconds
  return (utcSeconds + IST_OFFSET_SECONDS) * 1000;
}

/**
 * Parse time string from candle data to Date object
 */
function parseTimeToDate(time: string | number): Date {
  return new Date(parseTimeToTimestamp(time));
}

/**
 * Get interval duration in milliseconds
 */
function getIntervalDurationMs(interval: string): number {
  switch (interval) {
    case '1m':
    case '1minute':
      return 1 * 60 * 1000;
    case '5m':
    case '5minute':
      return 5 * 60 * 1000;
    case '15m':
    case '15minute':
      return 15 * 60 * 1000;
    case '30m':
    case '30minute':
      return 30 * 60 * 1000;
    case '1D':
    case 'day':
      return 24 * 60 * 60 * 1000;
    case '1W':
    case 'week':
      return 7 * 24 * 60 * 60 * 1000;
    case '1M':
    case 'month':
      return 30 * 24 * 60 * 60 * 1000; // Approximate
    default:
      return 15 * 60 * 1000; // Default to 15m
  }
}

/**
 * Check if a candle is complete (fully formed) at the simulated time
 * A candle is complete if its END time is <= simulated time
 */
function isCandleComplete(candleStartTime: number, simulatedTime: number, interval: string): boolean {
  const intervalDuration = getIntervalDurationMs(interval);
  const candleEndTime = candleStartTime + intervalDuration;
  
  // For daily candles, we need special handling - only show previous days
  if (interval === '1D' || interval === 'day') {
    const candleDate = new Date(candleStartTime);
    const simDate = new Date(simulatedTime);
    // Compare dates only (not time)
    return candleDate.toDateString() !== simDate.toDateString() && candleEndTime <= simulatedTime;
  }
  
  return candleEndTime <= simulatedTime;
}

/**
 * Get the end time of a candle as a Date object
 */
function getCandleEndTime(candleTime: Date, interval: string): Date {
  const intervalDuration = getIntervalDurationMs(interval);
  return new Date(candleTime.getTime() + intervalDuration);
}

export function useSimulation({
  fullData,
  interval,
  onSimulationChange,
}: UseSimulationProps): UseSimulationReturn {
  
  const [simulationState, setSimulationState] = useState<SimulationState>({
    isActive: false,
    simulatedDateTime: null,
    currentIndex: 0,
    totalCandles: 0,
  });

  /**
   * Re-filter data when interval or fullData changes during active simulation
   */
  useEffect(() => {
    if (!simulationState.isActive || !simulationState.simulatedDateTime) {
      return;
    }
    
    console.log('[Simulation] Data or interval changed, re-filtering...');
    
    // Re-filter data with new interval/data - show candles up to simulated time
    const completedCandles = filterDataForSimulation(simulationState.simulatedDateTime);
    
    if (completedCandles.length === 0) {
      console.warn('[Simulation] No completed candles after re-filter');
      return;
    }
    
    // Update state - show all candles up to simulated time, Forward can reveal more
    const newIndex = completedCandles.length - 1;
    
    setSimulationState(prev => ({
      ...prev,
      currentIndex: newIndex,
      totalCandles: fullData.length, // Total from full dataset for Forward button
    }));
    
    // Notify parent component with candles up to simulated time
    onSimulationChange?.(completedCandles, simulationState.simulatedDateTime);
  }, [fullData, interval]); // Re-run when data or interval changes

  /**
   * Get the date range of available data
   */
  const getDateRange = useCallback((): { minDate: Date | null; maxDate: Date | null } => {
    if (!fullData || fullData.length === 0) {
      return { minDate: null, maxDate: null };
    }
    
    const minDate = parseTimeToDate(fullData[0].time);
    const maxDate = parseTimeToDate(fullData[fullData.length - 1].time);
    
    return { minDate, maxDate };
  }, [fullData]);

  /**
   * Validate the entered date and time
   */
  const validateDate = useCallback((date: string, time: string): { valid: boolean; error?: string } => {
    if (!date) {
      return { valid: false, error: 'Please enter a date' };
    }
    
    if (!time) {
      return { valid: false, error: 'Please enter a time' };
    }
    
    // Parse date and time - ensure local timezone
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes] = time.split(':').map(Number);
    const selectedDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);
    
    if (isNaN(selectedDateTime.getTime())) {
      return { valid: false, error: 'Invalid date or time format' };
    }
    
    const { minDate, maxDate } = getDateRange();
    
    if (!minDate || !maxDate) {
      return { valid: false, error: 'No data available' };
    }
    
    if (selectedDateTime < minDate) {
      return { valid: false, error: `Date must be after ${minDate.toLocaleDateString()}` };
    }
    
    const now = new Date();
    if (selectedDateTime > now) {
      return { valid: false, error: 'Cannot simulate future dates' };
    }
    
    return { valid: true };
  }, [getDateRange]);

  /**
   * Filter data based on simulated date/time
   * Only returns COMPLETED candles
   */
  const filterDataForSimulation = useCallback((simulatedDateTime: Date, maxIndex?: number): OHLCData[] => {
    if (!fullData || fullData.length === 0) {
      return [];
    }
    
    // Convert simulated time to candle-compatible format (with IST offset)
    const simulatedTimestamp = localTimeToCandelTimestamp(simulatedDateTime);
    const completedCandles: OHLCData[] = [];
    const intervalDuration = getIntervalDurationMs(interval);
    
    console.log('[Simulation] ======= FILTER START =======');
    console.log('[Simulation] Simulated time (local):', simulatedDateTime.toLocaleString());
    console.log('[Simulation] Simulated timestamp (adjusted for candle format):', simulatedTimestamp);
    console.log('[Simulation] Interval:', interval);
    console.log('[Simulation] Interval duration (ms):', intervalDuration);
    console.log('[Simulation] Total candles in data:', fullData.length);
    
    // Log a few candles near the end to debug
    if (fullData.length > 0) {
      const lastFew = fullData.slice(-5);
      console.log('[Simulation] Last 5 candles in data:');
      lastFew.forEach((c, i) => {
        const ts = parseTimeToTimestamp(c.time);
        const endTime = ts + intervalDuration;
        console.log(`  [${fullData.length - 5 + i}] Candle ts: ${ts}, End ts: ${endTime}, Simulated ts: ${simulatedTimestamp}, Would include: ${endTime <= simulatedTimestamp}`);
      });
    }
    
    for (let i = 0; i < fullData.length; i++) {
      const candle = fullData[i];
      const candleTimestamp = parseTimeToTimestamp(candle.time);
      
      if (isCandleComplete(candleTimestamp, simulatedTimestamp, interval)) {
        completedCandles.push(candle);
      }
    }
    
    console.log('[Simulation] Completed candles found:', completedCandles.length);
    if (completedCandles.length > 0) {
      const lastCandle = completedCandles[completedCandles.length - 1];
      const lastTs = parseTimeToTimestamp(lastCandle.time);
      console.log('[Simulation] Last included candle ts:', lastTs);
    }
    console.log('[Simulation] ======= FILTER END =======');
    
    // If maxIndex is specified, limit to that index
    if (maxIndex !== undefined && maxIndex < completedCandles.length) {
      return completedCandles.slice(0, maxIndex + 1);
    }
    
    return completedCandles;
  }, [fullData, interval]);

  /**
   * Start simulation with given config
   */
  const startSimulation = useCallback((config: SimulationConfig) => {
    const { date, time } = config;
    
    // Parse date and time - ensure local timezone
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes] = time.split(':').map(Number);
    const simulatedDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);
    
    console.log('[Simulation] Starting simulation for:', {
      input: { date, time },
      parsed: simulatedDateTime.toISOString(),
      localString: simulatedDateTime.toLocaleString(),
    });
    
    // Get all completed candles up to simulated time
    const completedCandles = filterDataForSimulation(simulatedDateTime);
    
    if (completedCandles.length === 0) {
      console.warn('[Simulation] No completed candles found for the selected date/time');
      console.log('[Simulation] First candle in data:', fullData[0]?.time);
      console.log('[Simulation] Last candle in data:', fullData[fullData.length - 1]?.time);
      return;
    }
    
    // Show ALL completed candles up to simulated time
    // Forward button will reveal candles BEYOND the simulated time
    setSimulationState({
      isActive: true,
      simulatedDateTime,
      currentIndex: completedCandles.length - 1,
      totalCandles: fullData.length, // Total candles in full dataset (for Forward to reveal)
    });
    
    // Notify parent component with all candles up to simulated time
    onSimulationChange?.(completedCandles, simulatedDateTime);
  }, [filterDataForSimulation, onSimulationChange]);

  /**
   * Stop simulation and return to live data
   */
  const stopSimulation = useCallback(() => {
    setSimulationState({
      isActive: false,
      simulatedDateTime: null,
      currentIndex: 0,
      totalCandles: 0,
    });
    
    // Notify parent with full data
    onSimulationChange?.(fullData, null);
  }, [fullData, onSimulationChange]);

  /**
   * Step forward one candle - reveals candles BEYOND the simulated time
   * Returns true if there are more candles to show
   */
  const stepForward = useCallback((): boolean => {
    if (!simulationState.isActive || !simulationState.simulatedDateTime) {
      return false;
    }
    
    const nextIndex = simulationState.currentIndex + 1;
    
    // Check if there are more candles in the FULL dataset
    if (nextIndex >= fullData.length) {
      // No more candles to show
      return false;
    }
    
    // Update state
    setSimulationState(prev => ({
      ...prev,
      currentIndex: nextIndex,
    }));
    
    // Get all candles up to the new index from the FULL dataset
    const candlesToShow = fullData.slice(0, nextIndex + 1);
    
    // Calculate the simulated time based on the last revealed candle
    const lastCandle = candlesToShow[candlesToShow.length - 1];
    const lastCandleTime = parseTimeToDate(lastCandle.time);
    const newSimulatedTime = getCandleEndTime(lastCandleTime, interval);
    
    // Notify parent
    onSimulationChange?.(candlesToShow, newSimulatedTime);
    
    return nextIndex + 1 < fullData.length;
  }, [simulationState, fullData, interval, onSimulationChange]);

  /**
   * Computed: filtered data based on current simulation state
   */
  const filteredData = useMemo((): OHLCData[] => {
    if (!simulationState.isActive || !simulationState.simulatedDateTime) {
      return fullData;
    }
    
    // Return candles up to current index from FULL dataset
    return fullData.slice(0, simulationState.currentIndex + 1);
  }, [simulationState, fullData]);

  /**
   * Check if we can step forward - are there more candles in the FULL dataset?
   */
  const canStepForward = useMemo((): boolean => {
    if (!simulationState.isActive || !simulationState.simulatedDateTime) {
      return false;
    }
    
    // Can step forward if there are more candles in the full dataset
    return simulationState.currentIndex + 1 < fullData.length;
  }, [simulationState, fullData]);

  /**
   * Get display text for simulation status
   */
  const getSimulationDisplayText = useCallback((): string => {
    if (!simulationState.isActive || !simulationState.simulatedDateTime) {
      return '';
    }
    
    const dt = simulationState.simulatedDateTime;
    const dateStr = dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const timeStr = dt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    
    return `${dateStr} ${timeStr}`;
  }, [simulationState]);

  return {
    simulationState,
    isSimulationActive: simulationState.isActive,
    simulatedDateTime: simulationState.simulatedDateTime,
    filteredData,
    startSimulation,
    stopSimulation,
    stepForward,
    canStepForward,
    getSimulationDisplayText,
    validateDate,
    getDateRange,
  };
}
