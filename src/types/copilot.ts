// ==========================================
// CO-PILOT TRADING AGENT - TYPE DEFINITIONS
// ==========================================

// ===== BASE TYPES =====

export interface OHLCData {
  time: string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LineData {
  time: string | number;
  value: number;
}

export interface HistogramData {
  time: string | number;
  value: number;
  color: string;
}

// ===== INDICATOR TYPES =====

export interface SupertrendResult {
  value: number;
  direction: 'bullish' | 'bearish';
  time: string | number;
}

export interface StochasticResult {
  k: number;
  d: number;
  time: string | number;
}

export interface BollingerBandsResult {
  upper: number;
  middle: number;
  lower: number;
  time: string | number;
}

export interface MACDValues {
  macd: number;
  signal: number;
  histogram: number;
}

export interface VWAPResult {
  vwap: number;
  upperBand: number;  // +2 std dev
  lowerBand: number;  // -2 std dev
  time: string | number;
}

// ===== PIVOT POINT TYPES =====

export interface ClassicPivotPoints {
  pp: number;    // Pivot Point
  r1: number;    // Resistance 1
  r2: number;    // Resistance 2
  r3: number;    // Resistance 3
  s1: number;    // Support 1
  s2: number;    // Support 2
  s3: number;    // Support 3
}

export interface CamarillaPivotPoints {
  r1: number;
  r2: number;
  r3: number;
  r4: number;
  s1: number;
  s2: number;
  s3: number;
  s4: number;
}

export interface CPRPivotPoints {
  pivot: number;
  bc: number;     // Bottom Central
  tc: number;     // Top Central
  width: number;  // CPR width percentage
  isNarrow: boolean; // Narrow CPR suggests trending day
}

export interface AllPivotPoints {
  classic: ClassicPivotPoints;
  camarilla: CamarillaPivotPoints;
  cpr: CPRPivotPoints;
}

// ===== CANDLESTICK PATTERN TYPES =====

export type PatternType = 'bullish' | 'bearish' | 'neutral';
export type PatternStrength = 'strong' | 'moderate' | 'weak';

export interface CandlePattern {
  name: string;
  type: PatternType;
  strength: PatternStrength;
  description: string;
}

export interface DetectedPattern {
  pattern: CandlePattern;
  candlesAgo: number;
  time: string | number;
}

export interface CandlestickPatternResult {
  current: CandlePattern[];
  recent: DetectedPattern[];
}

// Pattern names for reference
export type SingleCandlePattern = 
  | 'doji'
  | 'hammer'
  | 'inverted_hammer'
  | 'shooting_star'
  | 'spinning_top'
  | 'marubozu_bullish'
  | 'marubozu_bearish'
  | 'dragonfly_doji'
  | 'gravestone_doji';

export type DoubleCandlePattern =
  | 'bullish_engulfing'
  | 'bearish_engulfing'
  | 'piercing_line'
  | 'dark_cloud_cover'
  | 'tweezer_top'
  | 'tweezer_bottom'
  | 'bullish_harami'
  | 'bearish_harami';

export type TripleCandlePattern =
  | 'morning_star'
  | 'evening_star'
  | 'three_white_soldiers'
  | 'three_black_crows'
  | 'three_inside_up'
  | 'three_inside_down';

// ===== VOLUME ANALYSIS TYPES =====

export interface VolumeAnalysis {
  currentVolume: number;
  averageVolume: number;
  volumeRatio: number;        // current / average
  isVolumeSpike: boolean;     // >2x average
  volumeTrend: 'increasing' | 'decreasing' | 'stable';
  volumePercentile: number;   // Where current volume sits in recent history
}

// ===== TREND ANALYSIS TYPES =====

export type TrendDirection = 'bullish' | 'bearish' | 'sideways';
export type PricePosition = 'above' | 'below' | 'at';
export type EMAAlignment = 'bullish' | 'bearish' | 'mixed';

export interface TrendAnalysis {
  shortTermTrend: TrendDirection;   // Based on EMA 9/20
  mediumTermTrend: TrendDirection;  // Based on EMA 20/50
  longTermTrend: TrendDirection;    // Based on price vs SMA 200
  priceVsVwap: PricePosition;
  priceVsEma20: PricePosition;
  priceVsEma50: PricePosition;
  higherHighs: boolean;
  higherLows: boolean;
  lowerHighs: boolean;
  lowerLows: boolean;
  emaAlignment: EMAAlignment;
  trendStrength: number;  // 0-100, based on ADX
}

// ===== GAP ANALYSIS TYPES =====

export type GapType = 'gap_up' | 'gap_down' | 'flat';

export interface GapAnalysis {
  gapType: GapType;
  gapPercent: number;
  gapPoints: number;           // Absolute gap in price
  gapFilled: boolean;
  gapFillLevel: number;        // Previous close
  currentVsGapFill: number;    // Distance from gap fill level
}

// ===== KEY LEVELS TYPES =====

export interface KeyLevels {
  // Previous Day
  previousDayHigh: number;
  previousDayLow: number;
  previousDayClose: number;
  previousDayOpen: number;
  
  // Current Day
  dayOpen: number;
  dayHigh: number;
  dayLow: number;
  
  // Opening Range (first 15 minutes)
  openingRangeHigh: number;
  openingRangeLow: number;
  openingRangeMid: number;
  
