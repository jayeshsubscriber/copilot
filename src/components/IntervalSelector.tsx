import { INTERVALS } from '../constants/intervals';
import type { Interval } from '../constants/intervals';

interface IntervalSelectorProps {
  selectedInterval: Interval;
  onSelectInterval: (interval: Interval) => void;
}

export function IntervalSelector({ selectedInterval, onSelectInterval }: IntervalSelectorProps) {
  return (
    <div className="flex items-center gap-1">
      {INTERVALS.map((interval) => (
        <button
          key={interval.id}
          onClick={() => onSelectInterval(interval)}
          className={`px-3 py-1 text-sm rounded transition-colors ${
            selectedInterval.id === interval.id
              ? 'bg-[#2962ff] text-white'
              : 'bg-[#2a2e39] text-gray-300 hover:bg-[#363c4e] hover:text-white'
          }`}
        >
          {interval.label}
        </button>
      ))}
    </div>
  );
}
