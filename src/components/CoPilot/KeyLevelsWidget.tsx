// ==========================================
// KEY LEVELS WIDGET COMPONENT
// ==========================================

import React from 'react';
import type { KeyLevels, AllPivotPoints } from '../../types/copilot';

interface KeyLevelsWidgetProps {
  keyLevels: KeyLevels;
  pivotPoints?: AllPivotPoints;
  currentPrice: number;
  onLevelClick?: (price: number, label: string) => void;
}

export function KeyLevelsWidget({ keyLevels, pivotPoints, currentPrice, onLevelClick }: KeyLevelsWidgetProps) {
  // Format price with distance from current
  const formatLevel = (price: number, label: string) => {
    const distance = ((price - currentPrice) / currentPrice) * 100;
    const distanceColor = distance > 0 ? '#26a69a' : distance < 0 ? '#ef5350' : '#787b86';
    
    return (
      <div
        key={label}
        onClick={() => onLevelClick?.(price, label)}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '4px 8px',
          borderRadius: '4px',
          cursor: onLevelClick ? 'pointer' : 'default',
          transition: 'background-color 0.2s',
        }}
        onMouseOver={(e) => onLevelClick && (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)')}
        onMouseOut={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <span style={{ color: '#787b86', fontSize: '11px' }}>{label}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: '#d1d4dc', fontSize: '11px', fontFamily: 'monospace' }}>
            {price.toFixed(2)}
          </span>
          <span style={{ color: distanceColor, fontSize: '10px', minWidth: '45px', textAlign: 'right' }}>
            {distance > 0 ? '+' : ''}{distance.toFixed(2)}%
          </span>
        </div>
      </div>
    );
  };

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
      <div style={{ color: '#787b86', fontSize: '11px', fontWeight: 500, textTransform: 'uppercase', marginBottom: '10px' }}>
        Key Levels
      </div>

      {/* Previous Day Levels */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{ color: '#9598a1', fontSize: '10px', marginBottom: '4px', paddingLeft: '8px' }}>
          Previous Day
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {formatLevel(keyLevels.previousDayHigh, 'PDH')}
          {formatLevel(keyLevels.previousDayClose, 'PDC')}
          {formatLevel(keyLevels.previousDayLow, 'PDL')}
        </div>
      </div>

      {/* Today's Levels */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{ color: '#9598a1', fontSize: '10px', marginBottom: '4px', paddingLeft: '8px' }}>
          Today
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {formatLevel(keyLevels.dayHigh, 'Day High')}
          {formatLevel(keyLevels.dayOpen, 'Day Open')}
          {formatLevel(keyLevels.dayLow, 'Day Low')}
        </div>
      </div>

      {/* Opening Range */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{ color: '#9598a1', fontSize: '10px', marginBottom: '4px', paddingLeft: '8px' }}>
          Opening Range (15 min)
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {formatLevel(keyLevels.openingRangeHigh, 'OR High')}
          {formatLevel(keyLevels.openingRangeMid, 'OR Mid')}
          {formatLevel(keyLevels.openingRangeLow, 'OR Low')}
        </div>
      </div>

      {/* Pivot Points */}
      {pivotPoints && (
        <div>
          <div style={{ color: '#9598a1', fontSize: '10px', marginBottom: '4px', paddingLeft: '8px' }}>
            Classic Pivots
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {formatLevel(pivotPoints.classic.r2, 'R2')}
            {formatLevel(pivotPoints.classic.r1, 'R1')}
            {formatLevel(pivotPoints.classic.pp, 'PP')}
            {formatLevel(pivotPoints.classic.s1, 'S1')}
            {formatLevel(pivotPoints.classic.s2, 'S2')}
          </div>
        </div>
      )}
    </div>
  );
}