  // Weekly
  weekHigh: number;
  weekLow: number;
}

// ===== MARKET CONTEXT TYPES =====

export type MarketStatus = 'pre_open' | 'open' | 'closing_soon' | 'closed';

export interface MarketContext {
  symbol: string;
  interval: string;
  marketStatus: MarketStatus;
  timeOfDay: string;           // "09:45" IST
  minutesSinceOpen: number;
  isFirstHour: boolean;        // 9:15 - 10:15 (high volatility)
  isLastHour: boolean;         // 14:30 - 15:30 (closing moves)
  isLunchTime: boolean;        // 12:30 - 14:00 (typically low volume)
}

// ===== USER PREFERENCES TYPES =====

export type TradeStyle = 'all' | 'scalping' | 'momentum' | 'breakout';

// Analysis interval for intraday mode (independent of chart interval)
export type AnalysisInterval = '5m' | '15m';

export interface CoPilotPreferences {
  riskPercent: number;
  preferredRiskReward: number;
  tradeStyle: TradeStyle;
  selectedIndicators: string[];
  minConfidenceThreshold: number;
  enableAutoAnalysis: boolean;
  enableSoundAlerts: boolean;
  // Intraday analysis interval (independent of chart view)
  analysisInterval: AnalysisInterval;
}

// ===== COMPLETE ANALYSIS INPUT =====

export interface CoPilotAnalysisInput {
  // Basic Price Data
  currentCandle: OHLCData;
  recentCandles: OHLCData[];
  
  // Pre-computed Indicators
  indicators: {
    ema9: number;
    ema20: number;
    ema50: number;
    sma200: number;
    vwap: VWAPResult;
    rsi: number;
    macd: MACDValues;
    stochastic: StochasticResult;
    supertrend: SupertrendResult;
    atr: number;
    adx: number;
    bollingerBands: BollingerBandsResult;
  };
  
  // Pre-computed Pivot Points
  pivotPoints: AllPivotPoints;
  
  // Pre-computed Key Levels
  keyLevels: KeyLevels;
  
  // Pre-computed Gap Analysis
  gapAnalysis: GapAnalysis;
  
  // Pre-computed Candlestick Patterns
  candlestickPatterns: CandlestickPatternResult;
  
  // Pre-computed Volume Analysis
  volumeAnalysis: VolumeAnalysis;
  
  // Pre-computed Trend Analysis
  trendAnalysis: TrendAnalysis;
  
  // Context
  context: MarketContext;
  
  // User Preferences
  preferences: CoPilotPreferences;
  
  // Optional: Chart Screenshot for deep analysis
  chartScreenshot?: string;
}

// ===== AI OUTPUT TYPES =====

export type MarketBias = 'bullish' | 'bearish' | 'neutral' | 'choppy';
export type SetupUrgency = 'immediate' | 'wait_for_confirmation' | 'developing';

export interface TradeSetup {
  type: 'long' | 'short';
  setupName: string;
  confidence: number;           // 0-100
  
  // Levels
  entryZone: { min: number; max: number };
  stopLoss: number;
  target1: number;
  target2?: number;
  target3?: number;
  
  // Calculated Metrics
  riskReward: number;
  riskPercent: number;
  potentialReward: number;
  
  // Reasoning
  rationale: string[];
  confirmations: string[];
  invalidation: string;
  
  // Timing
  urgency: SetupUrgency;
}

export type ChartLevelType = 
  | 'support' 
  | 'resistance' 
  | 'entry' 
  | 'stop_loss' 
  | 'target' 
  | 'vwap' 
  | 'pivot'
  | 'trendline';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export interface ChartLevel {
  type: ChartLevelType;
  price: number;
  label: string;
  color: string;
  style: LineStyle;
  importance: 'high' | 'medium' | 'low';
}

export interface DetectedChartPattern {
  name: string;
  type: PatternType;
  confidence: number;
  description: string;
  priceRange: { start: number; end: number };
  timeRange: { start: string | number; end: string | number };
}

export interface CoPilotAnalysisOutput {
  // Overall Market Assessment
  marketBias: MarketBias;
  biasStrength: number;        // 0-100
  biasReason: string;
  
  // Trade Setups (can be multiple)
  setups: TradeSetup[];
  
  // Key Levels to Draw on Chart
  levels: ChartLevel[];
  
  // Patterns Detected
  patterns: DetectedChartPattern[];
  
  // Risk Warnings
  warnings: string[];
  
  // Actionable Summary
  summary: string;
  
  // Overall Confidence
  overallConfidence: number;   // 0-100
  
  // Timestamp
  analysisTime: string;
}

// ===== CO-PILOT STATE TYPES =====

export type CoPilotMode = 'intraday' | 'positional' | 'swing' | 'long_term';
export type AnalysisStatus = 'idle' | 'analyzing' | 'success' | 'error';

export interface CoPilotState {
  mode: CoPilotMode;
  isEnabled: boolean;
  isPanelOpen: boolean;
  status: AnalysisStatus;
  lastAnalysis: CoPilotAnalysisOutput | null;
  lastAnalysisTime: Date | null;
  error: string | null;
  preferences: CoPilotPreferences;
}

// ===== CHART ANNOTATION TYPES =====

export interface ChartMarker {
  time: string | number;
  position: 'aboveBar' | 'belowBar' | 'inBar';
  color: string;
  shape: 'circle' | 'square' | 'arrowUp' | 'arrowDown';
  text: string;
}

export interface ChartPriceLine {
  price: number;
  color: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  axisLabelVisible: boolean;
  title: string;
}

export interface ChartAnnotations {
  markers: ChartMarker[];
  priceLines: ChartPriceLine[];
}

// ==========================================
// SIMULATION / BACKTESTING TYPES
// ==========================================

export interface SimulationState {
  isActive: boolean;
  simulatedDateTime: Date | null;
  currentIndex: number;  // Current candle index being shown
  totalCandles: number;  // Total candles available up to simulated time
}

export interface SimulationConfig {
  date: string;  // YYYY-MM-DD format
  time: string;  // HH:mm format (24-hour)
}

export type TimeInterval = '1m' | '5m' | '15m' | '30m' | '1D' | '1W' | '1M';
