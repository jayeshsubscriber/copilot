// ==========================================
// MARKET BIAS WIDGET COMPONENT
// ==========================================

import React from 'react';
import type { MarketBias } from '../../types/copilot';

interface MarketBiasWidgetProps {
  bias: MarketBias;
  strength: number;
  reason: string;
}

export function MarketBiasWidget({ bias, strength, reason }: MarketBiasWidgetProps) {
  // Bias colors
  const biasConfig: Record<MarketBias, { color: string; bgColor: string; icon: string }> = {
    bullish: { color: '#26a69a', bgColor: 'rgba(38, 166, 154, 0.15)', icon: '↑' },
    bearish: { color: '#ef5350', bgColor: 'rgba(239, 83, 80, 0.15)', icon: '↓' },
    neutral: { color: '#787b86', bgColor: 'rgba(120, 123, 134, 0.15)', icon: '→' },
    choppy: { color: '#ffc107', bgColor: 'rgba(255, 193, 7, 0.15)', icon: '↔' },
  };

  const config = biasConfig[bias];

  // Strength bar segments
  const segments = 10;
  const filledSegments = Math.round((strength / 100) * segments);

  return (
    <div
      style={{
        backgroundColor: '#1e222d',
        borderRadius: '8px',
        padding: '12px',
        marginBottom: '12px',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <span style={{ color: '#787b86', fontSize: '11px', fontWeight: 500, textTransform: 'uppercase' }}>
          Market Bias
        </span>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: config.bgColor,
            padding: '4px 10px',
            borderRadius: '4px',
          }}
        >
          <span style={{ color: config.color, fontSize: '14px' }}>{config.icon}</span>
          <span style={{ color: config.color, fontSize: '13px', fontWeight: 600, textTransform: 'capitalize' }}>
            {bias}
          </span>
        </div>
      </div>

      {/* Strength Bar */}
      <div style={{ marginBottom: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span style={{ color: '#787b86', fontSize: '10px' }}>Strength</span>
          <span style={{ color: config.color, fontSize: '11px', fontWeight: 500 }}>{strength}%</span>
        </div>
        <div style={{ display: 'flex', gap: '2px' }}>
          {Array.from({ length: segments }).map((_, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                height: '4px',
                borderRadius: '2px',
                backgroundColor: i < filledSegments ? config.color : 'rgba(120, 123, 134, 0.2)',
                transition: 'background-color 0.3s',
              }}
            />
          ))}
        </div>
      </div>

      {/* Reason */}
      <div style={{ color: '#9598a1', fontSize: '11px', lineHeight: '1.4' }}>
        {reason}
      </div>
    </div>
  );
}
