// ==========================================
// CHART ANNOTATION UTILITIES
// ==========================================

import type {
  ChartLevel,
  TradeSetup,
  ChartPriceLine,
  ChartMarker,
  ChartAnnotations,
} from '../types/copilot';

// TradingView Lightweight Charts line styles
export const LineStyles = {
  Solid: 0,
  Dashed: 1,
  Dotted: 2,
  LargeDashed: 3,
  SparseDotted: 4,
} as const;

/**
 * Convert ChartLevel style to TradingView LineStyle
 */
function getLineStyle(style: 'solid' | 'dashed' | 'dotted'): number {
  switch (style) {
    case 'solid':
      return LineStyles.Solid;
    case 'dashed':
      return LineStyles.Dashed;
    case 'dotted':
      return LineStyles.Dotted;
    default:
      return LineStyles.Solid;
  }
}

/**
 * Convert AI-suggested levels to TradingView price line format
 */
export function levelsToChartPriceLines(levels: ChartLevel[]): ChartPriceLine[] {
  return levels.map((level) => ({
    price: level.price,
    color: level.color,
    lineWidth: level.importance === 'high' ? 2 : 1,
    lineStyle: level.style,
    axisLabelVisible: true,
    title: level.label,
  }));
}

/**
 * Convert a trade setup to chart annotations
 */
export function setupToAnnotations(setup: TradeSetup): ChartAnnotations {
  const priceLines: ChartPriceLine[] = [];
  const markers: ChartMarker[] = [];

  // Entry zone (use midpoint for the line)
  const entryMid = (setup.entryZone.min + setup.entryZone.max) / 2;
  priceLines.push({
    price: entryMid,
    color: setup.type === 'long' ? '#26a69a' : '#ef5350',
    lineWidth: 2,
    lineStyle: 'dashed',
    axisLabelVisible: true,
    title: `Entry: ${setup.entryZone.min.toFixed(2)}-${setup.entryZone.max.toFixed(2)}`,
  });

  // Stop loss
  priceLines.push({
    price: setup.stopLoss,
    color: '#ef5350',
    lineWidth: 2,
    lineStyle: 'solid',
    axisLabelVisible: true,
    title: `SL: ${setup.stopLoss.toFixed(2)}`,
  });

  // Target 1
  priceLines.push({
    price: setup.target1,
    color: '#26a69a',
    lineWidth: 1,
    lineStyle: 'dashed',
    axisLabelVisible: true,
    title: `T1: ${setup.target1.toFixed(2)}`,
  });

  // Target 2 (if exists)
  if (setup.target2) {
    priceLines.push({
      price: setup.target2,
      color: '#26a69a',
      lineWidth: 1,
      lineStyle: 'dotted',
      axisLabelVisible: true,
      title: `T2: ${setup.target2.toFixed(2)}`,
    });
  }

  // Target 3 (if exists)
  if (setup.target3) {
    priceLines.push({
      price: setup.target3,
      color: '#26a69a',
      lineWidth: 1,
      lineStyle: 'dotted',
      axisLabelVisible: true,
      title: `T3: ${setup.target3.toFixed(2)}`,
    });
  }

  return { priceLines, markers };
}

/**
 * Generate chart price lines for key levels
 */
export function keyLevelsToChartPriceLines(
  keyLevels: {
    previousDayHigh: number;
    previousDayLow: number;
    previousDayClose: number;
    dayOpen: number;
    openingRangeHigh: number;
    openingRangeLow: number;
  },
  options: {
    showPDLevels?: boolean;
    showOpeningRange?: boolean;
    showDayOpen?: boolean;
  } = {}
): ChartPriceLine[] {
  const {
    showPDLevels = true,
    showOpeningRange = true,
    showDayOpen = true,
  } = options;

  const lines: ChartPriceLine[] = [];

  if (showPDLevels) {
    lines.push(
      {
        price: keyLevels.previousDayHigh,
        color: '#ff9800',
        lineWidth: 1,
        lineStyle: 'dashed',
        axisLabelVisible: true,
        title: 'PDH',
      },
      {
        price: keyLevels.previousDayLow,
        color: '#ff9800',
        lineWidth: 1,
        lineStyle: 'dashed',
        axisLabelVisible: true,
        title: 'PDL',
      },
      {
        price: keyLevels.previousDayClose,
        color: '#9c27b0',
        lineWidth: 1,
        lineStyle: 'dotted',
        axisLabelVisible: true,
        title: 'PDC',
      }
    );
  }

  if (showOpeningRange) {
    lines.push(
      {
        price: keyLevels.openingRangeHigh,
        color: '#2196f3',
        lineWidth: 1,
        lineStyle: 'dashed',
        axisLabelVisible: true,
        title: 'OR High',
      },
      {
        price: keyLevels.openingRangeLow,
        color: '#2196f3',
        lineWidth: 1,
        lineStyle: 'dashed',
        axisLabelVisible: true,
        title: 'OR Low',
      }
    );
  }

  if (showDayOpen) {
    lines.push({
      price: keyLevels.dayOpen,
      color: '#ffeb3b',
      lineWidth: 1,
      lineStyle: 'dotted',
      axisLabelVisible: true,
      title: 'Day Open',
    });
  }

  return lines;
}

