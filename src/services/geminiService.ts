// ==========================================
// GEMINI API SERVICE (FRONTEND)
// ==========================================

import type { CoPilotAnalysisInput, CoPilotAnalysisOutput } from '../types/copilot';
import { buildAnalysisPrompt } from '../utils/analysisPrompt';

const API_BASE_URL = 'http://localhost:3001/api';

/**
 * Response type from the Co-Pilot API
 */
interface CoPilotResponse {
  success: boolean;
  analysis?: CoPilotAnalysisOutput;
  error?: string;
  message?: string;
  rawResponse?: string;
}

/**
 * Call the Co-Pilot analysis API
 * 
 * @param analysisInput - Pre-computed analysis data
 * @param mode - Analysis mode (intraday, positional, swing, long_term)
 * @param simulatedDateTime - Optional simulated date/time for backtesting
 */
export async function analyzeMarket(
  analysisInput: CoPilotAnalysisInput,
  mode: 'intraday' | 'positional' | 'swing' | 'long_term' = 'intraday',
  simulatedDateTime?: Date | null
): Promise<CoPilotAnalysisOutput> {
  const prompt = buildAnalysisPrompt(mode, false, simulatedDateTime);

  // Log full prompt being sent to AI
  console.log('='.repeat(80));
  console.log('[AI REQUEST] FULL SYSTEM PROMPT:');
  console.log('='.repeat(80));
  console.log(prompt);
  console.log('='.repeat(80));
  console.log('[AI REQUEST] ANALYSIS INPUT DATA:');
  console.log('='.repeat(80));
  console.log(JSON.stringify(analysisInput, null, 2));
  console.log('='.repeat(80));

  const response = await fetch(`${API_BASE_URL}/copilot/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      analysisInput,
      prompt,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(errorData.message || errorData.error || 'Analysis failed');
  }

  const data: CoPilotResponse = await response.json();

  // Log full AI response
  console.log('='.repeat(80));
  console.log('[AI RESPONSE] FULL OUTPUT:');
  console.log('='.repeat(80));
  console.log(JSON.stringify(data.analysis, null, 2));
  console.log('='.repeat(80));

  if (!data.success || !data.analysis) {
    throw new Error(data.message || data.error || 'Invalid response from server');
  }

  return data.analysis;
}

/**
 * Call the Co-Pilot deep analysis API (with chart screenshot)
 * 
 * @param analysisInput - Pre-computed analysis data
 * @param chartImage - Base64 encoded chart screenshot
 * @param mode - Analysis mode
 * @param simulatedDateTime - Optional simulated date/time for backtesting
 */
export async function analyzeMarketDeep(
  analysisInput: CoPilotAnalysisInput,
  chartImage: string,
  mode: 'intraday' | 'positional' | 'swing' | 'long_term' = 'intraday',
  simulatedDateTime?: Date | null
): Promise<CoPilotAnalysisOutput> {
  const prompt = buildAnalysisPrompt(mode, true, simulatedDateTime); // true = include visual analysis instructions

  const response = await fetch(`${API_BASE_URL}/copilot/analyze-with-image`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      analysisInput,
      prompt,
      chartImage,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(errorData.message || errorData.error || 'Deep analysis failed');
  }

  const data: CoPilotResponse = await response.json();

  if (!data.success || !data.analysis) {
    throw new Error(data.message || data.error || 'Invalid response from server');
  }

  return data.analysis;
}

/**
 * Check if the Co-Pilot API is available
 */
export async function checkApiHealth(): Promise<{
  available: boolean;
  geminiConfigured: boolean;
}> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    
    if (!response.ok) {
      return { available: false, geminiConfigured: false };
    }

    const data = await response.json();
    
    return {
      available: true,
      geminiConfigured: true, // If the endpoint exists, it's configured
    };
  } catch {
    return { available: false, geminiConfigured: false };
  }
}
