import { STOCKS } from '../constants/stocks';
import type { Stock } from '../constants/stocks';

interface StockSelectorProps {
  selectedStock: Stock;
  onSelectStock: (stock: Stock) => void;
  stocksWithResults?: Set<string>;  // Symbols that have bulk analysis results
}

export function StockSelector({ selectedStock, onSelectStock, stocksWithResults }: StockSelectorProps) {
  return (
    <div className="relative">
      <select
        value={selectedStock.symbol}
        onChange={(e) => {
          const stock = STOCKS.find((s) => s.symbol === e.target.value);
          if (stock) {
            onSelectStock(stock);
          }
        }}
        className="appearance-none bg-[#2a2e39] text-white px-4 py-2 pr-8 rounded border border-[#363c4e] focus:outline-none focus:border-[#2962ff] cursor-pointer hover:bg-[#363c4e] transition-colors"
      >
        {STOCKS.map((stock) => {
          const hasResult = stocksWithResults?.has(stock.symbol);
          return (
            <option key={stock.symbol} value={stock.symbol}>
              {hasResult ? '✓ ' : ''}{stock.symbol} - {stock.name}
            </option>
          );
        })}
      </select>
      {/* Indicator dot for current stock if it has bulk results */}
      {stocksWithResults?.has(selectedStock.symbol) && (
        <div 
          className="absolute top-1 right-8 w-2 h-2 bg-green-500 rounded-full"
          title="Has bulk analysis result"
        />
      )}
      <div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
        <svg
          className="w-4 h-4 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </div>
    </div>
  );
}
