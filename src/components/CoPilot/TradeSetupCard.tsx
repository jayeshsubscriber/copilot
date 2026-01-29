// ==========================================
// TRADE SETUP CARD COMPONENT
// ==========================================

import React from 'react';
import type { TradeSetup } from '../../types/copilot';

interface TradeSetupCardProps {
  setup: TradeSetup;
  onApplyToChart?: (setup: TradeSetup) => void;
  onDismiss?: (setup: TradeSetup) => void;
}

export function TradeSetupCard({ setup, onApplyToChart, onDismiss }: TradeSetupCardProps) {
  const isLong = setup.type === 'long';
  const typeColor = isLong ? '#26a69a' : '#ef5350';
  const typeBgColor = isLong ? 'rgba(38, 166, 154, 0.1)' : 'rgba(239, 83, 80, 0.1)';
  
  // Urgency colors
  const urgencyColors: Record<string, { bg: string; text: string }> = {
    immediate: { bg: 'rgba(239, 83, 80, 0.2)', text: '#ef5350' },
    wait_for_confirmation: { bg: 'rgba(255, 193, 7, 0.2)', text: '#ffc107' },
    developing: { bg: 'rgba(33, 150, 243, 0.2)', text: '#2196f3' },
  };

  const urgencyStyle = urgencyColors[setup.urgency] || urgencyColors.developing;

  // Confidence color
  const getConfidenceColor = (conf: number) => {
    if (conf >= 75) return '#26a69a';
    if (conf >= 60) return '#ffc107';
    return '#ef5350';
  };

  return (
    <div
      style={{
        backgroundColor: '#1e222d',
        borderRadius: '8px',
        padding: '12px',
        marginBottom: '8px',
        borderLeft: `3px solid ${typeColor}`,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              backgroundColor: typeBgColor,
              color: typeColor,
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              textTransform: 'uppercase',
            }}
          >
            {setup.type}
          </span>
          <span style={{ color: '#d1d4dc', fontWeight: 500, fontSize: '13px' }}>
            {setup.setupName}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ color: '#787b86', fontSize: '11px' }}>Confidence:</span>
          <span style={{ color: getConfidenceColor(setup.confidence), fontWeight: 600, fontSize: '13px' }}>
            {setup.confidence}%
          </span>
        </div>
      </div>

      {/* Levels Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '8px',
          marginBottom: '10px',
          padding: '8px',
          backgroundColor: 'rgba(0, 0, 0, 0.2)',
          borderRadius: '6px',
        }}
      >
        <div>
          <div style={{ color: '#787b86', fontSize: '10px', marginBottom: '2px' }}>Entry Zone</div>
          <div style={{ color: '#d1d4dc', fontSize: '12px', fontWeight: 500 }}>
            {setup.entryZone.min.toFixed(2)} - {setup.entryZone.max.toFixed(2)}
          </div>
        </div>
        <div>
          <div style={{ color: '#787b86', fontSize: '10px', marginBottom: '2px' }}>Stop Loss</div>
          <div style={{ color: '#ef5350', fontSize: '12px', fontWeight: 500 }}>
            {setup.stopLoss.toFixed(2)}
          </div>
        </div>
        <div>
          <div style={{ color: '#787b86', fontSize: '10px', marginBottom: '2px' }}>Target 1</div>
          <div style={{ color: '#26a69a', fontSize: '12px', fontWeight: 500 }}>
            {setup.target1.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Additional Targets */}
      {(setup.target2 || setup.target3) && (
        <div style={{ display: 'flex', gap: '16px', marginBottom: '10px', paddingLeft: '8px' }}>
          {setup.target2 && (
            <div>
              <span style={{ color: '#787b86', fontSize: '10px' }}>T2: </span>
              <span style={{ color: '#26a69a', fontSize: '11px' }}>{setup.target2.toFixed(2)}</span>
            </div>
          )}
          {setup.target3 && (
            <div>
              <span style={{ color: '#787b86', fontSize: '10px' }}>T3: </span>
              <span style={{ color: '#26a69a', fontSize: '11px' }}>{setup.target3.toFixed(2)}</span>
            </div>
          )}
        </div>
      )}

      {/* Metrics Row */}
      <div style={{ display: 'flex', gap: '16px', marginBottom: '10px', paddingLeft: '8px' }}>
        <div>
          <span style={{ color: '#787b86', fontSize: '10px' }}>R:R </span>
          <span style={{ color: '#d1d4dc', fontSize: '11px', fontWeight: 500 }}>
            1:{setup.riskReward.toFixed(1)}
          </span>
        </div>
        <div>
          <span style={{ color: '#787b86', fontSize: '10px' }}>Risk </span>
          <span style={{ color: '#ef5350', fontSize: '11px', fontWeight: 500 }}>
            {setup.riskPercent.toFixed(1)}%
          </span>
        </div>
        <div
          style={{
            backgroundColor: urgencyStyle.bg,
            color: urgencyStyle.text,
            padding: '1px 6px',
            borderRadius: '3px',
            fontSize: '10px',
            textTransform: 'capitalize',
          }}
        >
          {setup.urgency.replace(/_/g, ' ')}
        </div>
      </div>

      {/* Rationale */}
      <div style={{ marginBottom: '10px' }}>
        <div style={{ color: '#787b86', fontSize: '10px', marginBottom: '4px' }}>Rationale:</div>
        <ul style={{ margin: 0, paddingLeft: '16px' }}>
          {setup.rationale.slice(0, 3).map((reason, i) => (
            <li key={i} style={{ color: '#9598a1', fontSize: '11px', marginBottom: '2px' }}>
              {reason}
            </li>
          ))}
        </ul>
      </div>

      {/* Invalidation */}
      <div style={{ marginBottom: '10px' }}>
        <div style={{ color: '#ef5350', fontSize: '10px', marginBottom: '2px' }}>Invalidation:</div>
        <div style={{ color: '#9598a1', fontSize: '11px' }}>{setup.invalidation}</div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={() => onApplyToChart?.(setup)}
          style={{
            flex: 1,
            padding: '6px 12px',
            backgroundColor: 'rgba(38, 166, 154, 0.2)',
            color: '#26a69a',
            border: 'none',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'background-color 0.2s',
          }}
          onMouseOver={(e) => (e.currentTarget.style.backgroundColor = 'rgba(38, 166, 154, 0.3)')}
          onMouseOut={(e) => (e.currentTarget.style.backgroundColor = 'rgba(38, 166, 154, 0.2)')}
        >
          Apply to Chart
        </button>
        <button
          onClick={() => onDismiss?.(setup)}
          style={{
            padding: '6px 12px',
            backgroundColor: 'transparent',
            color: '#787b86',
            border: '1px solid #363a45',
            borderRadius: '4px',
            fontSize: '11px',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.borderColor = '#787b86';
            e.currentTarget.style.color = '#d1d4dc';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.borderColor = '#363a45';
            e.currentTarget.style.color = '#787b86';
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
