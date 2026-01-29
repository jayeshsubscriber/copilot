import { useEffect, useRef, useState, useCallback } from 'react';
import { createChart, CandlestickSeries, LineSeries, HistogramSeries, CrosshairMode } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, Time } from 'lightweight-charts';
import { calculateEMA, calculateVolumeData, calculateRSI, calculateMACD } from '../utils/indicators';
import type { OHLCData } from '../utils/indicators';
import type { Interval } from '../constants/intervals';
import type { PriceUpdate } from '../hooks/useWebSocket';

// Default number of candles to show
const DEFAULT_VISIBLE_CANDLES = 200;

// Price line configuration for Co-Pilot annotations
export interface ChartPriceLine {
  price: number;
  color: string;
  lineWidth?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  title: string;
  id?: string;
}

interface ChartProps {
  data: OHLCData[];
  symbol: string;
  interval: Interval;
  latestPrice?: PriceUpdate | null;
  priceLines?: ChartPriceLine[];
  onClearPriceLines?: () => void;
}

// Store all series references
interface ChartSeriesRefs {
  candlestick: ISeriesApi<'Candlestick'> | null;
  ema20: ISeriesApi<'Line'> | null;
  ema50: ISeriesApi<'Line'> | null;
  volume: ISeriesApi<'Histogram'> | null;
  macdLine: ISeriesApi<'Line'> | null;
  signalLine: ISeriesApi<'Line'> | null;
  macdHistogram: ISeriesApi<'Histogram'> | null;
  rsi: ISeriesApi<'Line'> | null;
  overbought: ISeriesApi<'Line'> | null;
  oversold: ISeriesApi<'Line'> | null;
}

