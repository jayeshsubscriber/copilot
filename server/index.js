import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import WebSocket from 'ws';
import protobuf from 'protobufjs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Create HTTP server and Socket.io
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(cors());
app.use(express.json());

const UPSTOX_BASE_URL = 'https://api.upstox.com/v2';
const ACCESS_TOKEN = process.env.UPSTOX_ACCESS_TOKEN;

// WebSocket state
let upstoxWs = null;
let protobufRoot = null;
let subscribedInstruments = new Set();
let marketStatus = {};
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

// Load protobuf definition from official Upstox proto file
async function loadProtobuf() {
  try {
    const protoPath = join(__dirname, 'MarketDataFeed.proto');
    protobufRoot = await protobuf.load(protoPath);
    console.log('Protobuf schema loaded from file successfully');
    return true;
  } catch (error) {
    console.error('Failed to load protobuf:', error);
    return false;
  }
}

// Get WebSocket authorization URL (V3)
async function getWebSocketUrl() {
  try {
    // Use V3 endpoint
    const response = await fetch('https://api.upstox.com/v3/feed/market-data-feed/authorize', {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Failed to get WebSocket URL:', errorText);
      return null;
    }

    const data = await response.json();
    console.log('WebSocket auth response:', JSON.stringify(data));
    return data.data?.authorized_redirect_uri || data.data?.authorizedRedirectUri;
  } catch (error) {
    console.error('Error getting WebSocket URL:', error);
    return null;
  }
}

// Connect to Upstox WebSocket
async function connectToUpstox() {
  if (upstoxWs && upstoxWs.readyState === WebSocket.OPEN) {
    console.log('Already connected to Upstox WebSocket');
    return;
  }

  const wsUrl = await getWebSocketUrl();
  if (!wsUrl) {
    console.error('Could not get WebSocket authorization URL');
    io.emit('connection_status', { status: 'error', message: 'Failed to get authorization' });
    return;
  }

  console.log('Connecting to Upstox WebSocket...');
  io.emit('connection_status', { status: 'connecting', message: 'Connecting to market feed...' });

  upstoxWs = new WebSocket(wsUrl, {
    headers: {
      'Authorization': `Bearer ${ACCESS_TOKEN}`,
    },
  });

  upstoxWs.binaryType = 'arraybuffer';

  upstoxWs.on('open', () => {
    console.log('Connected to Upstox WebSocket');
    reconnectAttempts = 0;
    io.emit('connection_status', { status: 'connected', message: 'Connected to market feed' });

    // Re-subscribe to any instruments
    if (subscribedInstruments.size > 0) {
      subscribeToInstruments(Array.from(subscribedInstruments));
    }
  });

  upstoxWs.on('message', (data) => {
    try {
      let message;
      
      // Convert Buffer to Uint8Array if needed
      const uint8Data = data instanceof Buffer ? new Uint8Array(data) : 
                        data instanceof ArrayBuffer ? new Uint8Array(data) : data;
      
      // Try to decode as protobuf first
      if (protobufRoot && uint8Data instanceof Uint8Array) {
        try {
          const FeedResponse = protobufRoot.lookupType('com.upstox.marketdatafeederv3udapi.rpc.proto.FeedResponse');
          const decoded = FeedResponse.decode(uint8Data);
          message = FeedResponse.toObject(decoded, { 
            defaults: true,
            longs: Number,
            enums: String,
          });
          // console.log('Decoded protobuf message:', JSON.stringify(message).substring(0, 500));
        } catch (protoError) {
          console.log('Protobuf decode failed:', protoError.message);
          // If protobuf decode fails, try JSON
          try {
            const textDecoder = new TextDecoder('utf-8');
            const jsonString = textDecoder.decode(uint8Data);
            message = JSON.parse(jsonString);
          } catch (jsonError) {
            console.error('Both protobuf and JSON decode failed');
            return;
          }
        }
      } else if (typeof data === 'string') {
        message = JSON.parse(data);
      } else {
        console.log('Unknown data type:', typeof data);
        return;
      }

      if (!message) return;

      // Handle different message types
      // Type enum: 0 = initial_feed, 1 = live_feed, 2 = market_info
      const msgType = message.type;
      
      if (msgType === 'market_info' || msgType === 2) {
        // Market info message
        const segmentStatus = message.marketInfo?.segmentStatus || {};
        // Convert enum values to strings
        const statusMap = {};
        for (const [segment, status] of Object.entries(segmentStatus)) {
          // MarketStatus enum: 0=PRE_OPEN_START, 1=PRE_OPEN_END, 2=NORMAL_OPEN, 3=NORMAL_CLOSE, 4=CLOSING_START, 5=CLOSING_END
          const statusNames = ['PRE_OPEN_START', 'PRE_OPEN_END', 'NORMAL_OPEN', 'NORMAL_CLOSE', 'CLOSING_START', 'CLOSING_END'];
          statusMap[segment] = typeof status === 'number' ? statusNames[status] : status;
        }
        marketStatus = statusMap;
        io.emit('market_status', marketStatus);
        console.log('Market status received:', Object.keys(marketStatus).length, 'segments');
      } else if (msgType === 'live_feed' || msgType === 1 || msgType === 'initial_feed' || msgType === 0) {
        // Live feed or initial feed message
        if (message.feeds) {
          for (const [instrumentKey, feedData] of Object.entries(message.feeds)) {
            const ltpc = feedData.ltpc || feedData.fullFeed?.marketFF?.ltpc || feedData.fullFeed?.indexFF?.ltpc || feedData.firstLevelWithGreeks?.ltpc;
            const ohlc = feedData.fullFeed?.marketFF?.marketOHLC?.ohlc || feedData.fullFeed?.indexFF?.marketOHLC?.ohlc;
            
            if (ltpc) {
              const update = {
                instrumentKey,
                ltp: ltpc.ltp,
                ltt: Number(ltpc.ltt),
                ltq: Number(ltpc.ltq),
                cp: ltpc.cp,
                ohlc: ohlc,
                timestamp: Number(message.currentTs),
              };
              io.emit('price_update', update);
              console.log('Price update:', instrumentKey, 'LTP:', ltpc.ltp);
            }
          }
        }
      } else {
        console.log('Unknown message type:', msgType);
      }
    } catch (error) {
      console.error('Error processing WebSocket message:', error);
    }
  });

  upstoxWs.on('close', (code, reason) => {
    console.log(`Upstox WebSocket closed: ${code} - ${reason}`);
    io.emit('connection_status', { status: 'disconnected', message: 'Disconnected from market feed' });
    
    // Attempt to reconnect
    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      reconnectAttempts++;
      console.log(`Attempting to reconnect (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`);
      setTimeout(connectToUpstox, 5000);
    }
  });

  upstoxWs.on('error', (error) => {
    console.error('Upstox WebSocket error:', error);
    io.emit('connection_status', { status: 'error', message: 'WebSocket error' });
  });
}

