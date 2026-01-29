import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Chart } from './components/Chart';
import { StockSelector } from './components/StockSelector';
import { IntervalSelector } from './components/IntervalSelector';
import { ConnectionStatus } from './components/ConnectionStatus';
import { CoPilotPanel, CoPilotSettings } from './components/CoPilot';
import { SimulationModal } from './components/SimulationModal';
import { useStockData } from './hooks/useStockData';
import { useWebSocket } from './hooks/useWebSocket';
import { useCoPilot } from './hooks/useCoPilot';
import { useSimulation } from './hooks/useSimulation';
import { useCoPilotData } from './hooks/useCoPilotData';
import { useBulkAnalysis } from './hooks/useBulkAnalysis';
import { DEFAULT_STOCK } from './constants/stocks';
import { DEFAULT_INTERVAL } from './constants/intervals';
import type { Stock } from './constants/stocks';
import type { Interval } from './constants/intervals';
import type { OHLCData } from './utils/indicators';
import type { TradeSetup } from './types/copilot';

// Define locally to avoid import issues
interface SimulationConfig {
  date: string;
  time: string;
}

function App() {
  const [selectedStock, setSelectedStock] = useState<Stock>(DEFAULT_STOCK);
  const [selectedInterval, setSelectedInterval] = useState<Interval>(DEFAULT_INTERVAL);
  const { data, loading, error, refetch } = useStockData(selectedStock, selectedInterval);
  const { connectionStatus, marketStatus, latestPrice, subscribe, unsubscribe } = useWebSocket(selectedStock.instrumentKey);
  
  // Live data state - merge historical with live updates
  const [liveData, setLiveData] = useState<OHLCData[]>([]);
  
  // Simulation state
  const [showSimulationModal, setShowSimulationModal] = useState(false);
  const [simulationData, setSimulationData] = useState<OHLCData[]>([]);
  const [simulatedDateTime, setSimulatedDateTime] = useState<Date | null>(null);
  
  // Co-Pilot analysis interval (independent of chart, default 15m for intraday)
  const [copilotAnalysisInterval, setCopilotAnalysisInterval] = useState<'5m' | '15m'>('15m');
  
  // Simulation hook - use the display interval (e.g., '15m') not upstoxInterval (e.g., '1minute')
  // because the data is aggregated to display interval
  const simulation = useSimulation({
    fullData: liveData,
    interval: selectedInterval.id, // Use '15m' instead of '1minute' for aggregated data
    onSimulationChange: (filteredData, simDateTime) => {
      setSimulationData(filteredData);
      setSimulatedDateTime(simDateTime);
    },
  });
  
  // Data to display (either live or simulated)
  const displayData = simulation.isSimulationActive ? simulationData : liveData;
  
  // Co-Pilot state
  const [showCoPilotSettings, setShowCoPilotSettings] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);
  
  // Chart price lines from Co-Pilot
  const [chartPriceLines, setChartPriceLines] = useState<Array<{
    price: number;
    color: string;
    lineWidth?: number;
    lineStyle?: 'solid' | 'dashed' | 'dotted';
    title: string;
  }>>([]);
  
  // Co-Pilot data hook - fetches data independent of chart interval
  // For intraday mode: always fetches 5m or 15m data (last 3 trading days)
  // When in simulation mode, filters to 3 days relative to simulated date
  const copilotData = useCoPilotData(
    selectedStock, 
    'intraday', 
    copilotAnalysisInterval,
    simulation.isSimulationActive ? simulatedDateTime : null
  );
  
  // Co-Pilot data to use (respects simulation if active)
  // Note: For simulation, we filter the Co-Pilot data the same way as chart data
  const copilotDisplayData = useMemo(() => {
    if (!copilotData.data.length) return [];
    
    if (simulation.isSimulationActive && simulatedDateTime) {
      // IMPORTANT: Upstox timestamps are "IST-as-UTC" format
      // A 9:15 AM IST candle has timestamp that shows as 9:15 AM UTC when converted
      // So we need to convert simulated IST time to match this format
      
      // Extract local time components (which are IST for Indian users)
      const simYear = simulatedDateTime.getFullYear();
      const simMonth = simulatedDateTime.getMonth();
      const simDay = simulatedDateTime.getDate();
      const simHours = simulatedDateTime.getHours();
      const simMinutes = simulatedDateTime.getMinutes();
      
      // Create a Date using UTC methods to get "IST-as-UTC" timestamp
      // This makes 9:31 AM IST compare correctly with Upstox's 9:31 AM UTC-encoded timestamps
      const simTimeAsUtc = Date.UTC(simYear, simMonth, simDay, simHours, simMinutes, 0, 0);
      
      console.log(`[CoPilotDisplayData] Simulation filter: ${simulatedDateTime.toLocaleString()} -> UTC-encoded: ${new Date(simTimeAsUtc).toISOString()}`);
      
      const filtered = copilotData.data.filter(candle => {
        const candleTime = typeof candle.time === 'number' 
          ? candle.time * 1000 
          : new Date(candle.time).getTime();
        return candleTime <= simTimeAsUtc;
      });
      
      console.log(`[CoPilotDisplayData] Filtered ${copilotData.data.length} -> ${filtered.length} candles`);
      if (filtered.length > 0) {
        const lastCandle = filtered[filtered.length - 1];
        console.log(`[CoPilotDisplayData] Last candle: ${new Date((lastCandle.time as number) * 1000).toISOString()}`);
      }
      
      return filtered;
    }
    
    return copilotData.data;
  }, [copilotData.data, simulation.isSimulationActive, simulatedDateTime]);
  
  // Co-Pilot hook - uses independent data (not chart data)
  const copilot = useCoPilot({
    currentData: copilotDisplayData,
    previousDayData: undefined,
    symbol: selectedStock.symbol,
    interval: copilotAnalysisInterval, // Use the Co-Pilot's own interval, not chart interval
    simulatedDateTime: simulatedDateTime,
  });
  
  // Sync Co-Pilot analysis interval with preferences
  useEffect(() => {
    if (copilot.state.preferences.analysisInterval !== copilotAnalysisInterval) {
      setCopilotAnalysisInterval(copilot.state.preferences.analysisInterval);
    }
  }, [copilot.state.preferences.analysisInterval, copilotAnalysisInterval]);

  // Bulk Analysis hook
  const bulkAnalysis = useBulkAnalysis(
    copilotAnalysisInterval,
    copilot.state.preferences,
    simulatedDateTime
  );

  // Clear bulk results when simulation changes, settings change, or manual analysis is triggered
  const prevSimulatedDateTimeRef = useRef<Date | null>(simulatedDateTime);
  const prevPreferencesRef = useRef(copilot.state.preferences);
  
  useEffect(() => {
    // Check if simulation date changed
    const simChanged = prevSimulatedDateTimeRef.current?.getTime() !== simulatedDateTime?.getTime();
    // Check if preferences changed (deep compare key fields)
    const prefsChanged = 
      prevPreferencesRef.current.analysisInterval !== copilot.state.preferences.analysisInterval ||
      prevPreferencesRef.current.riskPercent !== copilot.state.preferences.riskPercent ||
      prevPreferencesRef.current.preferredRiskReward !== copilot.state.preferences.preferredRiskReward;
    
    if (simChanged || prefsChanged) {
      bulkAnalysis.clearResults();
    }
    
    prevSimulatedDateTimeRef.current = simulatedDateTime;
    prevPreferencesRef.current = copilot.state.preferences;
  }, [simulatedDateTime, copilot.state.preferences, bulkAnalysis]);

  // Wrapper for manual analyze that clears bulk results
  const handleManualAnalyze = useCallback(() => {
    bulkAnalysis.clearResults();
    copilot.analyze();
  }, [bulkAnalysis, copilot]);

  // Update live data when historical data loads
  useEffect(() => {
    setLiveData(data);
  }, [data]);

  // Update last candle with live price OR create new candle if needed
  useEffect(() => {
    if (!latestPrice || liveData.length === 0) return;
    
    const now = new Date();
    const IST_OFFSET_SECONDS = 19800; // IST offset for chart timestamps
    
    // Determine candle duration based on interval
    const getCandleDurationSeconds = () => {
      const id = selectedInterval.id;
      if (id === '1m') return 60;
      if (id === '5m') return 300;
      if (id === '15m') return 900;
      if (id === '30m') return 1800;
      if (id === '1D') return 86400;
      return 86400; // Default to daily
    };
    
    const candleDuration = getCandleDurationSeconds();
    const isIntraday = selectedInterval.upstoxInterval === '1minute' || selectedInterval.upstoxInterval === '30minute';
    
    setLiveData(prevData => {
      if (prevData.length === 0) return prevData;
      const newData = [...prevData];
      const lastCandle = newData[newData.length - 1];
      const lastCandleTime = typeof lastCandle.time === 'number' ? lastCandle.time : 0;
      
      // Calculate current candle's expected start time
      let currentCandleStart: number;
      if (isIntraday) {
        // For intraday: calculate based on current time
        const nowSeconds = Math.floor(now.getTime() / 1000) + IST_OFFSET_SECONDS;
        currentCandleStart = Math.floor(nowSeconds / candleDuration) * candleDuration;
      } else {
        // For daily: use today's date as YYYY-MM-DD (in local/IST time, not UTC)
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const todayStr = `${year}-${month}-${day}`;
        const lastCandleDate = typeof lastCandle.time === 'string' ? lastCandle.time : '';
        
        if (todayStr === lastCandleDate) {
          // Same day - update existing candle (preserve original Open, update High/Low/Close)
          const updatedCandle = { ...lastCandle };
          updatedCandle.close = latestPrice.ltp;
          updatedCandle.high = Math.max(updatedCandle.high, latestPrice.ltp);
          updatedCandle.low = Math.min(updatedCandle.low, latestPrice.ltp);
          // Keep original Open - it should be from the Live OHLC API
          newData[newData.length - 1] = updatedCandle;
          return newData;
        } else {
          // Different day - don't create a new candle here, let useStockData handle it
          // This avoids creating a candle with wrong Open value
          // Just wait for the data to be fetched properly
          console.log(`[LiveData] Daily candle date mismatch: today=${todayStr}, lastCandle=${lastCandleDate}. Waiting for data fetch.`);
          return newData;
        }
      }
      
      // For intraday: check if we need a new candle
      if (currentCandleStart > lastCandleTime) {
        // New candle period - create new candle
        newData.push({
          time: currentCandleStart,
          open: latestPrice.ltp,
          high: latestPrice.ltp,
          low: latestPrice.ltp,
          close: latestPrice.ltp,
          volume: 0,
        });
        console.log(`[LiveData] Created new ${selectedInterval.id} candle at ${new Date(currentCandleStart * 1000).toISOString()}`);
      } else {
        // Same candle period - update existing
        const updatedCandle = { ...lastCandle };
        updatedCandle.close = latestPrice.ltp;
        updatedCandle.high = Math.max(updatedCandle.high, latestPrice.ltp);
        updatedCandle.low = Math.min(updatedCandle.low, latestPrice.ltp);
        newData[newData.length - 1] = updatedCandle;
      }
      
      return newData;
    });
  }, [latestPrice, selectedInterval]);

  // Subscribe to new stock when selection changes
  useEffect(() => {
    subscribe(selectedStock.instrumentKey);
    return () => {
      unsubscribe(selectedStock.instrumentKey);
    };
  }, [selectedStock.instrumentKey, subscribe, unsubscribe]);

  // Handle deep analysis with chart screenshot
  const handleDeepAnalysis = useCallback(async () => {
    if (!chartRef.current) return;
    
    // Clear bulk results when manually analyzing
    bulkAnalysis.clearResults();
    
    try {
      // Try to capture chart screenshot
      const canvas = chartRef.current.querySelector('canvas');
      if (canvas) {
        const imageData = canvas.toDataURL('image/png');
        await copilot.analyzeDeep(imageData);
      } else {
        // Fallback to regular analysis
        await copilot.analyze();
      }
    } catch (error) {
      console.error('Failed to capture chart:', error);
      // Fallback to regular analysis
      await copilot.analyze();
    }
  }, [copilot, bulkAnalysis]);

  // Handle applying trade setup to chart
  const handleApplySetupToChart = useCallback((setup: TradeSetup) => {
    console.log('Apply setup to chart:', setup);
    
    // Create price lines from the setup
    const newPriceLines: typeof chartPriceLines = [];
    
    // Entry zone (use midpoint with label showing range)
    const entryMid = (setup.entryZone.min + setup.entryZone.max) / 2;
    newPriceLines.push({
      price: entryMid,
      color: setup.type === 'long' ? '#26a69a' : '#ef5350',
      lineWidth: 2,
      lineStyle: 'dashed',
      title: `Entry: ${setup.entryZone.min.toFixed(2)}-${setup.entryZone.max.toFixed(2)}`,
    });
    
    // Stop loss
    newPriceLines.push({
      price: setup.stopLoss,
      color: '#ef5350',
      lineWidth: 2,
      lineStyle: 'solid',
      title: `SL: ${setup.stopLoss.toFixed(2)}`,
    });
    
    // Target 1
    newPriceLines.push({
      price: setup.target1,
      color: '#26a69a',
      lineWidth: 2,
      lineStyle: 'dashed',
      title: `T1: ${setup.target1.toFixed(2)}`,
    });
    
    // Target 2 (if exists)
    if (setup.target2) {
      newPriceLines.push({
        price: setup.target2,
        color: '#26a69a',
        lineWidth: 1,
        lineStyle: 'dotted',
        title: `T2: ${setup.target2.toFixed(2)}`,
      });
    }
    
    // Target 3 (if exists)
    if (setup.target3) {
      newPriceLines.push({
        price: setup.target3,
        color: '#26a69a',
        lineWidth: 1,
        lineStyle: 'dotted',
        title: `T3: ${setup.target3.toFixed(2)}`,
      });
    }
    
    setChartPriceLines(newPriceLines);
  }, []);
  
  // Clear price lines from chart
  const handleClearPriceLines = useCallback(() => {
    setChartPriceLines([]);
  }, []);
  
  // Handle simulation start
  const handleStartSimulation = useCallback((config: SimulationConfig) => {
    simulation.startSimulation(config);
    // Clear any existing price lines when starting simulation
    setChartPriceLines([]);
  }, [simulation]);
  
  // Handle simulation stop (go live)
  const handleStopSimulation = useCallback(() => {
    simulation.stopSimulation();
    setSimulationData([]);
    setSimulatedDateTime(null);
    setChartPriceLines([]);
  }, [simulation]);
  
  // Handle forward button - reveal next candle and auto-analyze
  const handleStepForward = useCallback(() => {
    const hasMore = simulation.stepForward();
    
    // Auto-trigger analysis when new candle is revealed
    if (copilot.state.isPanelOpen) {
      // Small delay to let state update
      setTimeout(() => {
        copilot.analyze();
      }, 100);
    }
    
    return hasMore;
  }, [simulation, copilot]);

  // Get current price for display
  const currentPrice = latestPrice?.ltp || (liveData.length > 0 ? liveData[liveData.length - 1].close : 0);

  return (
    <div className="flex flex-col h-screen bg-[#131722]">
      {/* Top Navigation Bar */}
      <header className="flex items-center justify-between px-4 py-2 bg-[#1e222d] border-b border-[#2B2B43]">
        <div className="flex items-center gap-4">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <svg className="w-8 h-8 text-[#2962ff]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z" />
            </svg>
            <span className="text-white font-semibold text-lg">Stock Charts</span>
          </div>

          {/* Stock Selector */}
          <StockSelector 
            selectedStock={selectedStock} 
            onSelectStock={setSelectedStock}
            stocksWithResults={useMemo(() => {
              const symbols = new Set<string>();
              bulkAnalysis.results.forEach((result, symbol) => {
                if (result.analysis) {
                  symbols.add(symbol);
                }
              });
              return symbols;
            }, [bulkAnalysis.results])}
          />

          {/* Interval Selector */}
          <IntervalSelector
            selectedInterval={selectedInterval}
            onSelectInterval={setSelectedInterval}
          />
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-4">
          {/* Connection Status */}
          <ConnectionStatus 
            connectionStatus={connectionStatus}
            marketStatus={marketStatus}
            latestPrice={latestPrice}
          />
          
          {/* Simulation Controls - compact layout */}
          {!simulation.isSimulationActive ? (
            <button
              onClick={() => setShowSimulationModal(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs text-gray-300 hover:text-white bg-[#2a2e39] hover:bg-[#363c4e] rounded transition-colors"
              title="Start simulation mode"
            >
              📅 Simulate
            </button>
          ) : (
            <div className="flex items-center gap-1">
              {/* Compact Simulation Status - clickable to edit */}
              <button
                onClick={() => setShowSimulationModal(true)}
                className="px-2 py-1 bg-[#ff9800] hover:bg-[#ffa726] text-black text-xs font-semibold rounded transition-colors cursor-pointer"
                title="Click to change simulation date/time"
              >
                📅 {simulation.getSimulationDisplayText()}
              </button>
              
              {/* Forward Button - icon only */}
              <button
                onClick={handleStepForward}
                disabled={!simulation.canStepForward}
                className={`px-2 py-1 text-xs rounded transition-colors ${
                  simulation.canStepForward
                    ? 'text-white bg-[#2962ff] hover:bg-[#1e53e4]'
                    : 'text-gray-500 bg-[#2a2e39] cursor-not-allowed'
                }`}
                title="Reveal next candle"
              >
                ▶ Fwd
              </button>
              
              {/* Go Live Button - compact */}
              <button
                onClick={handleStopSimulation}
                className="px-2 py-1 text-xs text-white bg-[#26a69a] hover:bg-[#1e8e82] rounded transition-colors"
                title="Exit simulation and return to live data"
              >
                🔴 Live
              </button>
            </div>
          )}
          
          {/* Bulk Check Button */}
          <button
            onClick={() => {
              copilot.setEnabled(true);
              if (!copilot.state.isPanelOpen) {
                copilot.togglePanel();
              }
              bulkAnalysis.runBulkAnalysis();
            }}
            disabled={bulkAnalysis.progress.inProgress}
            className={`flex items-center gap-2 px-2 py-1 text-xs rounded transition-colors ${
              bulkAnalysis.progress.inProgress
                ? 'bg-[#ff9800] text-black cursor-wait'
                : 'text-gray-300 hover:text-white bg-[#2a2e39] hover:bg-[#363c4e]'
            }`}
            title="Analyze all stocks in parallel"
          >
            {bulkAnalysis.progress.inProgress ? (
              <>
                <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                {bulkAnalysis.progress.completed}/{bulkAnalysis.progress.total}
              </>
            ) : (
              <>📊 Bulk Check</>
            )}
          </button>
          
          {/* Co-Pilot Toggle Button */}
          <button
            onClick={() => {
              copilot.setEnabled(true);
              copilot.togglePanel();
            }}
            className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded transition-colors ${
              copilot.state.isPanelOpen
                ? 'bg-[#2962ff] text-white'
                : 'text-gray-300 hover:text-white bg-[#2a2e39] hover:bg-[#363c4e]'
            }`}
          >
            <span>🤖</span>
            Co-Pilot
            {(copilot.isAnalyzing || bulkAnalysis.progress.inProgress) && (
              <span className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse" />
            )}
          </button>
          
          {/* Clear Chart Lines Button - only show when there are lines */}
          {chartPriceLines.length > 0 && (
            <button
              onClick={handleClearPriceLines}
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-300 hover:text-white bg-[#ef5350] hover:bg-[#d32f2f] rounded transition-colors"
            >
              ✕ Clear Lines
            </button>
          )}
          
          <button
            onClick={refetch}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-300 hover:text-white bg-[#2a2e39] hover:bg-[#363c4e] rounded transition-colors disabled:opacity-50"
          >
            <svg
              className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            Refresh
          </button>
          <span className="text-xs text-gray-500">
            Powered by Upstox
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden flex">
        {/* Chart Area */}
        <div className="flex-1 overflow-hidden" ref={chartRef}>
          {loading && (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-4 border-[#2962ff] border-t-transparent rounded-full animate-spin" />
                <span className="text-gray-400">Loading {selectedStock.symbol} data...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-4 p-6 bg-[#1e222d] rounded-lg border border-[#ef5350]">
                <svg className="w-12 h-12 text-[#ef5350]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <div className="text-center">
                  <h3 className="text-lg font-semibold text-white mb-2">Failed to load data</h3>
                  <p className="text-gray-400 mb-4">{error}</p>
                  <button
                    onClick={refetch}
                    className="px-4 py-2 bg-[#2962ff] text-white rounded hover:bg-[#1e53e4] transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            </div>
          )}

          {!loading && !error && displayData.length > 0 && (
            <Chart 
              data={displayData} 
              symbol={selectedStock.symbol} 
              interval={selectedInterval}
              latestPrice={simulation.isSimulationActive ? null : latestPrice}
              priceLines={chartPriceLines}
              onClearPriceLines={handleClearPriceLines}
            />
          )}

          {!loading && !error && displayData.length === 0 && (
            <div className="flex items-center justify-center h-full">
              <div className="text-gray-400">
                {simulation.isSimulationActive 
                  ? 'No completed candles for the selected simulation time'
                  : `No data available for ${selectedStock.symbol}`
                }
              </div>
            </div>
          )}
        </div>

        {/* Co-Pilot Panel */}
        {copilot.state.isPanelOpen && (
          <CoPilotPanel
            state={copilot.state}
            analysis={
              // Use bulk result if available, otherwise use regular analysis
              bulkAnalysis.getResultForStock(selectedStock.symbol)?.analysis || copilot.analysis
            }
            analysisInput={copilot.analysisInput}
            onAnalyze={handleManualAnalyze}
            onAnalyzeDeep={handleDeepAnalysis}
            onClose={copilot.togglePanel}
            onModeChange={copilot.setMode}
            onApplySetupToChart={handleApplySetupToChart}
            onSettingsClick={() => setShowCoPilotSettings(true)}
            isAnalyzing={copilot.isAnalyzing || bulkAnalysis.progress.inProgress}
            currentPrice={currentPrice}
            bulkAnalysisSource={
              bulkAnalysis.getResultForStock(selectedStock.symbol)?.analysis ? 'bulk' : undefined
            }
          />
        )}
      </main>

      {/* Co-Pilot Settings Modal */}
      {showCoPilotSettings && (
        <CoPilotSettings
          preferences={copilot.state.preferences}
          onUpdate={copilot.updatePreferences}
          onClose={() => setShowCoPilotSettings(false)}
        />
      )}
      
      {/* Simulation Modal */}
      <SimulationModal
        isOpen={showSimulationModal}
        onClose={() => setShowSimulationModal(false)}
        onSubmit={handleStartSimulation}
        validateDate={simulation.validateDate}
        dateRange={simulation.getDateRange()}
        currentSimulationDateTime={simulation.isSimulationActive ? simulatedDateTime : null}
      />

      {/* Footer */}
      <footer className="px-4 py-2 bg-[#1e222d] border-t border-[#2B2B43] text-xs text-gray-500 flex items-center justify-between">
        <div>
          TradingView Lightweight Charts • {selectedStock.name}
        </div>
        <div>
          {selectedInterval.upstoxInterval === '1minute' 
            ? 'Data: Last 30 days' 
            : selectedInterval.upstoxInterval === '30minute'
              ? 'Data: Last 3 months'
              : 'Data: From Jan 2023'} • {selectedInterval.label} candles
          {selectedInterval.aggregateMinutes ? ` (aggregated from 1m)` : ''} • Scroll left for more
        </div>
      </footer>
    </div>
  );
}

export default App;
