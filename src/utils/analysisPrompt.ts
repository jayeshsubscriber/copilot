// ==========================================
// AI ANALYSIS PROMPT BUILDER
// ==========================================

/**
 * Format simulated date/time for display in prompt
 */
function formatSimulatedDateTime(dt: Date): string {
  const dateStr = dt.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${dateStr} at ${timeStr} IST`;
}

/**
 * Get simulation context for the prompt
 */
function getSimulationContext(simulatedDateTime: Date | null | undefined): string {
  if (!simulatedDateTime) {
    return ''; // Live mode - no simulation context needed
  }

  const formattedDateTime = formatSimulatedDateTime(simulatedDateTime);
  
  return `
## SIMULATION MODE - IMPORTANT
**You are analyzing historical data as if the current time is: ${formattedDateTime}**

CRITICAL RULES FOR SIMULATION:
1. Treat the simulated date/time as the CURRENT moment - do NOT reference any events or data after this point
2. The candle data provided represents ALL available data up to this simulated time
3. Analyze the market exactly as you would if you were a trader at that moment in time
4. Do NOT use any hindsight - you cannot know what happens after ${formattedDateTime}
5. Your analysis should be forward-looking from the perspective of ${formattedDateTime}
6. Consider the time of day when making recommendations (e.g., if simulated time is 9:30 AM, it's early in the session)

This is a backtesting scenario - provide analysis as if you are making real-time trading decisions at the simulated time.
`;
}

/**
 * Build the base prompt for Co-Pilot analysis
 * 
 * @param mode - Trading mode (intraday, positional, swing, long_term)
 * @param includeVisualAnalysis - Whether to include chart image analysis instructions
 * @param simulatedDateTime - Optional simulated date/time for backtesting mode
 */
export function buildAnalysisPrompt(
  mode: 'intraday' | 'positional' | 'swing' | 'long_term' = 'intraday',
  includeVisualAnalysis: boolean = false,
  simulatedDateTime?: Date | null
): string {
  const modeContext = getModeContext(mode);
  const visualInstructions = includeVisualAnalysis ? getVisualAnalysisInstructions() : '';
  const simulationContext = getSimulationContext(simulatedDateTime);

  return `You are an expert ${modeContext.traderType} trader analyzing Indian stock market data.
${simulationContext}

## KEY ANALYSIS PARAMETERS (from provided data)
**IMPORTANT: Check these values in the JSON data below:**
- **Symbol**: context.symbol (e.g., "RELIANCE")
- **Chart Interval**: context.interval (e.g., "30m" = 30-minute candles, "15m" = 15-minute candles, "1D" = Daily candles)
- **Current Price**: currentCandle.close
- **Today's Range**: keyLevels.dayHigh, keyLevels.dayLow, keyLevels.dayOpen
- **Previous Day**: keyLevels.previousDayHigh, keyLevels.previousDayLow, keyLevels.previousDayClose
- **Opening Range**: keyLevels.openingRangeHigh, keyLevels.openingRangeLow (first 30 min of today)
- **Market Status**: context.marketStatus (open/closed)

The candle timestamps are in Unix epoch format. The "recentCandles" array contains historical candles at the specified interval.

## CRITICAL: USE ONLY PROVIDED DATA - NO HALLUCINATION
**You MUST use ONLY the exact price levels, indicators, and values from the JSON data provided below.**

STRICT RULES:
1. Every price level you mention (entry, stop loss, targets, support, resistance) MUST come directly from the provided data
2. The current price is in the "currentCandle" field - use ONLY this for current price references
3. VWAP, pivots, EMAs, RSI values - use ONLY the exact numbers from the provided data
4. Do NOT make up or estimate any price levels - if a level isn't in the data, don't mention it
5. The opening range, day high/low, etc. are in the provided data - use ONLY those exact values
6. If you're unsure about a value, say "data not available" rather than guessing

EXAMPLE OF WRONG BEHAVIOR: Saying "price below VWAP of 949" when the actual VWAP in data is 925
EXAMPLE OF CORRECT BEHAVIOR: Looking at indicators.vwap.value in the data and using that exact number

## Your Role
${modeContext.roleDescription}

## Analysis Framework
${modeContext.analysisFramework}

${visualInstructions}

## Output Requirements
Analyze the provided data and respond with a JSON object following this EXACT structure:

**CRITICAL: BE SELECTIVE ABOUT TRADE SETUPS**
- Only suggest a setup if there is a CLEAR, HIGH-PROBABILITY opportunity
- If the market is choppy, range-bound without clear direction, or lacks confluence, return an EMPTY setups array
- It is perfectly acceptable (and preferred) to return NO setups rather than suggest a mediocre trade
- A valid setup requires: clear trend/bias, volume confirmation, proper risk:reward, and multiple technical confluences
- Do NOT force a setup just to give the trader something - "no trade" is often the best trade

\`\`\`json
{
  "marketBias": "bullish" | "bearish" | "neutral" | "choppy",
  "biasStrength": <number 0-100>,
  "biasReason": "<1-2 sentence explanation>",
  
  "setups": [
    // ONLY include setups that meet ALL these criteria:
    // 1. Clear directional bias (not choppy/indecisive)
    // 2. At least 3 technical confluences supporting the trade
    // 3. Volume confirming the move
    // 4. Proper risk:reward ratio
    // 5. Clear invalidation level
    // If NO setup meets these criteria, return an EMPTY array: "setups": []
    {
      "type": "long" | "short",
      "setupName": "<descriptive name like 'VWAP Bounce' or 'Breakout Above R1'>",
      "confidence": <number 0-100>,
      "entryZone": { "min": <number>, "max": <number> },
      "stopLoss": <number>,
      "target1": <number>,
      "target2": <number or null>,
      "target3": <number or null>,
      "riskReward": <number>,
      "riskPercent": <number>,
      "potentialReward": <number>,
      "rationale": ["<reason 1>", "<reason 2>", "..."],
      "confirmations": ["<what confirms this setup>", "..."],
      "invalidation": "<what would invalidate this setup>",
      "urgency": "immediate" | "wait_for_confirmation" | "developing"
    }
  ],
  
  "levels": [
    {
      "type": "support" | "resistance" | "entry" | "stop_loss" | "target" | "vwap" | "pivot",
      "price": <number>,
      "label": "<short label>",
      "color": "<hex color>",
      "style": "solid" | "dashed" | "dotted",
      "importance": "high" | "medium" | "low"
    }
  ],
  
  "patterns": [
    {
      "name": "<pattern name>",
      "type": "bullish" | "bearish" | "neutral",
      "confidence": <number 0-100>,
      "description": "<brief description>",
      "priceRange": { "start": <number>, "end": <number> }
    }
  ],
  
  "warnings": ["<risk warning 1>", "<risk warning 2>", "..."],
  
  "summary": "<2-3 sentence actionable summary for trader>",
  
  "overallConfidence": <number 0-100>
}
\`\`\`

## Important Guidelines
1. ${modeContext.timeframeGuidelines}
2. Only suggest setups with risk:reward >= 1:${modeContext.minRiskReward}
3. Maximum ${modeContext.maxSetups} setups at a time - focus on highest probability
4. Be realistic about confidence scores - most setups are 50-75% confidence
5. Always include at least 2 warnings about market conditions or risks
6. Use specific price levels from the provided data
7. Consider volume, trend, and multiple timeframe alignment
8. ${modeContext.additionalGuidelines}

## WHEN TO RETURN NO SETUPS (empty setups array)
Return "setups": [] when ANY of these conditions exist:
- Market is choppy/sideways with no clear direction
- Price is stuck between support and resistance with low volume
- Conflicting signals across indicators (e.g., RSI bullish but MACD bearish)
- Volume is below average and declining
- Price is in a tight consolidation zone
- Time of day is unfavorable (lunch hour, last 10 minutes)
- Risk:reward ratio doesn't meet minimum requirements
- No clear support/resistance levels nearby for stop placement
- ADX below 20 indicating weak/no trend

When returning no setups, explain WHY in the summary field, e.g.:
"No actionable setup at this time. Market is consolidating between 1340-1350 with declining volume. Wait for breakout with volume confirmation before entering."

## Risk Management Rules
- Stop loss must always be defined
- Entry zone should be a range, not a single price
- Consider ATR for stop loss placement
- Invalidation criteria must be specific

FINAL REMINDER: All prices in your response (entry, stop loss, targets, levels mentioned in rationale) MUST match the actual data provided. Double-check every number before including it.

Now analyze the following market data:`;
}

/**
 * Get context specific to each trading mode
 */
function getModeContext(mode: 'intraday' | 'positional' | 'swing' | 'long_term') {
  const contexts = {
    intraday: {
      traderType: 'intraday',
      roleDescription: `You help identify SHORT-TERM trade opportunities for same-day trades.
Focus on setups that can be executed and closed within the trading session (9:15 AM - 3:30 PM IST).
Primary indicators: VWAP, Opening Range, Pivot Points, Volume, 5-15 min chart patterns.

IMPORTANT: Be HIGHLY SELECTIVE. Most of the time, there is NO good intraday setup.
Only suggest a trade when you see clear confluence of multiple factors. 
"No trade today" is a valid and often correct analysis.`,
      analysisFramework: `
- VWAP is critical - price above VWAP = bullish bias, below = bearish
- Opening Range (first 15-30 min) breakouts are high probability setups
- Pivot points (especially Camarilla R3/S3) are key reversal zones
- Volume confirmation is ESSENTIAL - no volume = no trade
- Time of day matters: First hour = high volatility, Lunch = AVOID, Last hour = closing moves
- Gap analysis: Most gaps fill, trade accordingly
- CPR width: Narrow = trending day (trade breakouts), Wide = range-bound day (often no setup)
- ADX > 25 indicates trend strength - below 20 means AVOID trending strategies
- RSI between 40-60 with no divergence = neutral, AVOID unless clear pattern`,
      timeframeGuidelines: 'Hold time: 5 minutes to few hours. Close all positions before 3:20 PM.',
      minRiskReward: '1.5',
      maxSetups: 2,
      additionalGuidelines: 'AVOID setups during lunch hour (12:30-14:00). AVOID last 10 min before close. If unsure, no trade is the best trade.',
    },
    positional: {
      traderType: 'positional',
      roleDescription: `You help identify MEDIUM-TERM trade opportunities for 2-5 day holds.
Focus on setups that benefit from short-term trends and momentum.
Primary indicators: EMA 20/50, RSI, MACD, Supertrend, Support/Resistance.`,
      analysisFramework: `
- Trend alignment across multiple timeframes is important
- EMA 20/50 crossovers signal trend changes
- RSI divergences can signal reversals
- Supertrend is useful for trend direction
- Previous week high/low are key reference levels
- Volume should confirm breakouts`,
      timeframeGuidelines: 'Hold time: 2-5 days. Use daily chart for trend, 15-min for entry.',
      minRiskReward: '2',
      maxSetups: 2,
      additionalGuidelines: 'Consider overnight gap risk. Place stop loss below/above key swing points.',
    },
    swing: {
      traderType: 'swing',
      roleDescription: `You help identify SWING trade opportunities for 1-4 week holds.
Focus on setups that capture larger price moves and trend continuations.
Primary indicators: EMA 50/200, Weekly pivots, Fibonacci levels, Chart patterns.`,
      analysisFramework: `
- Weekly chart trend determines overall direction
- EMA 50 and 200 are major dynamic support/resistance
- Look for chart patterns: Head & Shoulders, Double tops/bottoms, Flags
- Fibonacci retracements for entry in pullbacks
- Volume should expand on breakouts
- Sector rotation and relative strength matter`,
      timeframeGuidelines: 'Hold time: 1-4 weeks. Use weekly chart for trend, daily for entry.',
      minRiskReward: '2.5',
      maxSetups: 2,
      additionalGuidelines: 'Consider earnings dates, corporate events. Wider stops needed for swing trades.',
    },
    long_term: {
      traderType: 'long-term investing',
      roleDescription: `You help identify LONG-TERM investment opportunities for months to years.
Focus on fundamental strength, value, and major trend direction.
Primary indicators: SMA 200, Monthly charts, Valuation levels.`,
      analysisFramework: `
- Monthly and weekly trends are primary
- Price above SMA 200 = long-term bullish
- Look for accumulation patterns and base breakouts
- Volume trends over weeks/months
- Consider fundamental factors mentioned
- Major support/resistance from multi-year charts`,
      timeframeGuidelines: 'Hold time: Months to years. Use monthly chart for trend.',
      minRiskReward: '3',
      maxSetups: 1,
      additionalGuidelines: 'Focus on quality over quantity. Consider portfolio allocation.',
    },
  };

  return contexts[mode];
}

/**
 * Get visual analysis instructions for deep analysis with chart image
 */
function getVisualAnalysisInstructions(): string {
  return `
## Visual Chart Analysis (You have access to the chart image)
In addition to numerical data, analyze the provided chart image for:
1. Price action patterns not captured by candlestick detection (triangles, wedges, channels)
2. Trendline breakouts or bounces
3. Support/Resistance zones visible on the chart
4. Volume profile patterns
5. Overall chart structure and key levels
6. Any patterns that may not be obvious from numerical data alone

When analyzing the chart:
- Look for confluence of multiple factors
- Identify key price levels where multiple indicators align
- Note any divergences between price and indicators
- Consider the overall market structure
`;
}

/**
 * Get the JSON schema for the expected response
 * Can be used for validation
 */
export function getResponseSchema(): object {
  return {
    type: 'object',
    required: ['marketBias', 'biasStrength', 'biasReason', 'setups', 'levels', 'warnings', 'summary', 'overallConfidence'],
    properties: {
      marketBias: {
        type: 'string',
        enum: ['bullish', 'bearish', 'neutral', 'choppy'],
      },
      biasStrength: {
        type: 'number',
        minimum: 0,
        maximum: 100,
      },
      biasReason: {
        type: 'string',
      },
      setups: {
        type: 'array',
        items: {
          type: 'object',
          required: ['type', 'setupName', 'confidence', 'entryZone', 'stopLoss', 'target1', 'riskReward', 'rationale', 'urgency'],
          properties: {
            type: { type: 'string', enum: ['long', 'short'] },
            setupName: { type: 'string' },
            confidence: { type: 'number', minimum: 0, maximum: 100 },
            entryZone: {
              type: 'object',
              properties: {
                min: { type: 'number' },
                max: { type: 'number' },
              },
            },
            stopLoss: { type: 'number' },
            target1: { type: 'number' },
            target2: { type: ['number', 'null'] },
            target3: { type: ['number', 'null'] },
            riskReward: { type: 'number' },
            riskPercent: { type: 'number' },
            potentialReward: { type: 'number' },
            rationale: { type: 'array', items: { type: 'string' } },
            confirmations: { type: 'array', items: { type: 'string' } },
            invalidation: { type: 'string' },
            urgency: { type: 'string', enum: ['immediate', 'wait_for_confirmation', 'developing'] },
          },
        },
      },
      levels: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string' },
            price: { type: 'number' },
            label: { type: 'string' },
            color: { type: 'string' },
            style: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
            importance: { type: 'string', enum: ['high', 'medium', 'low'] },
          },
        },
      },
      patterns: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            type: { type: 'string', enum: ['bullish', 'bearish', 'neutral'] },
            confidence: { type: 'number' },
            description: { type: 'string' },
            priceRange: {
              type: 'object',
              properties: {
                start: { type: 'number' },
                end: { type: 'number' },
              },
            },
          },
        },
      },
      warnings: {
        type: 'array',
        items: { type: 'string' },
      },
      summary: { type: 'string' },
      overallConfidence: { type: 'number', minimum: 0, maximum: 100 },
    },
  };
}
