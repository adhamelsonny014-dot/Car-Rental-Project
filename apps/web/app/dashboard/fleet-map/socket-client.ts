/**
 * Lightweight Engine.IO v4 / Socket.IO v4 WebSocket-only client.
 * Connects directly over `Upgrade: websocket` so the API Gateway validates `?token=` on the handshake.
 */
export interface TelemetrySocket {
  emit: (event: string, payload?: unknown) => void;
  close: () => void;
}

export function connectTelemetrySocket(
  gatewayUrl: string,
  token: string,
  handlers: {
    onConnect?: () => void;
    onDisconnect?: () => void;
    onPosition: (data: {
      vehicleId: string;
      lat: number;
      lng: number;
      speedKmh: number;
      fuelPct: number;
      odometerKm: number;
      at: string;
    }) => void;
    onError?: (err: string) => void;
  },
): TelemetrySocket {
  const wsBase = gatewayUrl.replace(/^http/, 'ws').replace(/\/$/, '');
  const url = `${wsBase}/api/telemetry/socket.io/?EIO=4&transport=websocket&token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(url);

  ws.onmessage = (msg) => {
    const raw = String(msg.data ?? '');
    if (raw === '2') {
      ws.send('3'); // Engine.IO ping -> pong
      return;
    }
    if (raw.startsWith('0')) {
      ws.send('40'); // Open Socket.IO default namespace
      return;
    }
    if (raw.startsWith('40')) {
      handlers.onConnect?.();
      return;
    }
    if (raw.startsWith('42')) {
      try {
        const [event, payload] = JSON.parse(raw.slice(2));
        if (event === 'vehicle:position') handlers.onPosition(payload);
        if (event === 'error') handlers.onError?.(payload?.message ?? 'WebSocket error');
      } catch {
        // Ignore malformed packets
      }
    }
  };

  ws.onerror = () => handlers.onError?.('WebSocket connection error');
  ws.onclose = () => handlers.onDisconnect?.();

  return {
    emit(event: string, payload?: unknown) {
      if (ws.readyState !== WebSocket.OPEN) return;
      const body = payload === undefined ? [event] : [event, payload];
      ws.send(`42${JSON.stringify(body)}`);
    },
    close() {
      ws.close();
    },
  };
}