/**
 * Generate chart price lines for pivot points
 */
export function pivotsToChartPriceLines(
  pivots: {
    pp: number;
    r1: number;
    r2: number;
    r3: number;
    s1: number;
    s2: number;
    s3: number;
  },
  options: {
    showR3S3?: boolean;
    color?: string;
  } = {}
): ChartPriceLine[] {
  const { showR3S3 = false, color = '#607d8b' } = options;

  const lines: ChartPriceLine[] = [
    {
      price: pivots.pp,
      color,
      lineWidth: 2,
      lineStyle: 'solid',
      axisLabelVisible: true,
      title: 'PP',
    },
    {
      price: pivots.r1,
      color: '#ef5350',
      lineWidth: 1,
      lineStyle: 'dashed',
      axisLabelVisible: true,
      title: 'R1',
    },
    {
      price: pivots.r2,
      color: '#ef5350',
      lineWidth: 1,
      lineStyle: 'dotted',
      axisLabelVisible: true,
      title: 'R2',
    },
    {
      price: pivots.s1,
      color: '#26a69a',
      lineWidth: 1,
      lineStyle: 'dashed',
      axisLabelVisible: true,
      title: 'S1',
    },
    {
      price: pivots.s2,
      color: '#26a69a',
      lineWidth: 1,
      lineStyle: 'dotted',
      axisLabelVisible: true,
      title: 'S2',
    },
  ];

  if (showR3S3) {
    lines.push(
      {
        price: pivots.r3,
        color: '#ef5350',
        lineWidth: 1,
        lineStyle: 'dotted',
        axisLabelVisible: true,
        title: 'R3',
      },
      {
        price: pivots.s3,
        color: '#26a69a',
        lineWidth: 1,
        lineStyle: 'dotted',
        axisLabelVisible: true,
        title: 'S3',
      }
    );
  }

  return lines;
}

/**
 * Apply price lines to a TradingView chart series
 * 
 * Note: This function is meant to be used with the TradingView Lightweight Charts library.
 * It returns configurations that can be used with chart.createPriceLine()
 */
export function createPriceLineConfig(priceLine: ChartPriceLine) {
  return {
    price: priceLine.price,
    color: priceLine.color,
    lineWidth: priceLine.lineWidth,
    lineStyle: getLineStyle(priceLine.lineStyle),
    axisLabelVisible: priceLine.axisLabelVisible,
    title: priceLine.title,
  };
}

/**
 * Create marker config for TradingView chart
 * 
 * Note: This returns configuration for series.setMarkers()
 */
export function createMarkerConfig(
  marker: ChartMarker,
  time: number | string
) {
  return {
    time: time as any, // TradingView accepts number or string
    position: marker.position,
    color: marker.color,
    shape: marker.shape,
    text: marker.text,
  };
}

/**
 * Clear all price lines from a chart series
 */
export function clearAllPriceLines(series: any) {
  // TradingView doesn't have a built-in method to clear all price lines
  // This is a placeholder - in actual implementation, you'd need to track
  // created price lines and remove them individually
  console.log('[ChartAnnotations] Clear all price lines requested');
}

/**
 * Capture chart as PNG image (for deep analysis)
 * 
 * Note: TradingView Lightweight Charts provides takeScreenshot() method
 * This returns a canvas that can be converted to base64
 */
export async function captureChartScreenshot(chartContainer: HTMLElement): Promise<string> {
  // Try to use html2canvas if available, otherwise use native methods
  try {
    // Check if chart has a takeScreenshot method (TradingView Lightweight Charts)
    const chart = (chartContainer as any).__chart;
    if (chart && typeof chart.takeScreenshot === 'function') {
      const canvas = chart.takeScreenshot();
      return canvas.toDataURL('image/png');
    }

    // Fallback: try to find canvas element and convert
    const canvas = chartContainer.querySelector('canvas');
    if (canvas) {
      return canvas.toDataURL('image/png');
    }

    throw new Error('No canvas found in chart container');
  } catch (error) {
    console.error('[ChartAnnotations] Failed to capture screenshot:', error);
    throw error;
  }
}
