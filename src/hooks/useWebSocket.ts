import { useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

export interface PriceUpdate {
  instrumentKey: string;
  ltp: number;
  ltt: number;
  ltq: number;
  cp: number;
  ohlc?: {
    interval: string;
    open: number;
    high: number;
    low: number;
    close: number;
    vol: number;
    ts: number;
  }[];
  timestamp: number;
}

export interface ConnectionStatus {
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  message: string;
}

export interface MarketStatus {
  [segment: string]: string;
}

interface UseWebSocketReturn {
  connectionStatus: ConnectionStatus;
  marketStatus: MarketStatus;
  latestPrice: PriceUpdate | null;
  subscribe: (instrumentKey: string) => void;
  unsubscribe: (instrumentKey: string) => void;
  isMarketOpen: boolean;
}

const SOCKET_URL = 'http://localhost:3001';

export function useWebSocket(instrumentKey: string): UseWebSocketReturn {
  const socketRef = useRef<Socket | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    status: 'connecting',
    message: 'Initializing...',
  });
  const [marketStatus, setMarketStatus] = useState<MarketStatus>({});
  const [latestPrice, setLatestPrice] = useState<PriceUpdate | null>(null);

  // Check if market is open
  const isMarketOpen = useCallback(() => {
    // Check NSE_EQ segment status
    const nseStatus = marketStatus['NSE_EQ'];
    return nseStatus === 'NORMAL_OPEN' || nseStatus === 'PRE_OPEN';
  }, [marketStatus]);

  // Subscribe to instrument
  const subscribe = useCallback((key: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('subscribe', [key]);
    }
  }, []);

  // Unsubscribe from instrument
  const unsubscribe = useCallback((key: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('unsubscribe', [key]);
    }
  }, []);

  useEffect(() => {
    // Connect to Socket.io server
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to server');
      setConnectionStatus({ status: 'connecting', message: 'Connected to server, waiting for market feed...' });
      
      // Subscribe to the instrument
      if (instrumentKey) {
        socket.emit('subscribe', [instrumentKey]);
      }
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnectionStatus({ status: 'disconnected', message: 'Disconnected from server' });
    });

    socket.on('connection_status', (status: ConnectionStatus) => {
      console.log('Connection status:', status);
      setConnectionStatus(status);
    });

    socket.on('market_status', (status: MarketStatus) => {
      console.log('Market status:', status);
      setMarketStatus(status);
    });

    socket.on('price_update', (update: PriceUpdate) => {
      // Only update if it matches our instrument
      if (update.instrumentKey === instrumentKey) {
        setLatestPrice(update);
      }
    });

    socket.on('connect_error', (error) => {
      console.error('Connection error:', error);
      setConnectionStatus({ status: 'error', message: 'Failed to connect to server' });
    });

    return () => {
      if (instrumentKey) {
        socket.emit('unsubscribe', [instrumentKey]);
      }
      socket.disconnect();
    };
  }, []);

  // Subscribe when instrument key changes
  useEffect(() => {
    if (socketRef.current?.connected && instrumentKey) {
      // Unsubscribe from previous (if any)
      socketRef.current.emit('subscribe', [instrumentKey]);
    }
  }, [instrumentKey]);

  return {
    connectionStatus,
    marketStatus,
    latestPrice,
    subscribe,
    unsubscribe,
    isMarketOpen: isMarketOpen(),
  };
}
