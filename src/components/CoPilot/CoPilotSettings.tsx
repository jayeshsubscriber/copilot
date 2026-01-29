// ==========================================
// CO-PILOT SETTINGS MODAL
// ==========================================

import React from 'react';
import type { CoPilotPreferences, TradeStyle, AnalysisInterval } from '../../types/copilot';

interface CoPilotSettingsProps {
  preferences: CoPilotPreferences;
  onUpdate: (prefs: Partial<CoPilotPreferences>) => void;
  onClose: () => void;
}

export function CoPilotSettings({ preferences, onUpdate, onClose }: CoPilotSettingsProps) {
  // Available indicators
  const indicators = [
    { id: 'vwap', label: 'VWAP' },
    { id: 'ema', label: 'EMA (9/20/50)' },
    { id: 'rsi', label: 'RSI' },
    { id: 'macd', label: 'MACD' },
    { id: 'supertrend', label: 'Supertrend' },
    { id: 'pivots', label: 'Pivot Points' },
    { id: 'bollinger', label: 'Bollinger Bands' },
    { id: 'stochastic', label: 'Stochastic' },
  ];

  // Trade styles
  const tradeStyles: { value: TradeStyle; label: string }[] = [
    { value: 'all', label: 'All Styles' },
    { value: 'scalping', label: 'Scalping' },
    { value: 'momentum', label: 'Momentum' },
    { value: 'breakout', label: 'Breakout' },
  ];

  // Risk percentages
  const riskOptions = [0.5, 1, 1.5, 2, 3];

  // Risk-reward options
  const rrOptions = [1.5, 2, 2.5, 3, 4];

  // Confidence thresholds
  const confidenceOptions = [50, 60, 70, 80];

  // Analysis interval options for intraday
  const analysisIntervals: { value: AnalysisInterval; label: string }[] = [
    { value: '5m', label: '5 minutes' },
    { value: '15m', label: '15 minutes' },
  ];

  const handleIndicatorToggle = (indicatorId: string) => {
    const current = preferences.selectedIndicators;
    const updated = current.includes(indicatorId)
      ? current.filter(id => id !== indicatorId)
      : [...current, indicatorId];
    onUpdate({ selectedIndicators: updated });
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          backgroundColor: '#1e222d',
          borderRadius: '12px',
          width: '400px',
          maxHeight: '80vh',
          overflow: 'auto',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.4)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #363a45',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ color: '#d1d4dc', fontWeight: 600, fontSize: '16px' }}>
            Co-Pilot Settings
          </span>
          <button
            onClick={onClose}
            style={{
              backgroundColor: 'transparent',
              border: 'none',
              color: '#787b86',
              fontSize: '20px',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            ×
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px' }}>
          {/* Auto Analysis Toggle */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500 }}>
                  Auto Analysis
                </div>
                <div style={{ color: '#787b86', fontSize: '11px', marginTop: '2px' }}>
                  Automatically analyze on new candle close
                </div>
              </div>
              <button
                onClick={() => onUpdate({ enableAutoAnalysis: !preferences.enableAutoAnalysis })}
                style={{
                  width: '44px',
                  height: '24px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: preferences.enableAutoAnalysis ? '#2962ff' : '#363a45',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'background-color 0.2s',
                }}
              >
                <div
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    backgroundColor: '#fff',
                    position: 'absolute',
                    top: '3px',
                    left: preferences.enableAutoAnalysis ? '23px' : '3px',
                    transition: 'left 0.2s',
                  }}
                />
              </button>
            </div>
          </div>

          {/* Sound Alerts Toggle */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500 }}>
                  Sound Alerts
                </div>
                <div style={{ color: '#787b86', fontSize: '11px', marginTop: '2px' }}>
                  Play sound when new setup is found
                </div>
              </div>
              <button
                onClick={() => onUpdate({ enableSoundAlerts: !preferences.enableSoundAlerts })}
                style={{
                  width: '44px',
                  height: '24px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: preferences.enableSoundAlerts ? '#2962ff' : '#363a45',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'background-color 0.2s',
                }}
              >
                <div
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    backgroundColor: '#fff',
                    position: 'absolute',
                    top: '3px',
                    left: preferences.enableSoundAlerts ? '23px' : '3px',
                    transition: 'left 0.2s',
                  }}
                />
              </button>
            </div>
          </div>

          {/* Analysis Interval (for intraday mode) */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500, marginBottom: '8px' }}>
              Intraday Analysis Interval
            </div>
            <div style={{ color: '#787b86', fontSize: '11px', marginBottom: '8px' }}>
              Data interval for AI analysis (independent of chart view)
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {analysisIntervals.map((interval) => (
                <button
                  key={interval.value}
                  onClick={() => onUpdate({ analysisInterval: interval.value })}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: preferences.analysisInterval === interval.value ? '#2962ff' : 'transparent',
                    color: preferences.analysisInterval === interval.value ? '#fff' : '#787b86',
                    border: preferences.analysisInterval === interval.value ? 'none' : '1px solid #363a45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    fontWeight: preferences.analysisInterval === interval.value ? 600 : 400,
                  }}
                >
                  {interval.label}
                </button>
              ))}
            </div>
          </div>

          {/* Risk Per Trade */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500, marginBottom: '8px' }}>
              Risk Per Trade
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {riskOptions.map((risk) => (
                <button
                  key={risk}
                  onClick={() => onUpdate({ riskPercent: risk })}
                  style={{
                    flex: 1,
                    padding: '8px',
                    backgroundColor: preferences.riskPercent === risk ? '#2962ff' : 'transparent',
                    color: preferences.riskPercent === risk ? '#fff' : '#787b86',
                    border: preferences.riskPercent === risk ? 'none' : '1px solid #363a45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {risk}%
                </button>
              ))}
            </div>
          </div>

          {/* Preferred Risk:Reward */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500, marginBottom: '8px' }}>
              Minimum Risk:Reward
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {rrOptions.map((rr) => (
                <button
                  key={rr}
                  onClick={() => onUpdate({ preferredRiskReward: rr })}
                  style={{
                    flex: 1,
                    padding: '8px',
                    backgroundColor: preferences.preferredRiskReward === rr ? '#2962ff' : 'transparent',
                    color: preferences.preferredRiskReward === rr ? '#fff' : '#787b86',
                    border: preferences.preferredRiskReward === rr ? 'none' : '1px solid #363a45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  1:{rr}
                </button>
              ))}
            </div>
          </div>

          {/* Trade Style */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500, marginBottom: '8px' }}>
              Trade Style Preference
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {tradeStyles.map((style) => (
                <button
                  key={style.value}
                  onClick={() => onUpdate({ tradeStyle: style.value })}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: preferences.tradeStyle === style.value ? '#2962ff' : 'transparent',
                    color: preferences.tradeStyle === style.value ? '#fff' : '#787b86',
                    border: preferences.tradeStyle === style.value ? 'none' : '1px solid #363a45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {style.label}
                </button>
              ))}
            </div>
          </div>

          {/* Minimum Confidence */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500, marginBottom: '8px' }}>
              Minimum Confidence Threshold
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {confidenceOptions.map((conf) => (
                <button
                  key={conf}
                  onClick={() => onUpdate({ minConfidenceThreshold: conf })}
                  style={{
                    flex: 1,
                    padding: '8px',
                    backgroundColor: preferences.minConfidenceThreshold === conf ? '#2962ff' : 'transparent',
                    color: preferences.minConfidenceThreshold === conf ? '#fff' : '#787b86',
                    border: preferences.minConfidenceThreshold === conf ? 'none' : '1px solid #363a45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {conf}%+
                </button>
              ))}
            </div>
          </div>

          {/* Indicators to Focus On */}
          <div style={{ marginBottom: '16px' }}>
            <div style={{ color: '#d1d4dc', fontSize: '13px', fontWeight: 500, marginBottom: '8px' }}>
              Indicators to Analyze
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {indicators.map((indicator) => {
                const isSelected = preferences.selectedIndicators.includes(indicator.id);
                return (
                  <button
                    key={indicator.id}
                    onClick={() => handleIndicatorToggle(indicator.id)}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: isSelected ? 'rgba(41, 98, 255, 0.2)' : 'transparent',
                      color: isSelected ? '#2962ff' : '#787b86',
                      border: `1px solid ${isSelected ? '#2962ff' : '#363a45'}`,
                      borderRadius: '16px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {isSelected && '✓ '}{indicator.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 20px',
            borderTop: '1px solid #363a45',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '10px 24px',
              backgroundColor: '#2962ff',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
