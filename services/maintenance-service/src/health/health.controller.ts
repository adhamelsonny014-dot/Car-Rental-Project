import { SkipInternalSecret } from '@app/common';
import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly db: Connection) {}

  @Get()
  @SkipInternalSecret()
  check() {
    return { status: 'ok', service: process.env.SERVICE_NAME ?? 'maintenance-service', database: this.db.readyState === 1 ? 'up' : 'down' };
  }
}
