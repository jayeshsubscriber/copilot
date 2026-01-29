import type { ConnectionStatus as ConnectionStatusType, MarketStatus } from '../hooks/useWebSocket';

interface ConnectionStatusProps {
  connectionStatus: ConnectionStatusType;
  marketStatus: MarketStatus;
  latestPrice: { ltp: number; ltt: number } | null;
}

export function ConnectionStatus({ connectionStatus, marketStatus, latestPrice }: ConnectionStatusProps) {
  const isMarketOpen = marketStatus['NSE_EQ'] === 'NORMAL_OPEN' || marketStatus['NSE_EQ'] === 'PRE_OPEN';
  
  const getStatusColor = () => {
    switch (connectionStatus.status) {
      case 'connected':
        return isMarketOpen ? 'bg-green-500' : 'bg-yellow-500';
      case 'connecting':
        return 'bg-yellow-500';
      case 'disconnected':
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getStatusText = () => {
    if (connectionStatus.status === 'connected') {
      if (isMarketOpen) {
        return 'LIVE';
      } else {
        return 'MARKET CLOSED';
      }
    }
    return connectionStatus.status.toUpperCase();
  };

  const formatTime = (timestamp: number) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-IN', { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      hour12: false,
    });
  };

  return (
    <div className="flex items-center gap-2">
      {/* Status indicator */}
      <div className="flex items-center gap-1.5">
        <div className={`w-2 h-2 rounded-full ${getStatusColor()} ${connectionStatus.status === 'connecting' ? 'animate-pulse' : ''}`} />
        <span className={`text-xs font-medium ${
          connectionStatus.status === 'connected' && isMarketOpen 
            ? 'text-green-400' 
            : connectionStatus.status === 'connected' 
              ? 'text-yellow-400'
              : connectionStatus.status === 'connecting'
                ? 'text-yellow-400'
                : 'text-red-400'
        }`}>
          {getStatusText()}
        </span>
      </div>

      {/* Last update time */}
      {latestPrice && connectionStatus.status === 'connected' && (
        <span className="text-xs text-gray-500">
          Last: {formatTime(latestPrice.ltt)}
        </span>
      )}
    </div>
  );
}
