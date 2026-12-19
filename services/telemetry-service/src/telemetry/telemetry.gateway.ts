import { Role, USER_ID_HEADER, USER_ROLE_HEADER } from '@app/common';
import { Logger } from '@nestjs/common';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export interface VehiclePositionEvent {
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  fuelPct: number;
  odometerKm: number;
  at: string;
}

/**
 * Bidirectional Socket.IO WebSocket gateway for live fleet GPS tracking.
 * Gateway proxies /api/telemetry/socket.io -> /telemetry/socket.io with x-user-role on handshake.
 */
@WebSocketGateway({
  path: '/telemetry/socket.io',
  cors: { origin: '*' },
})
export class TelemetryGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly log = new Logger(TelemetryGateway.name);

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    const role = client.handshake.headers[USER_ROLE_HEADER] as Role | undefined;
    const userId = client.handshake.headers[USER_ID_HEADER] as string | undefined;

    if (role !== Role.STAFF && role !== Role.ADMIN) {
      this.log.warn(`Rejected WS client ${client.id} (role=${role ?? 'none'})`);
      client.emit('error', { code: 'FORBIDDEN', message: 'Staff or admin role required' });
      client.disconnect(true);
      return;
    }

    this.log.log(`Staff WS connected: ${client.id} (user=${userId ?? '-'}, role=${role})`);
  }

  handleDisconnect(client: Socket) {
    this.log.log(`WS disconnected: ${client.id}`);
  }

  @SubscribeMessage('track')
  handleTrack(@ConnectedSocket() client: Socket, @MessageBody() payload: { vehicleId?: string }) {
    const prev = client.data.trackedVehicleId as string | undefined;
    if (prev) client.leave(`vehicle:${prev}`);

    const vehicleId = payload?.vehicleId?.trim();
    if (!vehicleId) return { ok: false };

    client.data.trackedVehicleId = vehicleId;
    client.join(`vehicle:${vehicleId}`);
    return { ok: true, tracking: vehicleId };
  }

  @SubscribeMessage('untrack')
  handleUntrack(@ConnectedSocket() client: Socket) {
    const prev = client.data.trackedVehicleId as string | undefined;
    if (prev) client.leave(`vehicle:${prev}`);
    client.data.trackedVehicleId = undefined;
    return { ok: true, tracking: null };
  }

  broadcastPosition(event: VehiclePositionEvent) {
    if (!this.server) return;
    this.server.emit('vehicle:position', event);
  }
}
