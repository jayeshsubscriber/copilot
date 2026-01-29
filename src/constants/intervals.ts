export interface Interval {
  id: string;
  label: string;
  upstoxInterval: string;
  maxDaysBack: number; // Maximum days of data available
  aggregateMinutes?: number; // If set, aggregate 1-minute data into this many minutes
}

export const INTERVALS: Interval[] = [
  {
    id: '1m',
    label: '1m',
    upstoxInterval: '1minute',
    maxDaysBack: 30, // Last month only
  },
  {
    id: '5m',
    label: '5m',
    upstoxInterval: '1minute', // Fetch 1-minute data and aggregate
    maxDaysBack: 30, // Last month only (limited by 1-minute data)
    aggregateMinutes: 5,
  },
  {
    id: '15m',
    label: '15m',
    upstoxInterval: '1minute', // Fetch 1-minute data and aggregate
    maxDaysBack: 30, // Last month only (limited by 1-minute data)
    aggregateMinutes: 15,
  },
  {
    id: '30m',
    label: '30m',
    upstoxInterval: '30minute',
    maxDaysBack: 90, // Last 3 months (API limit)
  },
  {
    id: '1D',
    label: '1D',
    upstoxInterval: 'day',
    maxDaysBack: 365, // Past year
  },
  {
    id: '1W',
    label: '1W',
    upstoxInterval: 'week',
    maxDaysBack: 3650, // Past 10 years
  },
  {
    id: '1M',
    label: '1M',
    upstoxInterval: 'month',
    maxDaysBack: 3650, // Past 10 years
  },
];

export const DEFAULT_INTERVAL = INTERVALS[4]; // 1D as default
