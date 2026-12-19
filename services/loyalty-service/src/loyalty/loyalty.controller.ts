import { CurrentUser, Role } from '@app/common';
import { Body, Controller, Get, HttpCode, MessageEvent, Param, Patch, Post, Query, Sse, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Observable, map } from 'rxjs';
import { Roles, RolesGuard } from '../common/roles.guard';
import { AlertsQuery, NotificationDto, TripCompletedDto } from './dto';
import { FeedService } from './feed.service';
import { LoyaltyService } from './loyalty.service';

/**
 * Controller (NestJS building block). Through the gateway: /api/loyalty/...
 * Everything here belongs to the logged-in customer (RolesGuard); the gateway already checked the token.
 * Pipe (building block): ParseObjectIdPipe turns a bad alert :id into 400 instead of a database error.
 */
@ApiTags('loyalty')
@ApiSecurity('internal') @ApiSecurity('user-id') @ApiSecurity('user-role')
@UseGuards(RolesGuard)
@Roles(Role.CUSTOMER)
@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService, private readonly feed: FeedService) {}

  @Get('me')
  @ApiOperation({ summary: 'My points, tier, progress to the next tier and latest history' })
  me(@CurrentUser('userId') userId: string) {
    return this.loyalty.me(userId);
  }

  @Get('me/alerts')
  @ApiOperation({ summary: 'My alerts, newest first: ?unread=true&page=&limit=' })
  alerts(@CurrentUser('userId') userId: string, @Query() q: AlertsQuery) {
    return this.loyalty.myAlerts(userId, q);
  }

  @Patch('me/alerts/:id/read')
  @ApiOperation({ summary: 'Mark one of my alerts as read' })
  read(@CurrentUser('userId') userId: string, @Param('id', ParseObjectIdPipe) id: string) {
    return this.loyalty.markRead(userId, id);
  }

  /**
   * Real-time feature (Server-Sent Events). Browser: new EventSource(GATEWAY + '/api/loyalty/feed?token=' + accessToken).
   * Events: connected, points.earned { points, total, bookingId }, tier.upgraded { from, to }, alert { title, message }, heartbeat (every 10 s).
   * @Sse streams are not wrapped by the response interceptor.
   */
  @Sse('feed')
  @ApiOperation({ summary: 'Live feed (SSE) of my points, tier upgrades and alerts' })
  stream(@CurrentUser('userId') userId: string): Observable<MessageEvent> {
    return this.feed.stream(userId).pipe(map((e) => ({ type: e.type, data: e.data as object })));
  }
}

/** Service-to-service only (the gateway never forwards /internal). Used by Booking (Member 2) and, optionally, any teammate for alerts. */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal')
export class InternalLoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Post('loyalty/trip-completed')
  @HttpCode(200)
  @ApiOperation({ summary: '{ bookingId, customerId } -> { pointsAwarded, tier }. Idempotent per booking.' })
  tripCompleted(@Body() dto: TripCompletedDto) {
    return this.loyalty.tripCompleted(dto);
  }

  @Post('notifications')
  @ApiOperation({ summary: '{ userId, type, title, message }: saves an alert and pushes it live (fire-and-forget)' })
  notify(@Body() dto: NotificationDto) {
    return this.loyalty.notifyFromTeammate(dto);
  }
}
