// ==========================================
// SIMULATION DATE/TIME PICKER MODAL
// ==========================================

import React, { useState, useEffect, useMemo } from 'react';

// Define locally to avoid import issues
interface SimulationConfig {
  date: string;  // YYYY-MM-DD format
  time: string;  // HH:mm format (24-hour)
}

interface SimulationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (config: SimulationConfig) => void;
  validateDate: (date: string, time: string) => { valid: boolean; error?: string };
  dateRange: { minDate: Date | null; maxDate: Date | null };
  currentSimulationDateTime?: Date | null;  // Pre-populate when editing existing simulation
}

// Days of week headers
const DAYS_OF_WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// Helper to get days in a month
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

// Helper to get the day of week for the first day of month (0 = Monday, 6 = Sunday)
function getFirstDayOfMonth(year: number, month: number): number {
  const day = new Date(year, month, 1).getDay();
  // Convert from Sunday=0 to Monday=0
  return day === 0 ? 6 : day - 1;
}

// Helper to format date as YYYY-MM-DD
function formatDateString(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Helper to parse date string
function parseDateString(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month: month - 1, day };
}

export function SimulationModal({
  isOpen,
  onClose,
  onSubmit,
  validateDate,
  dateRange,
  currentSimulationDateTime,
}: SimulationModalProps) {
  // Default to 21/01/2026 at 9:31 AM
  const DEFAULT_DATE = '2026-01-21';
  const DEFAULT_TIME = '09:31';
  
  const [date, setDate] = useState(DEFAULT_DATE);
  const [time, setTime] = useState(DEFAULT_TIME);
  const [error, setError] = useState<string | null>(null);
  
  // Calendar state
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(0); // January

  // Reset form when modal opens - use current simulation date/time if available
  useEffect(() => {
    if (isOpen) {
      let initialDate = DEFAULT_DATE;
      let initialTime = DEFAULT_TIME;
      
      // If editing existing simulation, use current date/time
      if (currentSimulationDateTime) {
        const year = currentSimulationDateTime.getFullYear();
        const month = currentSimulationDateTime.getMonth();
        const day = currentSimulationDateTime.getDate();
        const hours = currentSimulationDateTime.getHours();
        const minutes = currentSimulationDateTime.getMinutes();
        
        initialDate = formatDateString(year, month, day);
        initialTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      }
      
      setDate(initialDate);
      setTime(initialTime);
      setError(null);
      // Set calendar view to the selected date
      const { year, month } = parseDateString(initialDate);
      setViewYear(year);
      setViewMonth(month);
    }
  }, [isOpen, currentSimulationDateTime]);

  // Generate calendar days for current view
  const calendarDays = useMemo(() => {
    const daysInMonth = getDaysInMonth(viewYear, viewMonth);
    const firstDay = getFirstDayOfMonth(viewYear, viewMonth);
    const days: (number | null)[] = [];
    
    // Add empty cells for days before the first day of month
    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }
    
    // Add days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(day);
    }
    
    return days;
  }, [viewYear, viewMonth]);

  // Check if a date is selectable (within range and not in future)
  const isDateSelectable = (day: number): boolean => {
    const dateStr = formatDateString(viewYear, viewMonth, day);
    const dateObj = new Date(viewYear, viewMonth, day);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    
    if (dateObj > today) return false;
    if (dateRange.minDate && dateObj < dateRange.minDate) return false;
    
    return true;
  };

  // Check if a date is the selected date
  const isDateSelected = (day: number): boolean => {
    const dateStr = formatDateString(viewYear, viewMonth, day);
    return dateStr === date;
  };

  // Handle date selection
  const handleDateSelect = (day: number) => {
    if (!isDateSelectable(day)) return;
    const dateStr = formatDateString(viewYear, viewMonth, day);
    setDate(dateStr);
  };

  // Navigate months
  const goToPreviousMonth = () => {
    if (viewMonth === 0) {
      setViewYear(viewYear - 1);
      setViewMonth(11);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear(viewYear + 1);
      setViewMonth(0);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const validation = validateDate(date, time);
    if (!validation.valid) {
      setError(validation.error || 'Invalid date or time');
      return;
    }
    
    setError(null);
    onSubmit({ date, time });
    onClose();
  };

  if (!isOpen) return null;

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  // Parse selected date for display
  const { year: selYear, month: selMonth, day: selDay } = parseDateString(date);
  const selectedDateDisplay = `${selDay}/${selMonth + 1}/${selYear}`;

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
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#1e222d',
          borderRadius: '12px',
          padding: '24px',
          width: '420px',
          maxWidth: '90%',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.5)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ color: '#d1d4dc', fontSize: '18px', marginBottom: '16px', fontWeight: 500 }}>
          📅 Simulation Mode
        </h2>
        
        <p style={{ color: '#787b86', fontSize: '13px', marginBottom: '20px', lineHeight: '1.5' }}>
          Select a date and time to simulate. The chart will show only completed candles up to this point.
        </p>

        <form onSubmit={handleSubmit}>
          {/* Calendar */}
          <div style={{ marginBottom: '16px' }}>
            <label
              style={{
                display: 'block',
                color: '#9598a1',
                fontSize: '12px',
                marginBottom: '8px',
                fontWeight: 500,
              }}
            >
              Date: {selectedDateDisplay}
            </label>
            
            {/* Calendar Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
              }}
            >
              <button
                type="button"
                onClick={goToPreviousMonth}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#787b86',
                  fontSize: '18px',
                  cursor: 'pointer',
                  padding: '4px 8px',
                }}
              >
                ◀
              </button>
              <span style={{ color: '#d1d4dc', fontSize: '14px', fontWeight: 500 }}>
                {monthNames[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={goToNextMonth}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#787b86',
                  fontSize: '18px',
                  cursor: 'pointer',
                  padding: '4px 8px',
                }}
              >
                ▶
              </button>
            </div>

            {/* Days of Week Header */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                gap: '2px',
                marginBottom: '4px',
              }}
            >
              {DAYS_OF_WEEK.map((day, i) => (
                <div
                  key={i}
                  style={{
                    textAlign: 'center',
                    color: i >= 5 ? '#ef5350' : '#787b86', // Weekend in red
                    fontSize: '11px',
                    fontWeight: 600,
                    padding: '4px',
                  }}
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                gap: '2px',
                backgroundColor: '#131722',
                borderRadius: '8px',
                padding: '4px',
              }}
            >
              {calendarDays.map((day, i) => (
                <div
                  key={i}
                  onClick={() => day && handleDateSelect(day)}
                  style={{
                    textAlign: 'center',
                    padding: '8px 4px',
                    fontSize: '13px',
                    borderRadius: '4px',
                    cursor: day && isDateSelectable(day) ? 'pointer' : 'default',
                    backgroundColor: day && isDateSelected(day) ? '#2962ff' : 'transparent',
                    color: day
                      ? isDateSelected(day)
                        ? '#fff'
                        : isDateSelectable(day)
                          ? '#d1d4dc'
                          : '#363a45'
                      : 'transparent',
                    fontWeight: day && isDateSelected(day) ? 600 : 400,
                    transition: 'background-color 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    if (day && isDateSelectable(day) && !isDateSelected(day)) {
                      e.currentTarget.style.backgroundColor = '#363a45';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (day && !isDateSelected(day)) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  {day || ''}
                </div>
              ))}
            </div>
          </div>

          {/* Time Input */}
          <div style={{ marginBottom: '20px' }}>
            <label
              style={{
                display: 'block',
                color: '#9598a1',
                fontSize: '12px',
                marginBottom: '6px',
                fontWeight: 500,
              }}
            >
              Time (24-hour format)
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                backgroundColor: '#131722',
                border: '1px solid #363a45',
                borderRadius: '6px',
                color: '#d1d4dc',
                fontSize: '14px',
                outline: 'none',
              }}
            />
            <p style={{ color: '#787b86', fontSize: '11px', marginTop: '4px' }}>
              Market hours: 09:15 - 15:30 IST
            </p>
          </div>

          {error && (
            <div
              style={{
                backgroundColor: 'rgba(239, 83, 80, 0.1)',
                border: '1px solid #ef5350',
                borderRadius: '6px',
                padding: '10px 12px',
                marginBottom: '16px',
              }}
            >
              <p style={{ color: '#ef5350', fontSize: '12px', margin: 0 }}>
                {error}
              </p>
            </div>
          )}

          {dateRange.minDate && (
            <p style={{ color: '#787b86', fontSize: '11px', marginBottom: '16px' }}>
              Available data: {dateRange.minDate.toLocaleDateString('en-IN')} to Today
            </p>
          )}

          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: '10px 16px',
                backgroundColor: 'transparent',
                border: '1px solid #363a45',
                borderRadius: '6px',
                color: '#9598a1',
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                flex: 1,
                padding: '10px 16px',
                backgroundColor: '#2962ff',
                border: 'none',
                borderRadius: '6px',
                color: '#fff',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Start Simulation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