export function Chart({ data, symbol, interval, latestPrice, priceLines = [], onClearPriceLines }: ChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  
  // Single chart instance
  const chartRef = useRef<IChartApi | null>(null);
  
  // Series references
  const seriesRef = useRef<ChartSeriesRefs>({
    candlestick: null,
    ema20: null,
    ema50: null,
    volume: null,
    macdLine: null,
    signalLine: null,
    macdHistogram: null,
    rsi: null,
    overbought: null,
    oversold: null,
  });
  
  const priceLinesRef = useRef<any[]>([]);
  
  // State to trigger data update after chart creation
  const [chartReady, setChartReady] = useState(false);

  const [currentPrice, setCurrentPrice] = useState<OHLCData | null>(null);

  // Auto-layout functions
  const fitAllContent = useCallback(() => {
    if (!chartRef.current) return;
    chartRef.current.timeScale().fitContent();
  }, []);

  const showLast200Candles = useCallback(() => {
    if (!chartRef.current || data.length === 0) return;
    
    const totalCandles = data.length;
    if (totalCandles > DEFAULT_VISIBLE_CANDLES) {
      const visibleRange = {
        from: totalCandles - DEFAULT_VISIBLE_CANDLES,
        to: totalCandles + 5,
      };
      chartRef.current.timeScale().setVisibleLogicalRange(visibleRange);
    } else {
      fitAllContent();
    }
  }, [data.length, fitAllContent]);

  const resetView = useCallback(() => {
    // Reset to default view (last 200 candles)
    showLast200Candles();
    
    // Reset price scale to auto
    if (chartRef.current) {
      chartRef.current.priceScale('right').applyOptions({
        autoScale: true,
      });
    }
  }, [showLast200Candles]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      
      switch (e.key.toLowerCase()) {
        case 'r':
          resetView();
          break;
        case 'f':
          fitAllContent();
          break;
        case 'home':
          if (chartRef.current && data.length > 0) {
            chartRef.current.timeScale().scrollToPosition(-data.length, false);
          }
          break;
        case 'end':
          if (chartRef.current) {
            chartRef.current.timeScale().scrollToRealTime();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resetView, fitAllContent, data.length]);

  // Chart creation - runs when interval changes
  useEffect(() => {
    if (!chartContainerRef.current) {
      return;
    }

    // Reset chart ready state
    setChartReady(false);

    // Chart options matching TradingView dark theme
    const chartOptions = {
      layout: {
        background: { color: '#1e222d' },
        textColor: '#d1d4dc',
      },
      grid: {
        vertLines: { color: '#2B2B43' },
        horzLines: { color: '#2B2B43' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#758696',
          width: 1 as const,
          style: 3,
          labelBackgroundColor: '#2962FF',
        },
        horzLine: {
          color: '#758696',
          width: 1 as const,
          style: 3,
          labelBackgroundColor: '#2962FF',
        },
      },
      rightPriceScale: {
        borderColor: '#2B2B43',
        scaleMargins: {
          top: 0.05,
          bottom: 0.35, // Leave 35% at bottom for MACD and RSI
        },
      },
      timeScale: {
        borderColor: '#2B2B43',
        timeVisible: !['1D', '1W', '1M'].includes(interval.id), // Hide time for daily/weekly/monthly
        secondsVisible: false,
        rightOffset: 5,
        barSpacing: 6,
        minBarSpacing: 1,
        fixLeftEdge: false,
        fixRightEdge: false,
        lockVisibleTimeRangeOnResize: true,
        rightBarStaysOnScroll: false,
        shiftVisibleRangeOnNewBar: true,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    };

    // Create SINGLE chart instance
    const chart = createChart(chartContainerRef.current, {
      ...chartOptions,
      height: chartContainerRef.current.clientHeight,
    });

    chartRef.current = chart;

    // ========== PRICE SERIES (top 60%) ==========
    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
      priceLineVisible: false, // Remove red dotted line from price area
      priceScaleId: 'right',
    });

    const ema20Series = chart.addSeries(LineSeries, {
      color: '#f0b90b',
      lineWidth: 1,
      priceLineVisible: false,
      priceScaleId: 'right',
    });

    const ema50Series = chart.addSeries(LineSeries, {
      color: '#2962ff',
      lineWidth: 1,
      priceLineVisible: false,
      priceScaleId: 'right',
    });

    // ========== VOLUME SERIES (overlaid on price, bottom portion of price area) ==========
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    
    // Volume: in the price section, positioned at bottom of price area
    // Made taller by decreasing top margin
    chart.priceScale('volume').applyOptions({
      scaleMargins: {
        top: 0.40,  // Taller volume bars
        bottom: 0.38,
      },
      visible: false,
    });

    // ========== MACD SERIES (below volume, no overlap) ==========
    const macdLineSeries = chart.addSeries(LineSeries, {
      color: '#2962ff',
      lineWidth: 1,
      priceLineVisible: false,
      priceScaleId: 'macd',
      lastValueVisible: true,
    });

    const signalLineSeries = chart.addSeries(LineSeries, {
      color: '#ff6d00',
      lineWidth: 1,
      priceLineVisible: false,
      priceScaleId: 'macd',
      lastValueVisible: true,
    });

    const macdHistogramSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'price', precision: 2 },
      priceScaleId: 'macd',
      priceLineVisible: false,
    });

    // MACD: starts at 68% to avoid overlapping with volume
    chart.priceScale('macd').applyOptions({
      scaleMargins: {
        top: 0.68,  // Moved down to avoid volume overlap
        bottom: 0.18,
      },
      borderColor: '#2B2B43',
    });

    // ========== RSI SERIES (bottom section) ==========
    const rsiSeries = chart.addSeries(LineSeries, {
      color: '#ab47bc',
      lineWidth: 1,
      priceLineVisible: false,
      priceScaleId: 'rsi',
      lastValueVisible: true,
    });

    // RSI: occupies 85-98% of chart height
    chart.priceScale('rsi').applyOptions({
      scaleMargins: {
        top: 0.85,
        bottom: 0.02,
      },
      borderColor: '#2B2B43',
    });

    // Store series refs
    seriesRef.current = {
      candlestick: candlestickSeries as any,
      ema20: ema20Series as any,
      ema50: ema50Series as any,
      volume: volumeSeries as any,
      macdLine: macdLineSeries as any,
      signalLine: signalLineSeries as any,
      macdHistogram: macdHistogramSeries as any,
      rsi: rsiSeries as any,
      overbought: null,  // Removed
      oversold: null,    // Removed
    };

    // Update current price on crosshair move
    chart.subscribeCrosshairMove((param) => {
      if (param.time) {
        const price = param.seriesData.get(candlestickSeries) as { open: number; high: number; low: number; close: number } | undefined;
        if (price) {
          setCurrentPrice({
            time: param.time as string | number,
            open: price.open,
            high: price.high,
            low: price.low,
            close: price.close,
            volume: 0,
          });
        }
      }
    });

    // Handle resize
    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ 
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();
    
    // Mark chart as ready to trigger data update
    setChartReady(true);

    return () => {
      window.removeEventListener('resize', handleResize);
      setChartReady(false);
      chartRef.current = null;
      priceLinesRef.current = [];
      chart.remove();
    };
  }, [interval.id]); // Recreate when interval changes

  // Data update effect - runs when data changes or chart becomes ready
  useEffect(() => {
    if (!chartReady || !chartRef.current || !seriesRef.current.candlestick || data.length === 0) {
      return;
    }

    const series = seriesRef.current;
    if (!series.candlestick) return;

    // Format and update candlestick data
    const candleData = data.map((d) => ({
      time: d.time as Time,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));
    series.candlestick.setData(candleData);

    // Update EMA 20
    if (series.ema20) {
      const ema20Data = calculateEMA(data, 20).map(d => ({ ...d, time: d.time as Time }));
      series.ema20.setData(ema20Data);
    }

    // Update EMA 50
    if (series.ema50) {
      const ema50Data = calculateEMA(data, 50).map(d => ({ ...d, time: d.time as Time }));
      series.ema50.setData(ema50Data);
    }

    // Update Volume
    if (series.volume) {
      const volumeData = calculateVolumeData(data).map(d => ({ ...d, time: d.time as Time }));
      series.volume.setData(volumeData);
      
      // Calculate max volume for scaling
      const maxVolume = Math.max(...volumeData.map(v => v.value));
      series.volume.applyOptions({
        autoscaleInfoProvider: () => ({
          priceRange: {
            minValue: 0,
            maxValue: maxVolume * 5,
          },
        }),
      });
    }

    // Update MACD
    const macdResult = calculateMACD(data);
    if (series.macdLine) {
      series.macdLine.setData(macdResult.macdLine.map(d => ({ ...d, time: d.time as Time })));
    }
    if (series.signalLine) {
      series.signalLine.setData(macdResult.signalLine.map(d => ({ ...d, time: d.time as Time })));
    }
    if (series.macdHistogram) {
      const histogramData = macdResult.histogram.map(h => ({
        time: h.time as Time,
        value: h.value,
        color: h.value >= 0 ? '#26a69a' : '#ef5350',
      }));
      series.macdHistogram.setData(histogramData);
    }

    // Update RSI
    const rsiData = calculateRSI(data);
    if (series.rsi) {
      series.rsi.setData(rsiData.map(d => ({ ...d, time: d.time as Time })));
    }

    // Update current price to last candle
    if (data.length > 0) {
      setCurrentPrice(data[data.length - 1]);
    }

    console.log(`[Chart] Data updated: ${data.length} candles`);
  }, [data, chartReady]);

  // Set visible range to show last 200 candles
  useEffect(() => {
    if (!chartRef.current || !chartReady || data.length === 0) {
      return;
    }

    const chart = chartRef.current;
    const totalCandles = data.length;

    setTimeout(() => {
      if (totalCandles > DEFAULT_VISIBLE_CANDLES) {
        const visibleRange = {
          from: totalCandles - DEFAULT_VISIBLE_CANDLES,
          to: totalCandles + 5,
        };
        chart.timeScale().setVisibleLogicalRange(visibleRange);
      } else {
        chart.timeScale().fitContent();
      }
    }, 50);
  }, [data.length, interval.id, chartReady]);

  // Effect to handle price lines from Co-Pilot
  useEffect(() => {
    const series = seriesRef.current.candlestick;
    if (!series) return;

    // Remove existing price lines
    priceLinesRef.current.forEach((line) => {
      try {
        series.removePriceLine(line);
      } catch (e) {
        // Line may already be removed
      }
    });
    priceLinesRef.current = [];

    // Add new price lines
    if (priceLines && priceLines.length > 0) {
      priceLines.forEach((lineConfig) => {
        try {
          const lineStyle = lineConfig.lineStyle === 'dashed' ? 1 : 
                           lineConfig.lineStyle === 'dotted' ? 2 : 0;
          
          const priceLine = series.createPriceLine({
            price: lineConfig.price,
            color: lineConfig.color,
            lineWidth: (lineConfig.lineWidth || 2) as 1 | 2 | 3 | 4,
            lineStyle: lineStyle,
            axisLabelVisible: true,
            title: lineConfig.title,
          });
          priceLinesRef.current.push(priceLine);
        } catch (e) {
          console.error('Failed to create price line:', e);
        }
      });
    }
  }, [priceLines]);

  // Effect to handle latest price updates from WebSocket
  useEffect(() => {
    if (!latestPrice || !seriesRef.current.candlestick || data.length === 0) return;

    const series = seriesRef.current.candlestick;
    const lastCandle = data[data.length - 1];
    
    // Update the last candle with the latest price
    const updatedCandle = {
      time: lastCandle.time as Time,
      open: lastCandle.open,
      high: Math.max(lastCandle.high, latestPrice.ltp),
      low: Math.min(lastCandle.low, latestPrice.ltp),
      close: latestPrice.ltp,
    };

    series.update(updatedCandle);
  }, [latestPrice, data]);

  // Display price calculations
  const displayPrice = currentPrice || (data.length > 0 ? data[data.length - 1] : null);
  const priceChange = displayPrice ? displayPrice.close - displayPrice.open : 0;
  const priceChangePercent = displayPrice && displayPrice.open !== 0 
    ? ((priceChange / displayPrice.open) * 100).toFixed(2) 
    : '0.00';

  // Format time for display
  const formatTimeDisplay = (time: string | number | undefined) => {
    if (!time) return '';
    if (typeof time === 'string') {
      return time;
    }
    const date = new Date(time * 1000);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="h-full flex flex-col bg-[#1e222d]">
      {/* Price header */}
      <div className="flex items-center gap-4 px-4 py-2 text-sm">
        <span className="text-white font-semibold">{symbol}</span>
        <span className="text-gray-400">{interval.label}</span>
        {displayPrice && (
          <>
            <span className="text-gray-500 text-xs">
              {formatTimeDisplay(displayPrice.time)}
            </span>
            <span className="text-gray-400">O</span>
            <span className="text-white">{displayPrice.open.toFixed(2)}</span>
            <span className="text-gray-400">H</span>
            <span className="text-white">{displayPrice.high.toFixed(2)}</span>
            <span className="text-gray-400">L</span>
            <span className="text-white">{displayPrice.low.toFixed(2)}</span>
            <span className="text-gray-400">C</span>
            <span className={priceChange >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
              {displayPrice.close.toFixed(2)}
            </span>
            <span className={priceChange >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
              {priceChange >= 0 ? '+' : ''}{priceChange.toFixed(2)} ({priceChangePercent}%)
            </span>
          </>
        )}
        
        {/* Layout Controls - TradingView style */}
        <div className="ml-auto flex items-center gap-1">
          {priceLines.length > 0 && (
            <button
              onClick={onClearPriceLines}
              className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded bg-[#2a2e39] hover:bg-[#363c4e]"
              title="Clear price lines"
            >
              Clear Lines
            </button>
          )}
          <button
            onClick={resetView}
            className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded bg-[#2a2e39] hover:bg-[#363c4e]"
            title="Reset view (R)"
          >
            ⟲ Reset
          </button>
          <button
            onClick={fitAllContent}
            className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded bg-[#2a2e39] hover:bg-[#363c4e]"
            title="Fit all data (F)"
          >
            ⤢ Fit
          </button>
          <button
            onClick={() => chartRef.current?.timeScale().scrollToRealTime()}
            className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded bg-[#2a2e39] hover:bg-[#363c4e]"
            title="Go to latest (End)"
          >
            ▶| Latest
          </button>
        </div>
      </div>
      
      {/* Indicators legend + keyboard hints */}
      <div className="flex items-center gap-4 px-4 py-1 text-xs">
        <span className="text-[#f0b90b]">● EMA 20</span>
        <span className="text-[#2962ff]">● EMA 50</span>
        <span className="text-gray-500">|</span>
        <span className="text-[#2962ff]">● MACD</span>
        <span className="text-[#ff6d00]">● Signal</span>
        <span className="text-gray-500">|</span>
        <span className="text-[#ab47bc]">● RSI (14)</span>
        <span className="ml-auto text-gray-600 text-[10px]">
          Keys: R=Reset | F=Fit | Home=Start | End=Latest
        </span>
      </div>

      {/* Single unified chart */}
      <div ref={chartContainerRef} className="flex-1 min-h-0" />
    </div>
  );
}