// Subscribe to instruments
function subscribeToInstruments(instrumentKeys) {
  if (!upstoxWs || upstoxWs.readyState !== WebSocket.OPEN) {
    console.log('WebSocket not connected, queuing subscription');
    instrumentKeys.forEach((key) => subscribedInstruments.add(key));
    return;
  }

  const subscribeMessage = {
    guid: `sub_${Date.now()}`,
    method: 'sub',
    data: {
      mode: 'ltpc',
      instrumentKeys: instrumentKeys,
    },
  };

  // Send as binary (Upstox requires binary format)
  const messageBuffer = Buffer.from(JSON.stringify(subscribeMessage));
  upstoxWs.send(messageBuffer);
  
  instrumentKeys.forEach((key) => subscribedInstruments.add(key));
  console.log(`Subscribed to: ${instrumentKeys.join(', ')}`);
}

// Unsubscribe from instruments
function unsubscribeFromInstruments(instrumentKeys) {
  if (!upstoxWs || upstoxWs.readyState !== WebSocket.OPEN) {
    return;
  }

  const unsubscribeMessage = {
    guid: `unsub_${Date.now()}`,
    method: 'unsub',
    data: {
      instrumentKeys: instrumentKeys,
    },
  };

  const messageBuffer = Buffer.from(JSON.stringify(unsubscribeMessage));
  upstoxWs.send(messageBuffer);
  
  instrumentKeys.forEach((key) => subscribedInstruments.delete(key));
  console.log(`Unsubscribed from: ${instrumentKeys.join(', ')}`);
}

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Send current market status if available
  if (Object.keys(marketStatus).length > 0) {
    socket.emit('market_status', marketStatus);
  }

  // Send current connection status
  if (upstoxWs) {
    const status = upstoxWs.readyState === WebSocket.OPEN ? 'connected' : 'connecting';
    socket.emit('connection_status', { status, message: status === 'connected' ? 'Connected to market feed' : 'Connecting...' });
  }

  // Handle subscribe request from client
  socket.on('subscribe', (instrumentKeys) => {
    console.log('Subscribe request:', instrumentKeys);
    subscribeToInstruments(Array.isArray(instrumentKeys) ? instrumentKeys : [instrumentKeys]);
  });

  // Handle unsubscribe request
  socket.on('unsubscribe', (instrumentKeys) => {
    unsubscribeFromInstruments(Array.isArray(instrumentKeys) ? instrumentKeys : [instrumentKeys]);
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Proxy endpoint for historical candle data
app.get('/api/historical/:instrumentKey/:interval/:toDate/:fromDate', async (req, res) => {
  try {
    const { instrumentKey, interval, toDate, fromDate } = req.params;
    
    const url = `${UPSTOX_BASE_URL}/historical-candle/${instrumentKey}/${interval}/${toDate}/${fromDate}`;
    
    console.log(`Fetching: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Upstox API error: ${response.status} - ${errorText}`);
      return res.status(response.status).json({ 
        error: 'Upstox API error', 
        status: response.status,
        message: errorText 
      });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

// Proxy endpoint for live OHLC data (V3 API)
// Intervals: 1d (daily), I1 (1-minute), I30 (30-minute)
app.get('/api/ohlc/:instrumentKey/:interval', async (req, res) => {
  try {
    const { instrumentKey, interval } = req.params;
    
    // Map our intervals to Upstox V3 format
    const intervalMap = {
      '1minute': 'I1',
      '30minute': 'I30',
      'day': '1d',
      '1d': '1d',
      'I1': 'I1',
      'I30': 'I30',
    };
    
    const upstoxInterval = intervalMap[interval] || '1d';
    const url = `https://api.upstox.com/v3/market-quote/ohlc?instrument_key=${encodeURIComponent(instrumentKey)}&interval=${upstoxInterval}`;
    
    console.log(`Fetching live OHLC: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Upstox OHLC API error: ${response.status} - ${errorText}`);
      return res.status(response.status).json({ 
        error: 'Upstox API error', 
        status: response.status,
        message: errorText 
      });
    }

    const data = await response.json();
    console.log('Live OHLC response:', JSON.stringify(data));
    res.json(data);
  } catch (error) {
    console.error('Server error fetching live OHLC:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

// Proxy endpoint for Intraday Candle Data V3 API (today's candles)
// This returns ALL candles for the current trading day
app.get('/api/intraday/:instrumentKey/:unit/:interval', async (req, res) => {
  try {
    const { instrumentKey, interval, unit } = req.params;
    
    // Construct the V3 Intraday Candle URL
    // Format: /v3/historical-candle/intraday/{instrument_key}/{unit}/{interval}
    // unit: minutes, hours, days
    // interval: 1-300 for minutes, 1-5 for hours, 1 for days
    const url = `https://api.upstox.com/v3/historical-candle/intraday/${instrumentKey}/${unit}/${interval}`;
    
    console.log(`Fetching intraday candles: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Upstox Intraday API error: ${response.status} - ${errorText}`);
      return res.status(response.status).json({ 
        error: 'Upstox API error', 
        status: response.status,
        message: errorText 
      });
    }

    const data = await response.json();
    console.log(`Intraday API response: ${data.data?.candles?.length || 0} candles`);
    res.json(data);
  } catch (error) {
    console.error('Server error fetching intraday candles:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    websocket: upstoxWs?.readyState === WebSocket.OPEN ? 'connected' : 'disconnected',
    subscribedInstruments: Array.from(subscribedInstruments),
    marketStatus,
  });
});

// ==========================================
// CO-PILOT AI ANALYSIS ENDPOINT (GEMINI)
// ==========================================

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';

/**
 * Co-Pilot Analysis Endpoint
 * POST /api/copilot/analyze
 * 
 * Accepts pre-computed analysis data and returns AI-generated trade setups
 */
app.post('/api/copilot/analyze', async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({ 
        error: 'Gemini API key not configured',
        message: 'Please set GEMINI_API_KEY in your .env file'
      });
    }

    const { analysisInput, prompt } = req.body;

    if (!analysisInput || !prompt) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        message: 'Both analysisInput and prompt are required'
      });
    }

    console.log(`[CoPilot] Analyzing ${analysisInput.context?.symbol} on ${analysisInput.context?.interval}`);

    // Build the full prompt with data
    const fullPrompt = buildAnalysisPrompt(prompt, analysisInput);

    // Call Gemini API
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

    // Build request body based on model
    const isGemini3 = GEMINI_MODEL.includes('gemini-3');
    console.log(`[CoPilot] Using model: ${GEMINI_MODEL}, isGemini3: ${isGemini3}`);
    
    const requestBody = {
      contents: [{
        role: 'user',
        parts: [{ text: fullPrompt }]
      }],
      generationConfig: {
        temperature: 0.3,  // Lower for more consistent analysis
        topP: 0.8,
        topK: 40,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',  // Request JSON output
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
      ],
    };
    
    // Note: thinkingConfig removed for now - may not be fully supported
    // If you want to enable it later:
    // if (isGemini3) {
    //   requestBody.generationConfig.thinkingConfig = { thinkingBudget: 1024 };
    // }

    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      console.error('[CoPilot] Gemini API error:', errorText);
      return res.status(geminiResponse.status).json({
        error: 'Gemini API error',
        message: errorText,
      });
    }

    const geminiData = await geminiResponse.json();
    
    // Log the full response for debugging
    console.log('[CoPilot] Gemini response structure:', JSON.stringify(geminiData).substring(0, 500));
    
    // Extract the text response - handle Gemini 3 thinking mode
    // Gemini 3 with thinking may have multiple parts: thought + text
    let responseText = null;
    const parts = geminiData.candidates?.[0]?.content?.parts || [];
    
    for (const part of parts) {
      // Skip thinking parts, look for the actual text response
      if (part.text && !part.thought) {
        responseText = part.text;
        break;
      }
    }
    
    // Fallback to first part if no specific text found
    if (!responseText && parts.length > 0) {
      responseText = parts[parts.length - 1]?.text || parts[0]?.text;
    }

    if (!responseText) {
      console.error('[CoPilot] No response from Gemini. Full response:', JSON.stringify(geminiData));
      return res.status(500).json({
        error: 'No response from AI',
        message: 'Gemini returned empty response',
        debug: geminiData,
      });
    }
    
    console.log('[CoPilot] Response text (first 200 chars):', responseText.substring(0, 200));

    // Parse JSON response
    let analysisResult;
    try {
      // Clean up response if needed (remove markdown code blocks)
      let cleanedResponse = responseText.trim();
      if (cleanedResponse.startsWith('```json')) {
        cleanedResponse = cleanedResponse.slice(7);
      }
      if (cleanedResponse.startsWith('```')) {
        cleanedResponse = cleanedResponse.slice(3);
      }
      if (cleanedResponse.endsWith('```')) {
        cleanedResponse = cleanedResponse.slice(0, -3);
      }
      
      analysisResult = JSON.parse(cleanedResponse.trim());
    } catch (parseError) {
      console.error('[CoPilot] Failed to parse Gemini response as JSON:', parseError);
      // Return raw response for debugging
      return res.status(500).json({
        error: 'Failed to parse AI response',
        rawResponse: responseText,
      });
    }

    // Add timestamp
    analysisResult.analysisTime = new Date().toISOString();

    console.log(`[CoPilot] Analysis complete: ${analysisResult.setups?.length || 0} setups found`);

    res.json({
      success: true,
      analysis: analysisResult,
    });

  } catch (error) {
    console.error('[CoPilot] Server error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * Co-Pilot Analysis with Image (for deep analysis)
 * POST /api/copilot/analyze-with-image
 */
app.post('/api/copilot/analyze-with-image', async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({ 
        error: 'Gemini API key not configured',
        message: 'Please set GEMINI_API_KEY in your .env file'
      });
    }

    const { analysisInput, prompt, chartImage } = req.body;

    if (!analysisInput || !prompt) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        message: 'analysisInput and prompt are required'
      });
    }

    console.log(`[CoPilot] Deep analysis with chart image for ${analysisInput.context?.symbol}`);

    // Build the full prompt
    const fullPrompt = buildAnalysisPrompt(prompt, analysisInput);

    // Prepare content parts
    const parts = [{ text: fullPrompt }];

    // Add image if provided
    if (chartImage) {
      // chartImage should be base64 encoded
      const imageData = chartImage.replace(/^data:image\/\w+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: 'image/png',
          data: imageData,
        }
      });
    }

    // Use configured model for all tasks (Gemini 3 Flash supports vision)
    const modelToUse = GEMINI_MODEL;
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelToUse}:generateContent?key=${GEMINI_API_KEY}`;

    // Build request body for deep analysis
    const deepRequestBody = {
      contents: [{
        role: 'user',
        parts: parts
      }],
      generationConfig: {
        temperature: 0.3,
        topP: 0.8,
        topK: 40,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
      ],
    };

    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(deepRequestBody),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      console.error('[CoPilot] Gemini API error:', errorText);
      return res.status(geminiResponse.status).json({
        error: 'Gemini API error',
        message: errorText,
      });
    }

    const geminiData = await geminiResponse.json();
    const responseText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!responseText) {
      return res.status(500).json({
        error: 'No response from AI',
        message: 'Gemini returned empty response',
      });
    }

    // Parse JSON response
    let analysisResult;
    try {
      let cleanedResponse = responseText.trim();
      if (cleanedResponse.startsWith('```json')) {
        cleanedResponse = cleanedResponse.slice(7);
      }
      if (cleanedResponse.startsWith('```')) {
        cleanedResponse = cleanedResponse.slice(3);
      }
      if (cleanedResponse.endsWith('```')) {
        cleanedResponse = cleanedResponse.slice(0, -3);
      }
      
      analysisResult = JSON.parse(cleanedResponse.trim());
    } catch (parseError) {
      console.error('[CoPilot] Failed to parse response:', parseError);
      return res.status(500).json({
        error: 'Failed to parse AI response',
        rawResponse: responseText,
      });
    }

    analysisResult.analysisTime = new Date().toISOString();
    analysisResult.analysisType = chartImage ? 'deep' : 'quick';

    console.log(`[CoPilot] Deep analysis complete: ${analysisResult.setups?.length || 0} setups found`);

    res.json({
      success: true,
      analysis: analysisResult,
    });

  } catch (error) {
    console.error('[CoPilot] Server error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * Build the full analysis prompt with data
 */
function buildAnalysisPrompt(basePrompt, analysisInput) {
  const { 
    currentCandle, 
    indicators, 
    pivotPoints, 
    keyLevels, 
    gapAnalysis, 
    candlestickPatterns,
    volumeAnalysis,
    trendAnalysis,
    context,
    preferences
  } = analysisInput;

  // Format the data sections
  const sections = [];

  // Current Price Section
  if (currentCandle) {
    sections.push(`## Current Price Data
- Symbol: ${context?.symbol || 'N/A'}
- Interval: ${context?.interval || 'N/A'}
- Time: ${context?.timeOfDay || 'N/A'} IST
- Open: ${currentCandle.open}
- High: ${currentCandle.high}
- Low: ${currentCandle.low}
- Close: ${currentCandle.close}
- Volume: ${currentCandle.volume}`);
  }

  // Indicators Section
  if (indicators) {
    sections.push(`## Technical Indicators
- EMA 9: ${indicators.ema9?.toFixed(2) || 'N/A'}
- EMA 20: ${indicators.ema20?.toFixed(2) || 'N/A'}
- EMA 50: ${indicators.ema50?.toFixed(2) || 'N/A'}
- SMA 200: ${indicators.sma200?.toFixed(2) || 'N/A'}
- VWAP: ${indicators.vwap?.vwap?.toFixed(2) || 'N/A'}
- RSI(14): ${indicators.rsi?.toFixed(2) || 'N/A'}
- MACD: ${indicators.macd?.macd?.toFixed(2) || 'N/A'} | Signal: ${indicators.macd?.signal?.toFixed(2) || 'N/A'} | Histogram: ${indicators.macd?.histogram?.toFixed(2) || 'N/A'}
- Supertrend: ${indicators.supertrend?.value?.toFixed(2) || 'N/A'} (${indicators.supertrend?.direction || 'N/A'})
- ATR(14): ${indicators.atr?.toFixed(2) || 'N/A'}
- ADX: ${indicators.adx?.toFixed(2) || 'N/A'}
- Stochastic: %K=${indicators.stochastic?.k?.toFixed(2) || 'N/A'} %D=${indicators.stochastic?.d?.toFixed(2) || 'N/A'}
- Bollinger Bands: Upper=${indicators.bollingerBands?.upper?.toFixed(2) || 'N/A'} Middle=${indicators.bollingerBands?.middle?.toFixed(2) || 'N/A'} Lower=${indicators.bollingerBands?.lower?.toFixed(2) || 'N/A'}`);
  }

  // Pivot Points Section
  if (pivotPoints) {
    const { classic, camarilla, cpr } = pivotPoints;
    sections.push(`## Pivot Points
### Classic Pivots
- R3: ${classic?.r3?.toFixed(2) || 'N/A'}
- R2: ${classic?.r2?.toFixed(2) || 'N/A'}
- R1: ${classic?.r1?.toFixed(2) || 'N/A'}
- PP: ${classic?.pp?.toFixed(2) || 'N/A'}
- S1: ${classic?.s1?.toFixed(2) || 'N/A'}
- S2: ${classic?.s2?.toFixed(2) || 'N/A'}
- S3: ${classic?.s3?.toFixed(2) || 'N/A'}

### Camarilla Pivots
- R4: ${camarilla?.r4?.toFixed(2) || 'N/A'} | R3: ${camarilla?.r3?.toFixed(2) || 'N/A'} | R2: ${camarilla?.r2?.toFixed(2) || 'N/A'} | R1: ${camarilla?.r1?.toFixed(2) || 'N/A'}
- S1: ${camarilla?.s1?.toFixed(2) || 'N/A'} | S2: ${camarilla?.s2?.toFixed(2) || 'N/A'} | S3: ${camarilla?.s3?.toFixed(2) || 'N/A'} | S4: ${camarilla?.s4?.toFixed(2) || 'N/A'}

### CPR (Central Pivot Range)
- Top Central: ${cpr?.tc?.toFixed(2) || 'N/A'}
- Pivot: ${cpr?.pivot?.toFixed(2) || 'N/A'}
- Bottom Central: ${cpr?.bc?.toFixed(2) || 'N/A'}
- CPR Width: ${cpr?.width?.toFixed(2) || 'N/A'}% (${cpr?.isNarrow ? 'NARROW - Expect trending day' : 'WIDE - Expect range-bound day'})`);
  }

  // Key Levels Section
  if (keyLevels) {
    sections.push(`## Key Reference Levels
### Previous Day
- High: ${keyLevels.previousDayHigh?.toFixed(2) || 'N/A'}
- Low: ${keyLevels.previousDayLow?.toFixed(2) || 'N/A'}
- Close: ${keyLevels.previousDayClose?.toFixed(2) || 'N/A'}

### Current Day
- Open: ${keyLevels.dayOpen?.toFixed(2) || 'N/A'}
- High: ${keyLevels.dayHigh?.toFixed(2) || 'N/A'}
- Low: ${keyLevels.dayLow?.toFixed(2) || 'N/A'}

### Opening Range (First 15 min)
- High: ${keyLevels.openingRangeHigh?.toFixed(2) || 'N/A'}
- Low: ${keyLevels.openingRangeLow?.toFixed(2) || 'N/A'}
- Mid: ${keyLevels.openingRangeMid?.toFixed(2) || 'N/A'}`);
  }

  // Gap Analysis Section
  if (gapAnalysis) {
    sections.push(`## Gap Analysis
- Gap Type: ${gapAnalysis.gapType?.toUpperCase() || 'N/A'}
- Gap Size: ${gapAnalysis.gapPercent?.toFixed(2) || 'N/A'}% (${gapAnalysis.gapPoints?.toFixed(2) || 'N/A'} points)
- Gap Filled: ${gapAnalysis.gapFilled ? 'YES' : 'NO'}
- Gap Fill Level: ${gapAnalysis.gapFillLevel?.toFixed(2) || 'N/A'}`);
  }

  // Candlestick Patterns Section
  if (candlestickPatterns) {
    const currentPatterns = candlestickPatterns.current || [];
    const recentPatterns = candlestickPatterns.recent || [];
    
    let patternText = `## Candlestick Patterns\n`;
    
    if (currentPatterns.length > 0) {
      patternText += `### Current Candle:\n`;
      currentPatterns.forEach(p => {
        patternText += `- ${p.name} (${p.type}, ${p.strength}): ${p.description}\n`;
      });
    } else {
      patternText += `### Current Candle: No significant patterns\n`;
    }
    
    if (recentPatterns.length > 0) {
      patternText += `### Recent Patterns:\n`;
      recentPatterns.slice(0, 5).forEach(rp => {
        patternText += `- ${rp.candlesAgo} candles ago: ${rp.pattern.name} (${rp.pattern.type})\n`;
      });
    }
    
    sections.push(patternText);
  }

  // Volume Analysis Section
  if (volumeAnalysis) {
    sections.push(`## Volume Analysis
- Current Volume: ${volumeAnalysis.currentVolume?.toLocaleString() || 'N/A'}
- Average Volume (20): ${volumeAnalysis.averageVolume?.toLocaleString() || 'N/A'}
- Volume Ratio: ${volumeAnalysis.volumeRatio?.toFixed(2) || 'N/A'}x average
- Volume Spike: ${volumeAnalysis.isVolumeSpike ? 'YES (>2x average)' : 'NO'}
- Volume Trend: ${volumeAnalysis.volumeTrend?.toUpperCase() || 'N/A'}
- Volume Percentile: ${volumeAnalysis.volumePercentile || 'N/A'}%`);
  }

  // Trend Analysis Section
  if (trendAnalysis) {
    sections.push(`## Trend Analysis
- Short-term Trend (EMA 9/20): ${trendAnalysis.shortTermTrend?.toUpperCase() || 'N/A'}
- Medium-term Trend (EMA 20/50): ${trendAnalysis.mediumTermTrend?.toUpperCase() || 'N/A'}
- Long-term Trend (SMA 200): ${trendAnalysis.longTermTrend?.toUpperCase() || 'N/A'}
- EMA Alignment: ${trendAnalysis.emaAlignment?.toUpperCase() || 'N/A'}
- Price vs VWAP: ${trendAnalysis.priceVsVwap?.toUpperCase() || 'N/A'}
- Price vs EMA 20: ${trendAnalysis.priceVsEma20?.toUpperCase() || 'N/A'}
- Higher Highs: ${trendAnalysis.higherHighs ? 'YES' : 'NO'}
- Higher Lows: ${trendAnalysis.higherLows ? 'YES' : 'NO'}
- Lower Highs: ${trendAnalysis.lowerHighs ? 'YES' : 'NO'}
- Lower Lows: ${trendAnalysis.lowerLows ? 'YES' : 'NO'}
- Trend Strength (ADX): ${trendAnalysis.trendStrength || 'N/A'}`);
  }

  // Context Section
  if (context) {
    sections.push(`## Market Context
- Market Status: ${context.marketStatus?.toUpperCase() || 'N/A'}
- Minutes Since Open: ${context.minutesSinceOpen || 'N/A'}
- First Hour: ${context.isFirstHour ? 'YES (High volatility period)' : 'NO'}
- Last Hour: ${context.isLastHour ? 'YES (Closing moves expected)' : 'NO'}
- Lunch Time: ${context.isLunchTime ? 'YES (Low volume expected)' : 'NO'}`);
  }

  // User Preferences Section
  if (preferences) {
    sections.push(`## Trading Preferences
- Risk per Trade: ${preferences.riskPercent || 'N/A'}%
- Preferred Risk:Reward: 1:${preferences.preferredRiskReward || 'N/A'}
- Trade Style: ${preferences.tradeStyle?.toUpperCase() || 'ALL'}`);
  }

  // Combine everything
  return `${basePrompt}

${sections.join('\n\n')}`;
}

// Start server
httpServer.listen(PORT, async () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Access token configured: ${ACCESS_TOKEN ? 'Yes' : 'No'}`);
  
  // Load protobuf and connect to Upstox
  await loadProtobuf();
  await connectToUpstox();
});
