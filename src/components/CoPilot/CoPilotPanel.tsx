// ==========================================
// CO-PILOT PANEL COMPONENT
// ==========================================

import React, { useState } from 'react';
import type { 
  CoPilotState, 
  CoPilotAnalysisOutput, 
  CoPilotMode,
  TradeSetup,
  CoPilotAnalysisInput,
} from '../../types/copilot';
import { TradeSetupCard } from './TradeSetupCard';
import { MarketBiasWidget } from './MarketBiasWidget';
import { KeyLevelsWidget } from './KeyLevelsWidget';

interface CoPilotPanelProps {
  state: CoPilotState;
  analysis: CoPilotAnalysisOutput | null;
  analysisInput: CoPilotAnalysisInput | null;
  onAnalyze: () => void;
  onAnalyzeDeep: () => void;
  onClose: () => void;
  onModeChange: (mode: CoPilotMode) => void;
  onApplySetupToChart?: (setup: TradeSetup) => void;
  onSettingsClick: () => void;
  isAnalyzing: boolean;
  currentPrice: number;
  bulkAnalysisSource?: 'bulk';  // Indicates if analysis came from bulk check
}

export function CoPilotPanel({
  state,
  analysis,
  analysisInput,
  onAnalyze,
  onAnalyzeDeep,
  onClose,
  onModeChange,
  onApplySetupToChart,
  onSettingsClick,
  isAnalyzing,
  currentPrice,
  bulkAnalysisSource,
}: CoPilotPanelProps) {
  const [dismissedSetups, setDismissedSetups] = useState<Set<string>>(new Set());

  // Filter out dismissed setups
  const activeSetups = analysis?.setups.filter(
    (setup) => !dismissedSetups.has(setup.setupName)
  ) || [];

  const handleDismissSetup = (setup: TradeSetup) => {
    setDismissedSetups(prev => new Set([...prev, setup.setupName]));
  };

  // Mode options
  const modes: { value: CoPilotMode; label: string }[] = [
    { value: 'intraday', label: 'Intraday' },
    { value: 'positional', label: 'Positional' },
    { value: 'swing', label: 'Swing' },
    { value: 'long_term', label: 'Long Term' },
  ];

  return (
    <div
      style={{
        width: '320px',
        height: '100%',
        backgroundColor: '#131722',
        borderLeft: '1px solid #363a45',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid #363a45',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: '#d1d4dc', fontWeight: 600, fontSize: '14px' }}>
            Co-Pilot
          </span>
          {bulkAnalysisSource === 'bulk' && (
            <span 
              style={{ 
                fontSize: '10px', 
                backgroundColor: '#26a69a', 
                color: 'white', 
                padding: '2px 6px', 
                borderRadius: '4px',
                fontWeight: 500,
              }}
              title="Result from Bulk Check"
            >
              BULK
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={onSettingsClick}
            style={{
              padding: '4px 8px',
              backgroundColor: 'transparent',
              color: '#787b86',
              border: 'none',
              cursor: 'pointer',
              fontSize: '14px',
            }}
            title="Settings"
          >
            ⚙️
          </button>
          <button
            onClick={onClose}
            style={{
              padding: '4px 8px',
              backgroundColor: 'transparent',
              color: '#787b86',
              border: 'none',
              cursor: 'pointer',
              fontSize: '16px',
            }}
          >
            ×
          </button>
        </div>
      </div>

      {/* Mode Selector */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #363a45' }}>
        <div style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}>
          {modes.map((mode) => (
            <button
              key={mode.value}
              onClick={() => onModeChange(mode.value)}
              style={{
                flex: 1,
                padding: '6px 8px',
                backgroundColor: state.mode === mode.value ? '#2962ff' : 'transparent',
                color: state.mode === mode.value ? '#fff' : '#787b86',
                border: state.mode === mode.value ? 'none' : '1px solid #363a45',
                borderRadius: '4px',
                fontSize: '10px',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={onAnalyze}
            disabled={isAnalyzing}
            style={{
              flex: 1,
              padding: '8px 12px',
              backgroundColor: isAnalyzing ? '#363a45' : '#2962ff',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: isAnalyzing ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            {isAnalyzing ? (
              <>
                <span className="spinner" style={{ width: '12px', height: '12px' }}>⏳</span>
                Analyzing...
              </>
            ) : (
              'Analyze Now'
            )}
          </button>
          <button
            onClick={onAnalyzeDeep}
            disabled={isAnalyzing}
            style={{
              padding: '8px 12px',
              backgroundColor: 'transparent',
              color: '#787b86',
              border: '1px solid #363a45',
              borderRadius: '4px',
              fontSize: '11px',
              cursor: isAnalyzing ? 'not-allowed' : 'pointer',
            }}
            title="Deep analysis with chart screenshot"
          >
            Deep
          </button>
        </div>

        {/* Auto-analysis indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px' }}>
          <div
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: state.preferences.enableAutoAnalysis ? '#26a69a' : '#787b86',
            }}
          />
          <span style={{ color: '#787b86', fontSize: '10px' }}>
            Auto-analysis: {state.preferences.enableAutoAnalysis ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {/* Content Area */}
      <div style={{ flex: 1, overflow: 'auto', padding: '12px 16px' }}>
        {/* Error State */}
        {state.error && (
          <div
            style={{
              backgroundColor: 'rgba(239, 83, 80, 0.1)',
              borderRadius: '8px',
              padding: '12px',
              marginBottom: '12px',
            }}
          >
            <div style={{ color: '#ef5350', fontSize: '12px', fontWeight: 500, marginBottom: '4px' }}>
              Analysis Error
            </div>
            <div style={{ color: '#9598a1', fontSize: '11px' }}>{state.error}</div>
          </div>
        )}

        {/* No Analysis Yet */}
        {!analysis && !isAnalyzing && !state.error && (
          <div
            style={{
              textAlign: 'center',
              padding: '40px 20px',
              color: '#787b86',
            }}
          >
            <div style={{ fontSize: '24px', marginBottom: '12px' }}>📊</div>
            <div style={{ fontSize: '13px', marginBottom: '8px' }}>No analysis yet</div>
            <div style={{ fontSize: '11px', lineHeight: '1.5' }}>
              Click "Analyze Now" to get AI-powered trade setup suggestions
            </div>
          </div>
        )}

        {/* Loading State */}
        {isAnalyzing && (
          <div
            style={{
              textAlign: 'center',
              padding: '40px 20px',
              color: '#787b86',
            }}
          >
            <div style={{ fontSize: '24px', marginBottom: '12px', animation: 'spin 1s linear infinite' }}>⏳</div>
            <div style={{ fontSize: '13px', marginBottom: '8px' }}>Analyzing market data...</div>
            <div style={{ fontSize: '11px', lineHeight: '1.5' }}>
              AI is processing indicators, patterns, and levels
            </div>
          </div>
        )}

        {/* Analysis Results */}
        {analysis && !isAnalyzing && (
          <>
            {/* Market Bias */}
            <MarketBiasWidget
              bias={analysis.marketBias}
              strength={analysis.biasStrength}
              reason={analysis.biasReason}
            />

            {/* Summary */}
            <div
              style={{
                backgroundColor: '#1e222d',
                borderRadius: '8px',
                padding: '12px',
                marginBottom: '12px',
              }}
            >
              <div style={{ color: '#787b86', fontSize: '11px', fontWeight: 500, marginBottom: '6px' }}>
                SUMMARY
              </div>
              <div style={{ color: '#d1d4dc', fontSize: '12px', lineHeight: '1.5' }}>
                {analysis.summary}
              </div>
            </div>

            {/* Active Setups */}
            <div style={{ marginBottom: '12px' }}>
              <div
                style={{
                  color: '#787b86',
                  fontSize: '11px',
                  fontWeight: 500,
                  textTransform: 'uppercase',
                  marginBottom: '8px',
                }}
              >
                Active Setups ({activeSetups.length})
              </div>
              
              {activeSetups.length === 0 ? (
                <div
                  style={{
                    backgroundColor: '#1e222d',
                    borderRadius: '8px',
                    padding: '16px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ color: '#26a69a', fontSize: '13px', marginBottom: '6px' }}>
                    ✓ No Trade Setup
                  </div>
                  <div style={{ color: '#787b86', fontSize: '11px', lineHeight: '1.4' }}>
                    No valid trade setup identified at this time. 
                    Market conditions don't meet the criteria for a high-probability trade.
                    Check the summary above for details.
                  </div>
                </div>
              ) : (
                activeSetups.map((setup, index) => (
                  <TradeSetupCard
                    key={`${setup.setupName}-${index}`}
                    setup={setup}
                    onApplyToChart={onApplySetupToChart}
                    onDismiss={handleDismissSetup}
                  />
                ))
              )}
            </div>

            {/* Key Levels */}
            {analysisInput && (
              <KeyLevelsWidget
                keyLevels={analysisInput.keyLevels}
                pivotPoints={analysisInput.pivotPoints}
                currentPrice={currentPrice}
              />
            )}

            {/* Warnings */}
            {analysis.warnings && analysis.warnings.length > 0 && (
              <div
                style={{
                  backgroundColor: 'rgba(255, 193, 7, 0.1)',
                  borderRadius: '8px',
                  padding: '12px',
                  marginBottom: '12px',
                }}
              >
                <div style={{ color: '#ffc107', fontSize: '11px', fontWeight: 500, marginBottom: '6px' }}>
                  WARNINGS
                </div>
                <ul style={{ margin: 0, paddingLeft: '16px' }}>
                  {analysis.warnings.map((warning, i) => (
                    <li key={i} style={{ color: '#9598a1', fontSize: '11px', marginBottom: '4px' }}>
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Confidence & Timestamp */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px',
                color: '#787b86',
                fontSize: '10px',
              }}
            >
              <span>Confidence: {analysis.overallConfidence}%</span>
              <span>
                Updated: {state.lastAnalysisTime?.toLocaleTimeString() || 'N/A'}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
